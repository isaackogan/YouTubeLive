import { LiveInfo } from '@/types/client';
import { InnertubeConfig } from '@/types/web';

/**
 * Mutable configuration for reading YouTube's pages. Override the markers if YouTube ever changes
 * the script text that precedes one of the JSON blobs.
 */
export const PageParserConfig = {
    initialDataMarkers: ['var ytInitialData = ', 'window["ytInitialData"] = '],
    initialPlayerResponseMarkers: ['var ytInitialPlayerResponse = ', 'window["ytInitialPlayerResponse"] = '],
    ytcfgMarker: 'ytcfg.set('
};

/**
 * Read the JSON object that starts at the first `{` at or after `fromIndex`, by matching braces
 * outside of strings. Returns `null` when there is no complete object or it does not parse.
 *
 * @param text The text holding the object
 * @param fromIndex Where to start looking for the opening brace
 */
export function extractJsonObjectAt(text: string, fromIndex: number): Record<string, any> | null {
    const start = text.indexOf('{', fromIndex);
    if (start < 0) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i++) {
        const char = text[i];

        if (inString) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === '"') inString = false;
            continue;
        }

        if (char === '"') {
            inString = true;
        } else if (char === '{') {
            depth++;
        } else if (char === '}') {
            depth--;

            if (depth === 0) {
                try {
                    return JSON.parse(text.slice(start, i + 1));
                } catch {
                    return null;
                }
            }
        }
    }

    return null;
}

/**
 * Read the JSON object that follows the first of the given markers found in the text
 *
 * @param html The page
 * @param markers The script text right before the object, in order of preference
 */
export function extractJsonObjectAfter(html: string, markers: string[]): Record<string, any> | null {

    for (const marker of markers) {
        const index = html.indexOf(marker);
        if (index < 0) continue;

        // The object must begin right after the marker, not somewhere further down the page
        const afterMarker = index + marker.length;
        if (html[afterMarker] !== '{') continue;

        const parsed = extractJsonObjectAt(html, afterMarker);
        if (parsed) return parsed;
    }

    return null;
}

/**
 * Read the page's `ytcfg`. A page calls `ytcfg.set({...})` more than once; the objects are merged,
 * later calls winning.
 *
 * @param html The page
 */
export function extractYtcfg(html: string): Record<string, any> {
    const marker = PageParserConfig.ytcfgMarker;
    const ytcfg: Record<string, any> = {};

    let index = html.indexOf(marker);

    while (index >= 0) {
        const afterMarker = index + marker.length;

        if (html[afterMarker] === '{') {
            Object.assign(ytcfg, extractJsonObjectAt(html, afterMarker));
        }

        index = html.indexOf(marker, afterMarker);
    }

    return ytcfg;
}

export function extractInitialData(html: string): Record<string, any> | null {
    return extractJsonObjectAfter(html, PageParserConfig.initialDataMarkers);
}

export function extractInitialPlayerResponse(html: string): Record<string, any> | null {
    return extractJsonObjectAfter(html, PageParserConfig.initialPlayerResponseMarkers);
}

/**
 * Continuation tokens are URL-encoded inside the page's JSON and plain inside API responses.
 * The API wants them plain.
 *
 * @param token The token as found
 */
export function normalizeContinuationToken(token: string): string {
    if (!token.includes('%')) return token;

    try {
        return decodeURIComponent(token);
    } catch {
        return token;
    }
}

function readInnertubeConfig(ytcfg: Record<string, any>): InnertubeConfig {
    const context = ytcfg.INNERTUBE_CONTEXT?.client?.clientVersion ? ytcfg.INNERTUBE_CONTEXT : null;

    return {
        apiKey: ytcfg.INNERTUBE_API_KEY ?? null,
        clientVersion: ytcfg.INNERTUBE_CLIENT_VERSION ?? context?.client.clientVersion ?? null,
        visitorData: context?.client.visitorData ?? ytcfg.VISITOR_DATA ?? null,
        context
    };
}

function readContinuation(holder: Record<string, any> | undefined): string | null {
    const token = holder?.reloadContinuationData?.continuation
        ?? holder?.invalidationContinuationData?.continuation
        ?? holder?.timedContinuationData?.continuation;

    return typeof token === 'string' && token ? normalizeContinuationToken(token) : null;
}

/**
 * Read the token that opens the chat from a watch page's `liveChatRenderer`. It opens YouTube's
 * default feed ("Top chat"). The page's feed menu holds tokens too, but those are stubs the API
 * rejects; the usable ones come back with the first chat response.
 */
function readChatContinuation(initialData: Record<string, any> | null): string | null {
    const liveChatRenderer = initialData?.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
    if (!liveChatRenderer) return null;

    // A finished stream keeps a chat renderer, for the replay
    if (liveChatRenderer.isReplay) return null;

    return readContinuation(liveChatRenderer.continuations?.[0]);
}

function readConcurrentViewers(initialData: Record<string, any> | null): number | null {
    const contents: Record<string, any>[] = (
        initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents ?? []
    );

    for (const content of contents) {
        const viewCount = content?.videoPrimaryInfoRenderer?.viewCount?.videoViewCountRenderer;

        if (viewCount?.isLive && viewCount.originalViewCount !== undefined) {
            const parsed = parseInt(viewCount.originalViewCount);
            return Number.isNaN(parsed) ? null : parsed;
        }
    }

    return null;
}

/**
 * Turn a channel's live page, or a video's watch page, into a {@link LiveInfo}.
 *
 * A channel that is on air answers its `/live` URL with the stream's watch page. One that is not
 * answers with its channel page, which has no player response; one with a scheduled stream answers
 * with that stream's watch page, marked as upcoming.
 *
 * @param html The page
 */
export function parseLivePage(html: string): LiveInfo {
    const ytcfg = extractYtcfg(html);
    const initialData = extractInitialData(html);
    const playerResponse = extractInitialPlayerResponse(html);

    const videoDetails: Record<string, any> | undefined = playerResponse?.videoDetails;
    const microformat: Record<string, any> | undefined = playerResponse?.microformat?.playerMicroformatRenderer;
    const broadcast: Record<string, any> | undefined = microformat?.liveBroadcastDetails;
    const channelMetadata: Record<string, any> | undefined = initialData?.metadata?.channelMetadataRenderer;

    const isLive = videoDetails?.isLive === true && broadcast?.isLiveNow !== false;

    return {
        isLive,
        isUpcoming: videoDetails?.isUpcoming === true,
        videoId: videoDetails?.videoId ?? null,
        title: videoDetails?.title ?? null,
        channelId: videoDetails?.channelId ?? microformat?.externalChannelId ?? channelMetadata?.externalId ?? null,
        channelName: videoDetails?.author ?? microformat?.ownerChannelName ?? channelMetadata?.title ?? null,
        concurrentViewers: isLive ? readConcurrentViewers(initialData) : null,
        startTimestamp: broadcast?.startTimestamp ?? null,
        chatContinuation: readChatContinuation(initialData),
        innertube: readInnertubeConfig(ytcfg),
        playerResponse,
        initialData
    };
}
