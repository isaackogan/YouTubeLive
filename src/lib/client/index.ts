import { EventEmitter } from 'node:events';
import {
    AlreadyConnectedError,
    AlreadyConnectingError,
    ChatUnavailableError,
    UserOfflineError
} from '@/types/errors';
import {
    ChannelTarget,
    LiveInfo,
    YouTubeLiveConnectionMutableOptions,
    YouTubeLiveConstructorConnectionOptions
} from '@/types/client';
import {
    ChatActionEventMap,
    ChatEvent,
    ChatItemEventMap,
    ConnectState,
    ControlEvent,
    LiveChatPollerCloseEvent,
    YouTubeLiveConnectionState,
    YouTubeTypedClient
} from '@/types/events';
import { ChatAction, LiveChatResponse } from '@/types/chat';
import { YouTubeHttpClient } from '@/lib/web/lib/http-client';
import { validateAndNormalizeChannel } from '@/lib/web/lib/channel';
import { getWebConfig, RouteConfig } from '@/lib/web/config';
import { LiveChatPoller } from '@/lib/chat/lib/chat-poller';
import { HandleError } from '@/lib/client/utilities';

export { HandleError } from './utilities';

export class YouTubeLiveConnection extends (EventEmitter as YouTubeTypedClient) {

    // Mutable options
    public readonly options: YouTubeLiveConnectionMutableOptions;

    /** What the connection points at, worked out from the constructor's first argument */
    public readonly channel: ChannelTarget;

    // Managed references
    protected _webClient: YouTubeHttpClient;
    protected _chatPollerInstance: LiveChatPoller | null = null;
    protected _liveInfo: LiveInfo | null = null;
    protected _connectState: ConnectState = ConnectState.DISCONNECTED;

    /**
     * Create a new YouTubeLiveConnection instance.
     *
     * @param channel The channel to read: a handle (with or without the leading `@`), a channel ID (`UC…`), or a channel URL. A video URL (`https://www.youtube.com/watch?v=…`) points the connection at that one stream instead.
     * @param options Optional connection options: `processInitialData`, `chatMode`, `pollIntervalMs`, `maxPollFailures`, `webClientOptions` and `webConfigOverrides`. Each is described on {@link YouTubeLiveConnectionOptions}.
     */
    constructor(
        channel: string,
        options: YouTubeLiveConstructorConnectionOptions = {}
    ) {
        super();

        this.channel = validateAndNormalizeChannel(channel);

        // Extract mutable options
        this.options = {
            processInitialData: options.processInitialData ?? true,
            chatMode: options.chatMode ?? 'live',
            pollIntervalMs: options.pollIntervalMs ?? 3000,
            maxPollFailures: options.maxPollFailures ?? 3
        };

        // Instantiate the Web Client
        this._webClient = new YouTubeHttpClient(
            { ...getWebConfig(), ...options.webConfigOverrides },
            options.webClientOptions
        );
    }

    /**
     * Get the current Web Client instance
     */
    public get webClient(): YouTubeHttpClient {
        return this._webClient;
    }

    /**
     * Get the current chat poller instance. Will be `null` if not connected.
     */
    public get chatPoller(): LiveChatPoller | null {
        return this._chatPollerInstance;
    }

    /**
     * Get what was last read about the stream. Will be `null` until something has been fetched,
     * and again after a disconnect.
     */
    public get liveInfo(): LiveInfo | null {
        return this._liveInfo;
    }

    /**
     * Get the ID of the video the connection is reading, once known
     */
    public get videoId(): string | null {
        return this._liveInfo?.videoId ?? (this.channel.kind === 'video' ? this.channel.value : null);
    }

    /**
     * Check if a connection attempt is in progress
     */
    public get isConnecting() {
        return this._connectState === ConnectState.CONNECTING;
    }

    /**
     * Check if the connection is established
     */
    public get isConnected() {
        return this._connectState === ConnectState.CONNECTED;
    }

    /**
     * Get the current connection state including the cached live info
     */
    public get state(): YouTubeLiveConnectionState {
        return {
            isConnected: this.isConnected,
            isConnecting: this.isConnecting,
            videoId: this.videoId,
            liveInfo: this.liveInfo
        };
    }

    /**
     * Set the connection state to disconnected
     * @protected
     */
    protected setDisconnected() {
        this._connectState = ConnectState.DISCONNECTED;
        this._chatPollerInstance = null;
        this._liveInfo = null;
    }

