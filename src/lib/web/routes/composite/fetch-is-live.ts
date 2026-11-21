import { createRoute } from '@/lib/web/lib/route-wrapper';
import { CompositeFetchRoute } from '@/lib/web/routes/routes';
import { RouteConfig } from '@/lib/web/routes/registry';

// Imported for its type, and so that the route this one is built from is in the registry
import { FetchLiveInfoRouteParams } from '@/lib/web/routes/composite/fetch-live-info';
import '@/lib/web/routes/composite/fetch-live-info';

export type FetchIsLiveRouteParams = FetchLiveInfoRouteParams;


/**
 * Determines whether a channel (or one specific video) is on air right now.
 *
 * Resolves `false` for a channel that is not broadcasting and for a stream that is scheduled but has
 * not started. Rejects when the channel or video does not exist, so "offline" and "no such channel"
 * are never confused.
 *
 * @param webClient The HTTP client instance to use for making the request to the YouTube website.
 * @param channel The connection's target.
 * @param videoId A specific video to check instead of the channel's current stream.
 */
export const fetchIsLiveComposite = createRoute<FetchIsLiveRouteParams, boolean>(
    CompositeFetchRoute.FETCH_IS_LIVE,
    async ({ webClient, channel, videoId }) => {
        const liveInfo = await RouteConfig.fetchLiveInfoComposite({ webClient, channel, videoId });
        return liveInfo.isLive;
    }
);

RouteConfig.fetchIsLiveComposite = fetchIsLiveComposite;
