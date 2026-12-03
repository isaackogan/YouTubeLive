import { describe, expect, it } from 'vitest';
import { fetchWatchPageRoute } from '@/lib/web/routes/base/fetch-watch-page';
import { InvalidResponseError, VideoUnavailableError } from '@/types/errors';
import {
    buildPageHtml,
    buildPlayerResponse,
    buildWatchInitialData,
    createHtmlResponse,
    createMockWebClient,
    LIVE_PAGE_HTML,
    OFFLINE_CHANNEL_PAGE_HTML,
    TEST_VIDEO_ID
} from '../../lib';

describe('fetchWatchPageRoute', () => {
    it('reads a live stream from its watch page', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await expect(fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID })).resolves.toMatchObject({ isLive: true, videoId: TEST_VIDEO_ID });
        expect(webClient.getHtmlFromYouTubeWebsite).toHaveBeenCalledWith('watch', { v: TEST_VIDEO_ID });
    });

    it('resolves, not live, for a regular video', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(buildPageHtml({
            playerResponse: buildPlayerResponse({ videoDetails: { isLive: undefined }, liveBroadcastDetails: null }),
            initialData: buildWatchInitialData({ continuation: null })
        })));

        await expect(fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID })).resolves.toMatchObject({ isLive: false, chatContinuation: null });
    });

    it('resolves, not live, for a scheduled stream', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(buildPageHtml({
            playerResponse: buildPlayerResponse({
                status: 'LIVE_STREAM_OFFLINE',
                videoDetails: { isLive: undefined, isUpcoming: true },
                liveBroadcastDetails: { isLiveNow: false }
            }),
            initialData: buildWatchInitialData()
        })));

        await expect(fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID })).resolves.toMatchObject({ isLive: false, isUpcoming: true });
    });

    it.each([
        ['ERROR', 'Video unavailable'],
        ['LOGIN_REQUIRED', 'Private video'],
        ['UNPLAYABLE', undefined]
    ])('rejects with VideoUnavailableError on playability status %s', async (status, reason) => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(buildPageHtml({
            playerResponse: buildPlayerResponse({ status, reason, videoDetails: null })
        })));

        const error = await fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID }).catch((err) => err);

        expect(error).toBeInstanceOf(VideoUnavailableError);
        expect(error.config.status).toBe(status);
        expect(error.message).toContain(status);
        if (reason) expect(error.message).toContain(reason);
    });

    it('rejects when the page holds no player response', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(OFFLINE_CHANNEL_PAGE_HTML));

        await expect(fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID })).rejects.toBeInstanceOf(InvalidResponseError);
    });

    it('rejects when YouTube refuses the request', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse('', { statusCode: 429 }));

        await expect(fetchWatchPageRoute({ webClient, videoId: TEST_VIDEO_ID })).rejects.toThrow(/HTTP 429/);
    });
});
