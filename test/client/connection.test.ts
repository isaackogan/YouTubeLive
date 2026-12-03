import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { YouTubeLiveConnection } from '@/lib/client';
import { RouteConfig } from '@/lib/web/config';
import {
    AlreadyConnectedError,
    AlreadyConnectingError,
    ChatUnavailableError,
    InvalidChannelError,
    UserNotFoundError,
    UserOfflineError
} from '@/types/errors';
import { ChatEvent, ControlEvent } from '@/types/events';
import type { ChatAction, LiveChatResponse } from '@/types/chat';
import { buildChatResponse, buildLiveInfo, buildTextAction, TEST_HANDLE, TEST_VIDEO_ID } from '../lib';

const FEEDS = { top: 'top-token', live: 'live-token' };

describe('YouTubeLiveConnection', () => {
    let fetchLiveInfo: MockInstance<typeof RouteConfig.fetchLiveInfoComposite>;
    let fetchIsLive: MockInstance<typeof RouteConfig.fetchIsLiveComposite>;
    let fetchLiveChat: MockInstance<typeof RouteConfig.fetchLiveChat>;

    const sentTokens = () => fetchLiveChat.mock.calls.map(([args]) => args.continuation);

    /**
     * Queue what the chat route answers, in order: the request that opens the chat (it returns the
     * feed tokens), the first request on the chosen feed, then whatever the test adds.
     */
    function queueChat(...responses: LiveChatResponse[]) {
        fetchLiveChat.mockReset();
        fetchLiveChat.mockResolvedValueOnce(buildChatResponse({ continuation: 'top-next', feeds: FEEDS }));
        for (const response of responses) fetchLiveChat.mockResolvedValueOnce(response);
        fetchLiveChat.mockResolvedValue(buildChatResponse({ continuation: 'idle-token' }));
    }

    function collect(connection: YouTubeLiveConnection, event: string) {
        const listener = vi.fn();
        connection.on(event as any, listener);
        return listener;
    }

    beforeEach(() => {
        vi.useFakeTimers();
        fetchLiveInfo = vi.spyOn(RouteConfig, 'fetchLiveInfoComposite').mockResolvedValue(buildLiveInfo());
        fetchIsLive = vi.spyOn(RouteConfig, 'fetchIsLiveComposite').mockResolvedValue(true);
        fetchLiveChat = vi.spyOn(RouteConfig, 'fetchLiveChat');
        queueChat(buildChatResponse({ continuation: 'live-next' }));
    });

    describe('constructor', () => {
        it('works out the channel and applies the default options', () => {
            const connection = new YouTubeLiveConnection(`https://www.youtube.com/@${TEST_HANDLE}/live`);

            expect(connection.channel).toEqual({ kind: 'handle', value: TEST_HANDLE });
            expect(connection.options).toEqual({ processInitialData: true, chatMode: 'live', pollIntervalMs: 3000, maxPollFailures: 3 });
            expect(connection.state).toEqual({ isConnected: false, isConnecting: false, videoId: null, liveInfo: null });
        });

        it('knows the video of a video target before anything is fetched', () => {
            expect(new YouTubeLiveConnection(`https://www.youtube.com/watch?v=${TEST_VIDEO_ID}`).videoId).toBe(TEST_VIDEO_ID);
        });

        it('rejects a channel it cannot read', () => {
            expect(() => new YouTubeLiveConnection('')).toThrow(InvalidChannelError);
        });

        it('applies web config overrides and got options to the web client', () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE, {
                webConfigOverrides: { YOUTUBE_HOST_WEB: 'm.youtube.com' },
                webClientOptions: { headers: { 'User-Agent': 'custom-agent' } }
            });

            expect(connection.webClient.webConfig.YOUTUBE_HOST_WEB).toBe('m.youtube.com');
            expect(connection.webClient.clientHeaders['User-Agent']).toBe('custom-agent');
        });
    });

    describe('fetchIsLive', () => {
        it('asks the route about the connection\'s channel', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await expect(connection.fetchIsLive()).resolves.toBe(true);

            expect(fetchIsLive).toHaveBeenCalledWith({
                webClient: connection.webClient,
                channel: { kind: 'handle', value: TEST_HANDLE },
                videoId: undefined
            });
        });

        it('resolves false when the channel is offline', async () => {
            fetchIsLive.mockResolvedValue(false);

            await expect(new YouTubeLiveConnection(TEST_HANDLE).fetchIsLive()).resolves.toBe(false);
        });

        it('reports a failure to error listeners and rejects', async () => {
            const failure = new UserNotFoundError({ routeId: 'fetchLivePageRoute' }, 'No such channel.');
            fetchIsLive.mockRejectedValue(failure);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const errors = collect(connection, ControlEvent.ERROR);

            await expect(connection.fetchIsLive()).rejects.toBe(failure);

            expect(errors).toHaveBeenCalledExactlyOnceWith({ info: 'Failed to retrieve live status.', exception: failure });
        });
    });

    describe('fetchLiveInfo', () => {
        it('keeps what it read and adopts the page\'s InnerTube context', async () => {
            const liveInfo = buildLiveInfo();
            fetchLiveInfo.mockResolvedValue(liveInfo);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await expect(connection.fetchLiveInfo()).resolves.toBe(liveInfo);

            expect(connection.liveInfo).toBe(liveInfo);
            expect(connection.videoId).toBe(TEST_VIDEO_ID);
            expect(connection.webClient.innertubeContext).toBe(liveInfo.innertube.context);
        });

        it('keeps its default context when the page ships none', async () => {
            fetchLiveInfo.mockResolvedValue(buildLiveInfo({ innertube: { apiKey: null, clientVersion: null, visitorData: null, context: null } }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const before = connection.webClient.innertubeContext;

            await connection.fetchLiveInfo();

            expect(connection.webClient.innertubeContext).toBe(before);
        });
    });

    describe('connect', () => {
        it('opens the chat, switches to the full feed and resolves connected', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const connected = collect(connection, ControlEvent.CONNECTED);

            const state = await connection.connect();

            expect(sentTokens()).toEqual(['page-token', 'live-token']);
            expect(state).toMatchObject({ isConnected: true, isConnecting: false, videoId: TEST_VIDEO_ID });
            expect(connected).toHaveBeenCalledExactlyOnceWith(state);
            expect(connection.chatPoller?.running).toBe(true);

            await connection.disconnect();
        });

        it('reads the default feed straight from the page token in top mode', async () => {
            fetchLiveChat.mockReset();
            fetchLiveChat.mockResolvedValue(buildChatResponse({ continuation: 'top-next' }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE, { chatMode: 'top' });

            await connection.connect();

            expect(sentTokens()).toEqual(['page-token']);
            await connection.disconnect();
        });

        it('stays on the page token when the opening response has no feed menu', async () => {
            fetchLiveChat.mockReset();
            fetchLiveChat.mockResolvedValue(buildChatResponse({ continuation: 'next' }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await connection.connect();

            expect(sentTokens()).toEqual(['page-token', 'page-token']);
            await connection.disconnect();
        });

        it('passes a video ID on to the live info route', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await connection.connect('abcdefghijk');

            expect(fetchLiveInfo).toHaveBeenCalledWith(expect.objectContaining({ videoId: 'abcdefghijk' }));
            await connection.disconnect();
        });

        it('emits the recent history after the connected event', async () => {
            queueChat(buildChatResponse({ continuation: 'live-next', actions: [buildTextAction('1'), buildTextAction('2')] }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const order: string[] = [];
            connection.on(ControlEvent.CONNECTED, () => order.push('connected'));
            connection.on(ChatEvent.CHAT, (message) => order.push(message.id));

            await connection.connect();

            expect(order).toEqual(['connected', '1', '2']);
            await connection.disconnect();
        });

        it('keeps the recent history to itself when processInitialData is off', async () => {
            queueChat(
                buildChatResponse({ continuation: 'live-next', actions: [buildTextAction('old')] }),
                buildChatResponse({ continuation: 'live-next-2', actions: [buildTextAction('new')] })
            );
            const connection = new YouTubeLiveConnection(TEST_HANDLE, { processInitialData: false });
            const chats = collect(connection, ChatEvent.CHAT);
            const raw = collect(connection, ControlEvent.RAW_DATA);

            await connection.connect();
            expect(chats).not.toHaveBeenCalled();
            expect(raw).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(3000);

            expect(chats.mock.calls.map(([message]) => message.id)).toEqual(['new']);
            await connection.disconnect();
        });

        it('rejects with UserOfflineError when the channel is not live', async () => {
            fetchLiveInfo.mockResolvedValue(buildLiveInfo({ isLive: false, videoId: null, chatContinuation: null }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const errors = collect(connection, ControlEvent.ERROR);

            await expect(connection.connect()).rejects.toBeInstanceOf(UserOfflineError);

            expect(fetchLiveChat).not.toHaveBeenCalled();
            expect(connection.state).toMatchObject({ isConnected: false, isConnecting: false, liveInfo: null });
            expect(errors).toHaveBeenCalledTimes(1);
            expect(errors.mock.calls[0][0].info).toBe('Error while connecting');
        });

        it('says so when the stream is only scheduled', async () => {
            fetchLiveInfo.mockResolvedValue(buildLiveInfo({ isLive: false, isUpcoming: true }));

            await expect(new YouTubeLiveConnection(TEST_HANDLE).connect()).rejects.toThrow(/scheduled/);
        });

        it('rejects with ChatUnavailableError when a live stream has no chat', async () => {
            fetchLiveInfo.mockResolvedValue(buildLiveInfo({ chatContinuation: null }));

            await expect(new YouTubeLiveConnection(TEST_HANDLE).connect()).rejects.toBeInstanceOf(ChatUnavailableError);
        });

        it('rejects, and can be retried, when the first chat request fails', async () => {
            const failure = new Error('Request failed with status code 400');
            fetchLiveChat.mockReset();
            fetchLiveChat.mockRejectedValueOnce(failure);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const disconnected = collect(connection, ControlEvent.DISCONNECTED);

            await expect(connection.connect()).rejects.toBe(failure);
            expect(connection.isConnected).toBe(false);
            expect(connection.chatPoller).toBeNull();
            expect(disconnected).not.toHaveBeenCalled();

            queueChat(buildChatResponse({ continuation: 'live-next' }));
            await expect(connection.connect()).resolves.toMatchObject({ isConnected: true });
            await connection.disconnect();
        });

        it('refuses a second connect while connecting or connected', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            const first = connection.connect();
            await expect(connection.connect()).rejects.toBeInstanceOf(AlreadyConnectingError);

            await first;
            await expect(connection.connect()).rejects.toBeInstanceOf(AlreadyConnectedError);

            await connection.disconnect();
        });

        it('gives up when disconnect() is called while it is connecting', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const connected = collect(connection, ControlEvent.CONNECTED);

            const attempt = connection.connect();
            await connection.disconnect();

            await expect(attempt).rejects.toThrow(/Disconnected while connecting/);
            expect(connected).not.toHaveBeenCalled();
            expect(connection.isConnected).toBe(false);

            await vi.advanceTimersByTimeAsync(30000);
            expect(fetchLiveChat).not.toHaveBeenCalled();
        });
    });

    describe('events', () => {
        async function connectWith(actions: ChatAction[], reactionTotals?: number[]) {
            queueChat(buildChatResponse({ continuation: 'live-next', actions, reactionTotals }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            return connection;
        }

        const item = (rendererName: string, renderer: Record<string, any> = {}): ChatAction => (
            { addChatItemAction: { item: { [rendererName]: { id: rendererName, ...renderer } } } }
        );

        it.each([
            ['liveChatTextMessageRenderer', ChatEvent.CHAT],
            ['liveChatPaidMessageRenderer', ChatEvent.SUPER_CHAT],
            ['liveChatPaidStickerRenderer', ChatEvent.SUPER_STICKER],
            ['liveChatMembershipItemRenderer', ChatEvent.MEMBERSHIP],
            ['liveChatSponsorshipsGiftPurchaseAnnouncementRenderer', ChatEvent.MEMBERSHIP_GIFT],
            ['liveChatSponsorshipsGiftRedemptionAnnouncementRenderer', ChatEvent.MEMBERSHIP_GIFT_REDEMPTION],
            ['giftMessageViewModel', ChatEvent.GIFT],
            ['liveChatViewerEngagementMessageRenderer', ChatEvent.ENGAGEMENT],
            ['liveChatModeChangeMessageRenderer', ChatEvent.MODE_CHANGE]
        ])('emits a %s as %s', async (rendererName, event) => {
            const connection = await connectWith([item(rendererName, { marker: true })]);
            const listener = collect(connection, event);

            await connection.connect();

            expect(listener).toHaveBeenCalledExactlyOnceWith({ id: rendererName, marker: true });
            await connection.disconnect();
        });

        it.each([
            ['removeChatItemAction', { targetItemId: 'abc' }, ChatEvent.MESSAGE_DELETED],
            ['markChatItemAsDeletedAction', { targetItemId: 'abc' }, ChatEvent.MESSAGE_DELETED],
            ['removeChatItemByAuthorAction', { externalChannelId: 'UC1' }, ChatEvent.AUTHOR_MESSAGES_DELETED],
            ['markChatItemsByAuthorAsDeletedAction', { externalChannelId: 'UC1' }, ChatEvent.AUTHOR_MESSAGES_DELETED],
            ['addBannerToLiveChatCommand', { bannerRenderer: {} }, ChatEvent.BANNER],
            ['addLiveChatTickerItemAction', { item: {} }, ChatEvent.TICKER],
            ['updateLiveChatPollAction', { pollToUpdate: {} }, ChatEvent.POLL_UPDATE]
        ])('emits a %s as %s', async (actionName, payload, event) => {
            const connection = await connectWith([{ [actionName]: payload }]);
            const listener = collect(connection, event);

            await connection.connect();

            expect(listener).toHaveBeenCalledExactlyOnceWith(payload);
            await connection.disconnect();
        });

        it('emits every action as chatAction, including ones without an event of their own', async () => {
            const actions = [buildTextAction('1'), item('liveChatPlaceholderItemRenderer'), { liveChatReportModerationStateCommand: {} }];
            const connection = await connectWith(actions);
            const chatActions = collect(connection, ControlEvent.CHAT_ACTION);
            const chats = collect(connection, ChatEvent.CHAT);

            await connection.connect();

            expect(chatActions.mock.calls.map(([action]) => action)).toEqual(actions);
            expect(chats).toHaveBeenCalledTimes(1);
            await connection.disconnect();
        });

        it('emits the whole response as rawData', async () => {
            const response = buildChatResponse({ continuation: 'live-next', actions: [buildTextAction('1')] });
            queueChat(response);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const raw = collect(connection, ControlEvent.RAW_DATA);

            await connection.connect();

            expect(raw).toHaveBeenCalledExactlyOnceWith(response);
            await connection.disconnect();
        });

        it('emits a reaction update that holds reactions', async () => {
            const connection = await connectWith([], [0, 2, 0]);
            const reactions = collect(connection, ChatEvent.REACTION);

            await connection.connect();

            expect(reactions).toHaveBeenCalledTimes(1);
            expect(reactions.mock.calls[0][0].reactionBuckets.map((bucket: any) => bucket.totalReactions)).toEqual([0, 2, 0]);
            await connection.disconnect();
        });

        it('stays quiet about a reaction update with empty buckets', async () => {
            const connection = await connectWith([], [0, 0, 0]);
            const reactions = collect(connection, ChatEvent.REACTION);

            await connection.connect();

            expect(reactions).not.toHaveBeenCalled();
            await connection.disconnect();
        });

        it('keeps emitting as later batches arrive', async () => {
            queueChat(
                buildChatResponse({ continuation: 'live-next', actions: [buildTextAction('1')] }),
                buildChatResponse({ continuation: 'live-next-2', actions: [buildTextAction('2')] }),
                buildChatResponse({ continuation: 'live-next-3', actions: [buildTextAction('3')] })
            );
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const chats = collect(connection, ChatEvent.CHAT);

            await connection.connect();
            await vi.advanceTimersByTimeAsync(3000);
            await vi.advanceTimersByTimeAsync(3000);

            expect(chats.mock.calls.map(([message]) => message.id)).toEqual(['1', '2', '3']);
            expect(sentTokens()).toEqual(['page-token', 'live-token', 'live-next', 'live-next-2']);
            await connection.disconnect();
        });
    });

    describe('disconnect and stream end', () => {
        it('stops polling and emits disconnected', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const disconnected = collect(connection, ControlEvent.DISCONNECTED);
            const streamEnd = collect(connection, ChatEvent.STREAM_END);

            await connection.connect();
            const calls = fetchLiveChat.mock.calls.length;
            await connection.disconnect();
            await vi.advanceTimersByTimeAsync(30000);

            expect(disconnected).toHaveBeenCalledExactlyOnceWith({ reason: 'disconnected', error: undefined });
            expect(streamEnd).not.toHaveBeenCalled();
            expect(fetchLiveChat).toHaveBeenCalledTimes(calls);
            expect(connection.state).toEqual({ isConnected: false, isConnecting: false, videoId: null, liveInfo: null });
            expect(connection.chatPoller).toBeNull();
        });

        it('does nothing when it was never connected', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const disconnected = collect(connection, ControlEvent.DISCONNECTED);

            await connection.disconnect();

            expect(disconnected).not.toHaveBeenCalled();
        });

        it('emits streamEnd, then disconnected, when YouTube closes the chat', async () => {
            queueChat(
                buildChatResponse({ continuation: 'live-next' }),
                buildChatResponse({ continuation: 'live-next-2', actions: [buildTextAction('last')] }),
                buildChatResponse({ continuation: null })
            );
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const order: string[] = [];
            connection.on(ChatEvent.CHAT, (message) => order.push(`chat:${message.id}`));
            connection.on(ChatEvent.STREAM_END, () => order.push('streamEnd'));
            connection.on(ControlEvent.DISCONNECTED, ({ reason }) => order.push(`disconnected:${reason}`));

            await connection.connect();
            await vi.advanceTimersByTimeAsync(3000);
            expect(order).toEqual(['chat:last']);

            await vi.advanceTimersByTimeAsync(3000);

            expect(order).toEqual(['chat:last', 'streamEnd', 'disconnected:streamEnded']);
            expect(connection.isConnected).toBe(false);
        });

        it('reports a failed poll and carries on', async () => {
            const failure = new Error('socket hang up');
            fetchLiveChat.mockReset();
            fetchLiveChat
                .mockResolvedValueOnce(buildChatResponse({ continuation: 'top-next', feeds: FEEDS }))
                .mockResolvedValueOnce(buildChatResponse({ continuation: 'live-next' }))
                .mockRejectedValueOnce(failure)
                .mockResolvedValue(buildChatResponse({ continuation: 'live-next-2', actions: [buildTextAction('after')] }));
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const errors = collect(connection, ControlEvent.ERROR);
            const chats = collect(connection, ChatEvent.CHAT);

            await connection.connect();
            await vi.advanceTimersByTimeAsync(3000);
            expect(errors).toHaveBeenCalledExactlyOnceWith({ info: 'Failed to fetch live chat', exception: failure });
            expect(connection.isConnected).toBe(true);

            await vi.advanceTimersByTimeAsync(3000);
            expect(chats).toHaveBeenCalledTimes(1);

            await connection.disconnect();
        });

        it('disconnects as failed once polls keep failing', async () => {
            const failure = new Error('socket hang up');
            fetchLiveChat.mockReset();
            fetchLiveChat
                .mockResolvedValueOnce(buildChatResponse({ continuation: 'top-next', feeds: FEEDS }))
                .mockResolvedValueOnce(buildChatResponse({ continuation: 'live-next' }))
                .mockRejectedValue(failure);
            const connection = new YouTubeLiveConnection(TEST_HANDLE, { maxPollFailures: 2 });
            const disconnected = collect(connection, ControlEvent.DISCONNECTED);

            await connection.connect();
            await vi.advanceTimersByTimeAsync(3000);
            expect(disconnected).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(3000);

            expect(disconnected).toHaveBeenCalledExactlyOnceWith({ reason: 'failed', error: failure });
            expect(connection.isConnected).toBe(false);
        });

        it('can connect again after a disconnect', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await connection.connect();
            await connection.disconnect();

            queueChat(buildChatResponse({ continuation: 'live-next', actions: [buildTextAction('again')] }));
            const chats = collect(connection, ChatEvent.CHAT);

            await expect(connection.connect()).resolves.toMatchObject({ isConnected: true });
            expect(chats).toHaveBeenCalledTimes(1);

            await connection.disconnect();
        });

        it('does not throw on an error when nobody listens for errors', async () => {
            fetchLiveInfo.mockRejectedValue(new Error('boom'));

            await expect(new YouTubeLiveConnection(TEST_HANDLE).connect()).rejects.toThrow('boom');
        });
    });

    describe('waitUntilLive', () => {
        it('resolves at once when the channel is live', async () => {
            const connection = new YouTubeLiveConnection(TEST_HANDLE);

            await expect(connection.waitUntilLive()).resolves.toBeUndefined();
            expect(fetchIsLive).toHaveBeenCalledTimes(1);
        });

        it('checks again every interval until the channel goes live', async () => {
            fetchIsLive.mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const resolved = vi.fn();

            const waiting = connection.waitUntilLive(30).then(resolved);
            await vi.advanceTimersByTimeAsync(30000);
            expect(resolved).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(30000);
            await waiting;

            expect(fetchIsLive).toHaveBeenCalledTimes(3);
        });

        it('never checks more often than every ten seconds', async () => {
            fetchIsLive.mockResolvedValue(false);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const controller = new AbortController();

            const waiting = connection.waitUntilLive(1, controller.signal).catch(() => undefined);
            await vi.advanceTimersByTimeAsync(9999);
            expect(fetchIsLive).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(1);
            expect(fetchIsLive).toHaveBeenCalledTimes(2);

            controller.abort();
            await waiting;
        });

        it('rejects with the abort reason and stops checking', async () => {
            fetchIsLive.mockResolvedValue(false);
            const connection = new YouTubeLiveConnection(TEST_HANDLE);
            const controller = new AbortController();

            const waiting = connection.waitUntilLive(30, controller.signal);
            await vi.advanceTimersByTimeAsync(0);
            controller.abort(new Error('stop waiting'));

            await expect(waiting).rejects.toThrow('stop waiting');

            await vi.advanceTimersByTimeAsync(120000);
            expect(fetchIsLive).toHaveBeenCalledTimes(1);
        });

        it('rejects when a check fails', async () => {
            fetchIsLive.mockRejectedValue(new Error('no such channel'));

            await expect(new YouTubeLiveConnection(TEST_HANDLE).waitUntilLive()).rejects.toThrow('no such channel');
        });
    });
});
