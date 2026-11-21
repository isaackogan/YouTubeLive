import {
    ChatContinuation,
    ChatFeeds,
    LiveChatRawResponse,
    LiveChatResponse,
    ReactionUpdate
} from '@/types/chat';
import { InnertubeContext } from '@/types/web';
import { YouTubeHttpRouteArgs } from '@/types/route';
import { createRoute } from '@/lib/web/lib/route-wrapper';
import { normalizeContinuationToken } from '@/lib/web/lib/page-parser';
import { BaseFetchRoute } from '@/lib/web/routes/routes';
import { InvalidResponseError } from '@/types/errors';

export type FetchLiveChatRouteParams = YouTubeHttpRouteArgs<{
    continuation: string,
    context?: InnertubeContext
}>;

/**
 * Mutable configuration for `fetchLiveChatRoute`.
 */
export const LiveChatRouteConfig = {
    path: 'live_chat/get_live_chat'
};

/**
 * Pull the next continuation out of a live chat response. YouTube wraps the token in an object
 * named after how its own client should use it (wait for a push, wait a set time, reload).
 *
 * @param raw The response body
 */
export function readChatContinuation(raw: LiveChatRawResponse): ChatContinuation | null {
    const holder = raw.continuationContents?.liveChatContinuation?.continuations?.[0];
    if (!holder) return null;

    for (const [kind, data] of Object.entries(holder)) {
        if (typeof data?.continuation !== 'string' || !data.continuation) continue;

        const timeoutMs = Number(data.timeoutMs);

        return {
            kind,
            token: normalizeContinuationToken(data.continuation),
            timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : null
        };
    }

    return null;
}

/**
 * Pull the tokens of the two chat feeds out of a live chat response. They sit in the chat header's
 * feed menu, which only a response that opens the chat carries. The menu lists "Top chat" first and
 * "Live chat" second; the titles are translated, so position is what counts.
 *
 * @param raw The response body
 */
export function readChatFeeds(raw: LiveChatRawResponse): ChatFeeds | null {
    const menuItems: Record<string, any>[] | undefined = (
        raw.continuationContents?.liveChatContinuation?.header?.liveChatHeaderRenderer
            ?.viewSelector?.sortFilterSubMenuRenderer?.subMenuItems
    );

    if (!Array.isArray(menuItems)) return null;

    const readToken = (item: Record<string, any> | undefined): string | null => {
        const token = item?.continuation?.reloadContinuationData?.continuation;
        return typeof token === 'string' && token ? normalizeContinuationToken(token) : null;
    };

    const feeds: ChatFeeds = { top: readToken(menuItems[0]), live: readToken(menuItems[1]) };
    return feeds.top || feeds.live ? feeds : null;
}

/**
 * Pull the emoji reaction updates out of a live chat response. They do not arrive as chat actions
 * but as entity updates next to them.
 *
 * @param raw The response body
 */
export function readReactionUpdates(raw: LiveChatRawResponse): ReactionUpdate[] {
    const mutations = raw.frameworkUpdates?.entityBatchUpdate?.mutations ?? [];
    const updates: ReactionUpdate[] = [];

    for (const mutation of mutations) {
        const entity = mutation?.payload?.emojiFountainDataEntity;
        if (entity) updates.push(entity);
    }

    return updates;
}


/**
 * Fetches one batch of live chat: everything that happened since the continuation token was issued,
 * and the token for the next batch.
 *
 * The first token comes from the stream's page (`LiveInfo.chatContinuation`); a request with it
 * returns the chat's recent history on the default feed, and the tokens that reopen the chat on
 * either feed. A response without a next token means the chat is over.
 *
 * @param webClient The HTTP client instance to use for making the request to YouTube's InnerTube API.
 * @param continuation The token from the page, or from the previous response.
 * @param context Rarely needed override for the client's InnerTube context.
 */
export const fetchLiveChatRoute = createRoute<FetchLiveChatRouteParams, LiveChatResponse>(
    BaseFetchRoute.FETCH_LIVE_CHAT,
    async ({ webClient, continuation, context, routeId }) => {

        const raw = await webClient.postJsonObjectToInnertubeApi<LiveChatRawResponse>(
            LiveChatRouteConfig.path,
            { continuation: normalizeContinuationToken(continuation) },
            context
        );

        if (!raw || typeof raw !== 'object') {
            throw new InvalidResponseError({ routeId }, 'The live chat response is not a JSON object.');
        }

        if (raw.error) {
            throw new InvalidResponseError(
                { routeId },
                `YouTube rejected the live chat request (${raw.error.code ?? 'no code'}: ${raw.error.message ?? raw.error.status ?? 'no message'}).`
            );
        }

        return {
            continuation: readChatContinuation(raw),
            feeds: readChatFeeds(raw),
            actions: raw.continuationContents?.liveChatContinuation?.actions ?? [],
            reactions: readReactionUpdates(raw),
            raw
        };
    }
);
