import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { LiveChatPoller, LiveChatPollerConfig } from '@/lib/chat/lib/chat-poller';
import { RouteConfig } from '@/lib/web/config';
import { InvalidResponseError } from '@/types/errors';
import { buildChatResponse, buildTextAction, createMockWebClient } from '../lib';

function createPoller(overrides: Partial<LiveChatPollerConfig> = {}) {
    const poller = new LiveChatPoller({
        webClient: createMockWebClient(),
        continuation: 'page-token',
        pollIntervalMs: 3000,
        maxPollFailures: 3,
        ...overrides
    });

    const responses = vi.fn();
    const errors = vi.fn();
    const closes = vi.fn();

    poller.on('chatResponse', responses);
    poller.on('pollError', errors);
    poller.on('close', closes);

    return { poller, responses, errors, closes };
}

describe('LiveChatPoller', () => {
    let fetchLiveChat: MockInstance<typeof RouteConfig.fetchLiveChat>;

    const sentTokens = () => fetchLiveChat.mock.calls.map(([args]) => args.continuation);

    beforeEach(() => {
        vi.useFakeTimers();
        fetchLiveChat = vi.spyOn(RouteConfig, 'fetchLiveChat');
    });

    it('returns the first batch from start() without emitting it', async () => {
        const first = buildChatResponse({ continuation: 'token-1', actions: [buildTextAction('1')] });
        fetchLiveChat.mockResolvedValue(first);
        const { poller, responses } = createPoller();

        await expect(poller.start()).resolves.toBe(first);

        expect(responses).not.toHaveBeenCalled();
        expect(poller.running).toBe(true);
        expect(sentTokens()).toEqual(['page-token']);
    });

    it('sends each request with the token the previous response returned', async () => {
        fetchLiveChat
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' }))
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-2', actions: [buildTextAction('1')] }))
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-3' }));
        const { poller, responses } = createPoller();

        await poller.start();
        await vi.advanceTimersByTimeAsync(3000);
        await vi.advanceTimersByTimeAsync(3000);

        expect(sentTokens()).toEqual(['page-token', 'token-1', 'token-2']);
        expect(responses).toHaveBeenCalledTimes(2);
        expect(responses.mock.calls[0][0].actions).toHaveLength(1);

        poller.stop();
    });

    it('waits the configured interval, not less', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse({ timeoutMs: 10000 }));
        const { poller } = createPoller({ pollIntervalMs: 3000 });

        await poller.start();
        await vi.advanceTimersByTimeAsync(2999);
        expect(fetchLiveChat).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        expect(fetchLiveChat).toHaveBeenCalledTimes(2);

        poller.stop();
    });

    it('asks sooner when YouTube suggests a shorter wait', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse({ timeoutMs: 1000 }));
        const { poller } = createPoller({ pollIntervalMs: 3000 });

        await poller.start();
        await vi.advanceTimersByTimeAsync(1000);

        expect(fetchLiveChat).toHaveBeenCalledTimes(2);
        poller.stop();
    });

    it('never asks more often than the floor', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse({ timeoutMs: 1 }));
        const { poller } = createPoller({ pollIntervalMs: 0 });

        await poller.start();
        await vi.advanceTimersByTimeAsync(249);
        expect(fetchLiveChat).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        expect(fetchLiveChat).toHaveBeenCalledTimes(2);

        poller.stop();
    });

    it('closes as streamEnded when a response has no continuation, after emitting it', async () => {
        const last = buildChatResponse({ continuation: null });
        fetchLiveChat
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' }))
            .mockResolvedValueOnce(last);
        const { poller, responses, closes } = createPoller();

        await poller.start();
        await vi.advanceTimersByTimeAsync(3000);

        expect(responses).toHaveBeenCalledWith(last);
        expect(closes).toHaveBeenCalledExactlyOnceWith({ reason: 'streamEnded', error: undefined });
        expect(poller.running).toBe(false);

        await vi.advanceTimersByTimeAsync(30000);
        expect(fetchLiveChat).toHaveBeenCalledTimes(2);
    });

    it('retries a failed request with the same token and carries on', async () => {
        const failure = new Error('socket hang up');
        fetchLiveChat
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' }))
            .mockRejectedValueOnce(failure)
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-2', actions: [buildTextAction('1')] }));
        const { poller, responses, errors, closes } = createPoller();

        await poller.start();
        await vi.advanceTimersByTimeAsync(3000);
        await vi.advanceTimersByTimeAsync(3000);

        expect(sentTokens()).toEqual(['page-token', 'token-1', 'token-1']);
        expect(errors).toHaveBeenCalledExactlyOnceWith(failure);
        expect(responses).toHaveBeenCalledTimes(1);
        expect(closes).not.toHaveBeenCalled();

        poller.stop();
    });

    it('closes as failed after the allowed number of failures in a row', async () => {
        const failure = new Error('socket hang up');
        fetchLiveChat.mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' })).mockRejectedValue(failure);
        const { poller, errors, closes } = createPoller({ maxPollFailures: 3 });

        await poller.start();
        await vi.advanceTimersByTimeAsync(3000);
        await vi.advanceTimersByTimeAsync(3000);
        expect(closes).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(3000);

        expect(errors).toHaveBeenCalledTimes(3);
        expect(closes).toHaveBeenCalledExactlyOnceWith({ reason: 'failed', error: failure });

        await vi.advanceTimersByTimeAsync(30000);
        expect(fetchLiveChat).toHaveBeenCalledTimes(4);
    });

    it('counts failures in a row only: a success in between starts the count again', async () => {
        const failure = new Error('socket hang up');
        fetchLiveChat
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' }))
            .mockRejectedValueOnce(failure)
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-2' }))
            .mockRejectedValueOnce(failure)
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-3' }));
        const { poller, closes } = createPoller({ maxPollFailures: 2 });

        await poller.start();
        for (let i = 0; i < 4; i++) await vi.advanceTimersByTimeAsync(3000);

        expect(closes).not.toHaveBeenCalled();
        expect(poller.running).toBe(true);

        poller.stop();
    });

    it('rejects start() and closes when the first request fails', async () => {
        const failure = new Error('Request failed with status code 400');
        fetchLiveChat.mockRejectedValue(failure);
        const { poller, closes } = createPoller();

        await expect(poller.start()).rejects.toBe(failure);

        expect(closes).toHaveBeenCalledExactlyOnceWith({ reason: 'failed', error: failure });
        await vi.advanceTimersByTimeAsync(30000);
        expect(fetchLiveChat).toHaveBeenCalledTimes(1);
    });

    it('rejects start() when the first response has no continuation', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse({ continuation: null }));
        const { poller, closes } = createPoller();

        await expect(poller.start()).rejects.toBeInstanceOf(InvalidResponseError);

        expect(closes).toHaveBeenCalledTimes(1);
        expect(closes.mock.calls[0][0].reason).toBe('failed');
    });

    it('stops asking after stop(), and closes once', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse());
        const { poller, closes } = createPoller();

        await poller.start();
        poller.stop();
        poller.stop();

        await vi.advanceTimersByTimeAsync(30000);

        expect(fetchLiveChat).toHaveBeenCalledTimes(1);
        expect(closes).toHaveBeenCalledExactlyOnceWith({ reason: 'disconnected', error: undefined });
        expect(poller.running).toBe(false);
    });

    it('drops a response that arrives after stop()', async () => {
        let resolveSecond!: (value: ReturnType<typeof buildChatResponse>) => void;
        fetchLiveChat
            .mockResolvedValueOnce(buildChatResponse({ continuation: 'token-1' }))
            .mockReturnValueOnce(new Promise((resolve) => { resolveSecond = resolve; }));
        const { poller, responses } = createPoller();

        await poller.start();
        await vi.advanceTimersByTimeAsync(3000);

        poller.stop();
        resolveSecond(buildChatResponse({ continuation: 'token-2', actions: [buildTextAction('1')] }));
        await vi.advanceTimersByTimeAsync(30000);

        expect(responses).not.toHaveBeenCalled();
        expect(fetchLiveChat).toHaveBeenCalledTimes(2);
    });

    it('does not ask again when a listener stops it', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse());
        const { poller } = createPoller();
        poller.on('chatResponse', () => poller.stop());

        await poller.start();
        await vi.advanceTimersByTimeAsync(30000);

        expect(fetchLiveChat).toHaveBeenCalledTimes(2);
    });

    it('cannot be started twice', async () => {
        fetchLiveChat.mockResolvedValue(buildChatResponse());
        const { poller } = createPoller();

        await poller.start();
        await expect(poller.start()).rejects.toThrow(/only be started once/);

        poller.stop();
        await expect(poller.start()).rejects.toThrow(/only be started once/);
    });

    it('passes its web client and context override to the route', async () => {
        const webClient = createMockWebClient();
        const context = { client: { clientName: 'WEB', clientVersion: 'other' } };
        fetchLiveChat.mockResolvedValue(buildChatResponse());
        const { poller } = createPoller({ webClient, context });

        await poller.start();
        poller.stop();

        expect(fetchLiveChat).toHaveBeenCalledWith({ webClient, continuation: 'page-token', context });
    });
});
