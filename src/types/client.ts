import type { YouTubeGotHttpConfig, InnertubeConfig } from '@/types/web';
import type { YouTubeWebConfigDefaults } from '@/lib/web/defaults';
import type { ChatMode } from '@/types/chat';

export type ChannelTargetKind = 'handle' | 'channel' | 'custom' | 'user' | 'video';

/**
 * What the connection points at: a channel in one of its four URL forms, or one specific video.
 */
export type ChannelTarget = {
    kind: ChannelTargetKind;
    value: string;
};

/**
 * What a channel's live page (or a video's watch page) says about the stream.
 */
export type LiveInfo = {
    /** True only while the stream is on air. A scheduled stream that has not started is not live. */
    isLive: boolean;
    /** True when the page shows a scheduled stream that has not started yet. */
    isUpcoming: boolean;
    videoId: string | null;
    title: string | null;
    channelId: string | null;
    channelName: string | null;
    /** People watching right now, when the page says so. */
    concurrentViewers: number | null;
    /** When the stream went on air (ISO 8601). */
    startTimestamp: string | null;
    /** The token to start reading the chat with, or `null` when the page has no live chat. */
    chatContinuation: string | null;
    innertube: InnertubeConfig;
    /** The page's `ytInitialPlayerResponse`, absent on a channel page. */
    playerResponse: Record<string, any> | null;
    /** The page's `ytInitialData`. */
    initialData: Record<string, any> | null;
};

export type YouTubeLiveConnectionOptions = {
    /** Emit the recent messages YouTube returns with the first chat request. Defaults to true. */
    processInitialData: boolean;

    /** Which chat feed to read. Defaults to `live` (every message). */
    chatMode: ChatMode;

    /**
     * Milliseconds between chat requests. YouTube suggests its own wait with every response; the
     * shorter of the two is used. Defaults to 3000.
     */
    pollIntervalMs: number;

    /** Chat requests that may fail in a row before the connection gives up. Defaults to 3. */
    maxPollFailures: number;

    /** Got options: proxy agent, timeout, retries. Headers and searchParams are merged with the defaults. */
    webClientOptions?: YouTubeGotHttpConfig;

    /** Shallow replacement of the HTTP config fields (hosts, headers, params, InnerTube client). */
    webConfigOverrides?: Partial<YouTubeWebConfigDefaults>;
}

export type YouTubeLiveConstructorConnectionOptions = Partial<YouTubeLiveConnectionOptions>;

export type YouTubeLiveConnectionMutableOptions = Pick<
    YouTubeLiveConnectionOptions,
    'processInitialData' | 'chatMode' | 'pollIntervalMs' | 'maxPollFailures'
>;
