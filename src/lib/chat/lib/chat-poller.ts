import { EventEmitter } from 'node:events';
import { YouTubeHttpClient } from '@/lib/web/lib/http-client';
import { RouteConfig } from '@/lib/web/config';
import { BaseFetchRoute } from '@/lib/web/routes/routes';
import { LiveChatResponse } from '@/types/chat';
import { InvalidResponseError } from '@/types/errors';
import { DisconnectReason, LiveChatTypedPoller } from '@/types/events';
import { InnertubeContext } from '@/types/web';

export type LiveChatPollerConfig = {
    webClient: YouTubeHttpClient;
    /** The token to start from, taken from the stream's page. */
    continuation: string;
    /** Milliseconds between requests; the wait YouTube suggests is used when it is shorter. */
    pollIntervalMs: number;
    /** Requests that may fail in a row before the poller closes. */
    maxPollFailures: number;
    /** Rarely needed override for the web client's InnerTube context. */
    context?: InnertubeContext;
};

export const LiveChatPollerDefaults = {
    MIN_POLL_INTERVAL_MS: 250
};

/**
 * Reads a live chat by asking YouTube for the next batch over and over, each request carrying the
 * token the previous response returned. YouTube's chat has no socket to hold open; this is the
 * connection.
 *
 * Emits `chatResponse` for every batch, `pollError` for every failed request, and `close` once,
 * when it stops for any reason.
 */
export class LiveChatPoller extends (EventEmitter as LiveChatTypedPoller) {

    protected continuation: string;
    protected timer: ReturnType<typeof setTimeout> | null = null;
    protected consecutiveFailures: number = 0;
    protected _running: boolean = false;
    protected _closed: boolean = false;

    constructor(
        protected readonly config: LiveChatPollerConfig
    ) {
        super();
        this.continuation = config.continuation;
    }

    /**
     * Whether the poller has started and not yet closed
     */
    public get running(): boolean {
        return this._running;
    }

    /**
     * Make the first request and, when it succeeds, keep polling. Rejects when the first request
     * fails or returns no token to continue with; the poller is closed in that case.
     *
     * @returns The first batch, which holds the chat's recent history
     */
    public async start(): Promise<LiveChatResponse> {

        if (this._running || this._closed) {
            throw new Error('A LiveChatPoller can only be started once.');
        }

        this._running = true;

        let response: LiveChatResponse;

        try {
            response = await this.fetchNext();
        } catch (err) {
            this.close('failed', err as Error);
            throw err;
        }

        // stop() was called while the first request was in flight
        if (this._closed) {
            return response;
        }

        if (!response.continuation) {
            const err = new InvalidResponseError(
                { routeId: BaseFetchRoute.FETCH_LIVE_CHAT },
                'The first live chat response has no continuation; the chat is closed or the token is not valid.'
            );
            this.close('failed', err);
            throw err;
        }

        this.continuation = response.continuation.token;
        this.schedule(response);
        return response;
    }

    /**
     * Stop polling. Safe to call more than once.
     */
    public stop(): void {
        this.close('disconnected');
    }

    protected async fetchNext(): Promise<LiveChatResponse> {
        return RouteConfig.fetchLiveChat(
            {
                webClient: this.config.webClient,
                continuation: this.continuation,
                context: this.config.context
            }
        );
    }

    /**
     * The wait before the next request: the configured interval, or YouTube's own suggestion when
     * that is shorter, never below the floor.
     */
    protected getDelay(response: LiveChatResponse | null): number {
        const suggested = response?.continuation?.timeoutMs ?? Infinity;
        return Math.max(LiveChatPollerDefaults.MIN_POLL_INTERVAL_MS, Math.min(this.config.pollIntervalMs, suggested));
    }

    protected schedule(response: LiveChatResponse | null): void {
        if (this._closed) return;
        this.timer = setTimeout(() => void this.poll(), this.getDelay(response));
    }

    protected async poll(): Promise<void> {
        this.timer = null;

        let response: LiveChatResponse;

        try {
            response = await this.fetchNext();
        } catch (err) {
            if (this._closed) return;

            this.consecutiveFailures++;
            this.emit('pollError', err as Error);

            if (this.consecutiveFailures >= this.config.maxPollFailures) {
                this.close('failed', err as Error);
                return;
            }

            // Same token again; nothing is lost, the next success returns everything since
            this.schedule(null);
            return;
        }

        if (this._closed) return;

        this.consecutiveFailures = 0;
        this.emit('chatResponse', response);

        // A listener may have stopped the poller
        if (this._closed) return;

        // No token to continue with: YouTube has closed the chat, which is how a stream's end shows
        if (!response.continuation) {
            this.close('streamEnded');
            return;
        }

        this.continuation = response.continuation.token;
        this.schedule(response);
    }

    protected close(reason: DisconnectReason, error?: Error): void {
        if (this._closed) return;

        this._closed = true;
        this._running = false;

        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }

        this.emit('close', { reason, error });
    }

}
