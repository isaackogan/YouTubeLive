import { describe, expect, it } from 'vitest';
import { fetchLiveChatRoute, readChatContinuation } from '@/lib/web/routes/base/fetch-live-chat';
import { InvalidResponseError } from '@/types/errors';
import { buildChatRaw, buildTextAction, createMockWebClient, getChatInitialRawFixture, getChatNextRawFixture } from '../../lib';

describe('fetchLiveChatRoute', () => {
    it('posts the token to the live chat endpoint', async () => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(buildChatRaw());

        await fetchLiveChatRoute({ webClient, continuation: 'token' });

        expect(webClient.postJsonObjectToInnertubeApi).toHaveBeenCalledWith('live_chat/get_live_chat', { continuation: 'token' }, undefined);
    });

    it('decodes a token that still carries its page encoding, and passes a context override on', async () => {
        const webClient = createMockWebClient();
        const context = { client: { clientName: 'WEB', clientVersion: 'other' } };
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(buildChatRaw());

        await fetchLiveChatRoute({ webClient, continuation: 'token%3D%3D', context });

        expect(webClient.postJsonObjectToInnertubeApi).toHaveBeenCalledWith('live_chat/get_live_chat', { continuation: 'token==' }, context);
    });

    it('reads a real first response: history, next token, both feeds, reactions', async () => {
        const webClient = createMockWebClient();
        const raw = getChatInitialRawFixture();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(raw);

        const response = await fetchLiveChatRoute({ webClient, continuation: 'token' });

        expect(response.raw).toBe(raw);
        expect(response.actions).toHaveLength(6);
        expect(response.actions[0].addChatItemAction?.item.liveChatTextMessageRenderer?.authorName?.simpleText).toMatch(/^@viewer/);
        expect(response.continuation).toMatchObject({ kind: 'invalidationContinuationData', timeoutMs: 10000 });
        expect(response.continuation?.token).not.toContain('%');

        expect(response.feeds?.top).toBeTruthy();
        expect(response.feeds?.live).toBeTruthy();
        expect(response.feeds?.live).not.toBe(response.feeds?.top);
        expect(response.feeds?.live).not.toContain('%');

        expect(response.reactions).toHaveLength(1);
        expect(response.reactions[0].reactionBuckets?.length).toBeGreaterThan(0);
    });

    it('reads a real follow-up response, which has no feed menu', async () => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(getChatNextRawFixture());

        const response = await fetchLiveChatRoute({ webClient, continuation: 'token' });

        expect(response.feeds).toBeNull();
        expect(response.actions).toHaveLength(1);
        expect(response.continuation?.token).toBeTruthy();
    });

    it('resolves with no actions for a quiet interval', async () => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(buildChatRaw());

        await expect(fetchLiveChatRoute({ webClient, continuation: 'token' })).resolves.toMatchObject({
            actions: [],
            reactions: [],
            feeds: null,
            continuation: { token: 'next-token', timeoutMs: 10000 }
        });
    });

    it('resolves with a null continuation once the chat is over', async () => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(buildChatRaw({ continuation: null }));

        await expect(fetchLiveChatRoute({ webClient, continuation: 'token' })).resolves.toMatchObject({ continuation: null, actions: [] });
    });

    it('rejects when YouTube returns an error object', async () => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue({ error: { code: 400, message: 'Request contains an invalid argument.', status: 'INVALID_ARGUMENT' } });

        await expect(fetchLiveChatRoute({ webClient, continuation: 'token' })).rejects.toThrow(/\[fetchLiveChatRoute\].*400.*invalid argument/);
    });

    it.each([null, 'not json', 42])('rejects when the body is %j', async (body) => {
        const webClient = createMockWebClient();
        webClient.postJsonObjectToInnertubeApi.mockResolvedValue(body);

        await expect(fetchLiveChatRoute({ webClient, continuation: 'token' })).rejects.toBeInstanceOf(InvalidResponseError);
    });
});

describe('readChatContinuation', () => {
    it.each(['invalidationContinuationData', 'timedContinuationData', 'reloadContinuationData'])('reads a %s', (kind) => {
        const raw = { continuationContents: { liveChatContinuation: { continuations: [{ [kind]: { continuation: 'token', timeoutMs: 5000 } }] } } };

        expect(readChatContinuation(raw)).toEqual({ kind, token: 'token', timeoutMs: 5000 });
    });

    it('reports no suggested wait when the response gives none', () => {
        const raw = { continuationContents: { liveChatContinuation: { continuations: [{ reloadContinuationData: { continuation: 'token' } }] } } };

        expect(readChatContinuation(raw)?.timeoutMs).toBeNull();
    });

    it('returns null when the list is empty', () => {
        expect(readChatContinuation({ continuationContents: { liveChatContinuation: { continuations: [], actions: [buildTextAction('1')] } } })).toBeNull();
    });
});