    /**
     * Connects to the live chat of the channel's current stream
     *
     * @param videoId Video to connect to. If not specified, the stream the channel is broadcasting right now is used
     * @returns The current connection state
     */
    async connect(videoId?: string): Promise<YouTubeLiveConnectionState> {

        switch (this._connectState) {
            case ConnectState.CONNECTED:
                throw new AlreadyConnectedError('Already connected!');

            case ConnectState.CONNECTING:
                throw new AlreadyConnectingError('Already connecting!');

            default:
            case ConnectState.DISCONNECTED:
                let initialData: LiveChatResponse;

                try {
                    this._connectState = ConnectState.CONNECTING;
                    initialData = await this._connect(videoId);
                    this._connectState = ConnectState.CONNECTED;
                } catch (err) {
                    this._chatPollerInstance?.stop();
                    this.setDisconnected();
                    this.handleError(err as Error, 'Error while connecting');
                    throw err;
                }

                this.emit(ControlEvent.CONNECTED, this.state);

                // <Optional> Process the initial data
                if (this.options.processInitialData) {
                    this.processChatResponse(initialData);
                }

                return this.state;
        }
    }

    /**
     * Stop a connection attempt that disconnect() was called on while it was still in flight
     * @protected
     */
    protected assertStillConnecting(): void {
        if (this._connectState !== ConnectState.CONNECTING) {
            throw new Error('Disconnected while connecting.');
        }
    }

    /**
     * Connects to the live chat of the channel's current stream
     *
     * @param videoId Video to connect to. If not specified, the stream the channel is broadcasting right now is used
     * @returns The first chat response, which holds the chat's recent history
     * @protected
     */
    protected async _connect(videoId?: string): Promise<LiveChatResponse> {

        const liveInfo = await this._fetchLiveInfo(videoId);
        this.assertStillConnecting();

        if (!liveInfo.isLive) {
            throw new UserOfflineError(
                liveInfo.isUpcoming
                    ? 'The requested stream is scheduled but has not started yet.'
                    : 'The requested user isn\'t online :('
            );
        }

        let continuation = liveInfo.chatContinuation;

        if (!continuation) {
            throw new ChatUnavailableError('The stream is live but has no chat to read. Its chat may be turned off.');
        }

        // The page's token opens YouTube's default feed, "Top chat". The token for the full feed
        // only comes back with a chat response, so reading every message costs one request more.
        if (this.options.chatMode === 'live') {
            const opened = await RouteConfig.fetchLiveChat({ webClient: this.webClient, continuation });
            this.assertStillConnecting();
            continuation = opened.feeds?.live ?? continuation;
        }

        const chatPoller = this._chatPollerInstance = new LiveChatPoller(
            {
                webClient: this.webClient,
                continuation: continuation,
                pollIntervalMs: this.options.pollIntervalMs,
                maxPollFailures: this.options.maxPollFailures
            }
        );

        // Rejects if the first request fails, in which case the catch block of connect() takes over
        const initialData = await chatPoller.start();
        this.assertStillConnecting();

        chatPoller.on('chatResponse', (response) => this.processChatResponse(response));
        chatPoller.on('pollError', (err) => this.handleError(err, 'Failed to fetch live chat'));
        chatPoller.on('close', (event) => this.onChatPollerClose(chatPoller, event));

        return initialData;
    }

    /**
     * Disconnects the connection to the live chat
     */
    async disconnect(): Promise<void> {
        const chatPoller = this._chatPollerInstance;

        if (!this.isConnected || !chatPoller) {
            chatPoller?.stop();
            this.setDisconnected();
            return;
        }

        // Emits 'close', which is handled in onChatPollerClose
        chatPoller.stop();
    }

    /**
     * Read the stream's page: whether it is live, the video behind it, its title, viewers and chat tokens
     *
     * @param videoId Optional video to read instead of the channel's current stream
     */
    @HandleError('Failed to fetch live info.')
    public async fetchLiveInfo(videoId?: string): Promise<LiveInfo> {
        return this._fetchLiveInfo(videoId);
    }

    /**
     * Read the stream's page and keep what it says
     *
     * @param videoId Optional video to read instead of the channel's current stream
     * @protected
     */
    protected async _fetchLiveInfo(videoId?: string): Promise<LiveInfo> {

        const liveInfo = await RouteConfig.fetchLiveInfoComposite(
            {
                webClient: this.webClient,
                channel: this.channel,
                videoId
            }
        );

        // Every page ships the InnerTube context its own requests use; later requests should match it
        if (liveInfo.innertube.context) {
            this.webClient.innertubeContext = liveInfo.innertube.context;
        }

        this._liveInfo = liveInfo;
        return liveInfo;
    }

