import { ChannelTarget, LiveInfo } from '@/types/client';
import { YouTubeHttpRouteArgs } from '@/types/route';
import { createRoute } from '@/lib/web/lib/route-wrapper';
import { CompositeFetchRoute } from '@/lib/web/routes/routes';
import { RouteConfig } from '@/lib/web/routes/registry';

export type FetchLiveInfoRouteParams = YouTubeHttpRouteArgs<{
    channel: ChannelTarget,
    videoId?: string
}>;


/**
 * Reads the stream a connection points at, from whichever page describes it:
 *   - the watch page, when a video ID is given or the target is itself a video
 *   - the channel's live page otherwise
 *
 * @param webClient The HTTP client instance to use for making the request to the YouTube website.
 * @param channel The connection's target.
 * @param videoId A specific video to read instead of the channel's current stream.
 */
export const fetchLiveInfoComposite = createRoute<FetchLiveInfoRouteParams, LiveInfo>(
    CompositeFetchRoute.FETCH_LIVE_INFO,
    async ({ webClient, channel, videoId }) => {

        videoId ||= channel.kind === 'video' ? channel.value : undefined;

        if (videoId) {
            return RouteConfig.fetchWatchPage({ webClient, videoId });
        }

        return RouteConfig.fetchLivePage({ webClient, channel });
    }
);

RouteConfig.fetchLiveInfoComposite = fetchLiveInfoComposite;
