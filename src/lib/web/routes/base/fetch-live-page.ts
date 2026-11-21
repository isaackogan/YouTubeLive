import { InvalidResponseError, UserNotFoundError } from '@/types/errors';
import { ChannelTarget, LiveInfo } from '@/types/client';
import { YouTubeHttpRouteArgs } from '@/types/route';
import { createRoute } from '@/lib/web/lib/route-wrapper';
import { getLivePagePath } from '@/lib/web/lib/channel';
import { parseLivePage } from '@/lib/web/lib/page-parser';
import { BaseFetchRoute } from '@/lib/web/routes/routes';
import { assertYouTubePage } from '@/lib/web/routes/base/page-response';

export type FetchLivePageRouteParams = YouTubeHttpRouteArgs<{ channel: ChannelTarget }>;


/**
 * Fetches a channel's live page (`/@handle/live`) and reads the stream it shows.
 *
 * YouTube answers this URL with the watch page of the channel's current stream when it is on air,
 * with the watch page of its next scheduled stream when one is planned, and with the plain channel
 * page otherwise. All three resolve; `isLive` tells them apart. Only a channel that does not exist
 * rejects, with `UserNotFoundError`.
 *
 * @param webClient The HTTP client instance to use for making the request to the YouTube website.
 * @param channel The channel whose live page is fetched.
 */
export const fetchLivePageRoute = createRoute<FetchLivePageRouteParams, LiveInfo>(
    BaseFetchRoute.FETCH_LIVE_PAGE,
    async ({ webClient, channel, routeId }) => {

        const response = await webClient.getHtmlFromYouTubeWebsite(getLivePagePath(channel));

        if (response.statusCode === 404) {
            throw new UserNotFoundError({ routeId }, `The channel "${channel.value}" does not exist.`);
        }

        assertYouTubePage(routeId, webClient, response);

        const liveInfo = parseLivePage(response.body);

        if (!liveInfo.initialData) {
            throw new InvalidResponseError({ routeId }, 'Failed to extract ytInitialData from the live page, you might be blocked by YouTube.');
        }

        return liveInfo;
    }
);