    /**
     * Fetch whether the channel is currently live. A scheduled stream that has not started is not live.
     *
     * @param videoId Optional video to check instead of the channel's current stream
     */
    @HandleError('Failed to retrieve live status.')
    public async fetchIsLive(videoId?: string): Promise<boolean> {
        return RouteConfig.fetchIsLiveComposite(
            {
                webClient: this.webClient,
                channel: this.channel,
                videoId
            }
        );
    }

    /**
     * Wait until the channel is live
     *
     * @param seconds Number of seconds to wait before checking if the channel is live again
     * @param abortSignal Process will keep checking every `seconds` seconds until the channel is live or the abort signal is triggered
     *
     */
    public async waitUntilLive(
        seconds: number = 60,
        abortSignal?: AbortSignal
    ): Promise<void> {
        seconds = Math.max(10, seconds);

        return new Promise<void>((resolve, reject) => {

            if (abortSignal?.aborted) {
                return reject(abortSignal.reason);
            }

            let timer: ReturnType<typeof setTimeout> | undefined;

            const cleanup = () => {
                if (timer !== undefined) clearTimeout(timer);
                abortSignal?.removeEventListener('abort', onAbort);
            };

            const onAbort = () => {
                cleanup();
                reject(abortSignal!.reason);
            };

            const check = async () => {
                try {
                    const isLive = await this.fetchIsLive();
                    if (abortSignal?.aborted) return; // abort handler already rejected
                    if (isLive) {
                        cleanup();
                        resolve();
                        return;
                    }
                    timer = setTimeout(check, seconds * 1000);
                } catch (err) {
                    if (abortSignal?.aborted) return;
                    cleanup();
                    reject(err);
                }
            };

            abortSignal?.addEventListener('abort', onAbort, { once: true });
            check();
        });
    }

    /**
     * Handle the chat poller stopping after the connection was established
     *
     * @param chatPoller The poller that closed
     * @param event Why it closed
     * @protected
     */
    protected onChatPollerClose(chatPoller: LiveChatPoller, event: LiveChatPollerCloseEvent): void {
        chatPoller.removeAllListeners();

        // A poller from an earlier connection must not tear down the current one
        if (this._chatPollerInstance !== chatPoller) {
            return;
        }

        this.setDisconnected();

        if (event.reason === 'streamEnded') {
            this.emit(ChatEvent.STREAM_END);
        }

        this.emit(ControlEvent.DISCONNECTED, event);
    }

    /**
     * Emit everything one chat response holds
     *
     * @param response The chat response
     * @protected
     */
    protected processChatResponse(response: LiveChatResponse): void {

        this.emit(ControlEvent.RAW_DATA, response);

        for (const action of response.actions) {
            this.emit(ControlEvent.CHAT_ACTION, action);

            try {
                this.processChatAction(action);
            } catch (ex) {
                this.handleError(ex as Error, 'Failed to process chat action');
            }
        }

        for (const update of response.reactions) {

            // YouTube sends the update every time, with empty buckets when nobody reacted
            if (update.reactionBuckets?.some((bucket) => (bucket.totalReactions ?? 0) > 0)) {
                this.emit(ChatEvent.REACTION, update);
            }
        }

    }

    /**
     * Emit the event one chat action stands for, if it has one
     *
     * @param action The chat action
     * @returns Whether an event was emitted
     * @protected
     */
    protected processChatAction(action: ChatAction): boolean {
        const emit = this.emit.bind(this) as (event: string, data: unknown) => boolean;

        const item = action.addChatItemAction?.item;

        if (item) {
            for (const [rendererName, event] of Object.entries(ChatItemEventMap)) {
                if (item[rendererName]) {
                    emit(event, item[rendererName]);
                    return true;
                }
            }

            return false;
        }

        for (const [actionName, event] of Object.entries(ChatActionEventMap)) {
            if (action[actionName]) {
                emit(event, action[actionName]);
                return true;
            }
        }

        return false;
    }

    /**
     * Handle the error event
     *
     * @param exception Exception object
     * @param info Additional information about the error
     * @protected
     */
    protected handleError(exception: Error, info: string): void {
        if (this.listenerCount(ControlEvent.ERROR) < 1) {
            return;
        }

        this.emit(ControlEvent.ERROR, { info, exception });
    }

}
