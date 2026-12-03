import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { YouTubeLiveConnection } from '@/lib/client';
import { ChatEvent, ControlEvent } from '@/types/events';
import { UserNotFoundError, UserOfflineError, VideoUnavailableError } from '@/types/errors';
import type { LiveChatResponse } from '@/types/chat';
import { getLiveChannel, getOfflineChannel, liveTestsEnabled } from '../lib';

// These call YouTube for real: run them with `pnpm test:live`.
const describeIfLive = liveTestsEnabled() ? describe : describe.skip;

const TIMEOUT_MS = 60_000;

describeIfLive('YouTube (live)', () => {
    const connections: YouTubeLiveConnection[] = [];

    function createConnection(...args: ConstructorParameters<typeof YouTubeLiveConnection>) {
        const connection = new YouTubeLiveConnection(...args);
        connections.push(connection);
        return connection;
    }

    afterEach(async () => {
        await Promise.all(connections.splice(0).map((connection) => connection.disconnect()));
    });

    describe('live check', () => {
        it('reports a channel that is on air as live', async () => {
            const connection = createConnection(getLiveChannel());

            await expect(connection.fetchIsLive()).resolves.toBe(true);
        }, TIMEOUT_MS);

        it('reads the stream behind a live channel', async () => {
            const liveInfo = await createConnection(getLiveChannel()).fetchLiveInfo();

            expect(liveInfo.isLive).toBe(true);
            expect(liveInfo.videoId).toMatch(/^[\w-]{11}$/);
            expect(liveInfo.channelId).toMatch(/^UC[\w-]{22}$/);
            expect(liveInfo.title).toBeTruthy();
            expect(liveInfo.channelName).toBeTruthy();
            expect(liveInfo.concurrentViewers).toBeGreaterThan(0);
            expect(liveInfo.chatContinuation).toBeTruthy();
            expect(liveInfo.innertube.clientVersion).toMatch(/^\d+\.\d{8}\./);
        }, TIMEOUT_MS);

        it('gives the same answer by channel ID and by video URL', async () => {
            const byHandle = await createConnection(getLiveChannel()).fetchLiveInfo();

            const byChannelId = await createConnection(byHandle.channelId!).fetchLiveInfo();
            const byVideo = await createConnection(`https://www.youtube.com/watch?v=${byHandle.videoId}`).fetchLiveInfo();

            expect(byChannelId).toMatchObject({ isLive: true, videoId: byHandle.videoId });
            expect(byVideo).toMatchObject({ isLive: true, videoId: byHandle.videoId, channelId: byHandle.channelId });
        }, TIMEOUT_MS);

        it('reports a channel that is not on air as not live', async (context) => {
            const connection = createConnection(getOfflineChannel());
            const liveInfo = await connection.fetchLiveInfo();

            // The one thing this test cannot control
            if (liveInfo.isLive) {
                context.skip(`${getOfflineChannel()} happens to be live right now`);
            }

            expect(liveInfo.channelId).toMatch(/^UC[\w-]{22}$/);
            await expect(connection.fetchIsLive()).resolves.toBe(false);
            await expect(connection.connect()).rejects.toBeInstanceOf(UserOfflineError);
        }, TIMEOUT_MS);

        it('reports a regular video as not live', async () => {
            const connection = createConnection('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

            await expect(connection.fetchIsLive()).resolves.toBe(false);
        }, TIMEOUT_MS);

        it('rejects for a channel that does not exist', async () => {
            const connection = createConnection('@this-handle-does-not-exist-9f3a7c1e');

            await expect(connection.fetchIsLive()).rejects.toBeInstanceOf(UserNotFoundError);
        }, TIMEOUT_MS);

        it('rejects for a video that does not exist', async () => {
            const connection = createConnection('https://www.youtube.com/watch?v=aaaaaaaaaaa');

            await expect(connection.fetchIsLive()).rejects.toBeInstanceOf(VideoUnavailableError);
        }, TIMEOUT_MS);
    });

    describe('chat', () => {
        it.each(['live', 'top'] as const)('connects to the %s feed and receives its recent messages', async (chatMode) => {
            const connection = createConnection(getLiveChannel(), { chatMode });
            const messages: string[] = [];
            const errors: Error[] = [];

            connection.on(ChatEvent.CHAT, (message) => messages.push(message.id));
            connection.on(ControlEvent.ERROR, ({ exception }) => errors.push(exception));

            const state = await connection.connect();

            expect(state.isConnected).toBe(true);
            expect(state.videoId).toMatch(/^[\w-]{11}$/);
            expect(messages.length).toBeGreaterThan(0);
            expect(errors).toEqual([]);
        }, TIMEOUT_MS);

        it('keeps polling with fresh tokens after connecting', async () => {
            const connection = createConnection(getLiveChannel(), { pollIntervalMs: 1500, processInitialData: false });
            const responses: LiveChatResponse[] = [];
            const errors: Error[] = [];

            connection.on(ControlEvent.ERROR, ({ exception }) => errors.push(exception));

            await connection.connect();

            await new Promise<void>((resolve) => {
                connection.on(ControlEvent.RAW_DATA, (response) => {
                    responses.push(response);
                    if (responses.length === 3) resolve();
                });
            });

            expect(errors).toEqual([]);
            expect(connection.isConnected).toBe(true);
            expect(responses.every((response) => response.continuation?.token)).toBe(true);
        }, TIMEOUT_MS);

        it('stops cleanly on disconnect', async () => {
            const connection = createConnection(getLiveChannel());
            const disconnected = new Promise((resolve) => connection.on(ControlEvent.DISCONNECTED, resolve));

            await connection.connect();
            await connection.disconnect();

            await expect(disconnected).resolves.toEqual({ reason: 'disconnected', error: undefined });
            expect(connection.isConnected).toBe(false);
            expect(connection.chatPoller).toBeNull();
        }, TIMEOUT_MS);
    });

    describe('proxy', () => {
        it('sends the page and chat requests through a proxy agent given in webClientOptions', async () => {

            // A minimal forward proxy on this machine: it tunnels CONNECT requests and counts them
            const tunnelled: string[] = [];
            const sockets = new Set<{ destroy(): unknown }>();
            const proxy = http.createServer();

            proxy.on('connect', (request, clientSocket, head) => {
                tunnelled.push(request.url ?? '');
                const [host, port] = (request.url ?? '').split(':');
                sockets.add(clientSocket);
                const upstream = net.connect(Number(port) || 443, host, () => {
                    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
                    upstream.write(head);
                    upstream.pipe(clientSocket);
                    clientSocket.pipe(upstream);
                });
                sockets.add(upstream);
                upstream.on('error', () => clientSocket.destroy());
                clientSocket.on('error', () => upstream.destroy());
            });

            await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
            const { port } = proxy.address() as AddressInfo;

            try {
                const connection = createConnection(getLiveChannel(), {
                    webClientOptions: {
                        agent: { https: new HttpsProxyAgent(`http://127.0.0.1:${port}`) }
                    }
                });

                await expect(connection.connect()).resolves.toMatchObject({ isConnected: true });
                await connection.disconnect();

                expect(tunnelled.length).toBeGreaterThan(0);
                expect(new Set(tunnelled)).toEqual(new Set(['www.youtube.com:443']));
            } finally {

                // A tunnelled socket is no longer the server's to close, and close() waits for them
                sockets.forEach((socket) => socket.destroy());
                await new Promise((resolve) => proxy.close(resolve));
            }
        }, TIMEOUT_MS);
    });
});
