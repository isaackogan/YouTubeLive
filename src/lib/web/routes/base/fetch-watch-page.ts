import { InvalidResponseError, VideoUnavailableError } from '@/types/errors';
import { LiveInfo } from '@/types/client';
import { YouTubeHttpRouteArgs } from '@/types/route';
import { createRoute } from '@/lib/web/lib/route-wrapper';
import { parseLivePage } from '@/lib/web/lib/page-parser';
import { BaseFetchRoute } from '@/lib/web/routes/routes';
import { assertYouTubePage } from '@/lib/web/routes/base/page-response';

export type FetchWatchPageRouteParams = YouTubeHttpRouteArgs<{ videoId: string }>;

/**
 * Playability statuses that still describe a real, readable stream. `LIVE_STREAM_OFFLINE` is what a
 * scheduled stream reports before it starts.
 */
export const WatchPageRouteConfig = {
    readableStatuses: ['OK', 'LIVE_STREAM_OFFLINE']
};


/**
 * Fetches a video's watch page (`/watch?v=…`) and reads the stream it shows. Use this to check or
 * connect to one specific stream rather than whatever a channel is broadcasting.
 *
 * A video that is not a live stream resolves with `isLive: false`. A video that does not exist, is
 * private or cannot be played rejects with `VideoUnavailableError`.
 *
 * @param webClient The HTTP client instance to use for making the request to the YouTube website.
 * @param videoId The 11-character ID of the video.
 */
export const fetchWatchPageRoute = createRoute<FetchWatchPageRouteParams, LiveInfo>(
    BaseFetchRoute.FETCH_WATCH_PAGE,
    async ({ webClient, videoId, routeId }) => {

        const response = await webClient.getHtmlFromYouTubeWebsite('watch', { v: videoId });

        assertYouTubePage(routeId, webClient, response);

        const liveInfo = parseLivePage(response.body);

        if (!liveInfo.playerResponse) {
            throw new InvalidResponseError({ routeId }, 'Failed to extract ytInitialPlayerResponse from the watch page, you might be blocked by YouTube.');
        }

        const playability: Record<string, any> | undefined = liveInfo.playerResponse.playabilityStatus;
        const status: string | undefined = playability?.status;

        if (!liveInfo.videoId || !status || !WatchPageRouteConfig.readableStatuses.includes(status)) {
            throw new VideoUnavailableError(
                { routeId, status },
                `The video "${videoId}" is unavailable (${status ?? 'no status'}${playability?.reason ? `: ${playability.reason}` : ''}).`
            );
        }

        return liveInfo;
    }
);
