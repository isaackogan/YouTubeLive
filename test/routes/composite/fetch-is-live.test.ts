import { describe, expect, it, vi } from 'vitest';
import { RouteConfig } from '@/lib/web/routes/registry';
import { fetchIsLiveComposite } from '@/lib/web/routes/composite/fetch-is-live';
import { fetchLiveInfoComposite } from '@/lib/web/routes/composite/fetch-live-info';
import { UserNotFoundError, VideoUnavailableError } from '@/types/errors';
import {
    buildLiveInfo,
    buildPageHtml,
    buildPlayerResponse,
    buildWatchInitialData,
    createHtmlResponse,
    createMockWebClient,
    LIVE_PAGE_HTML,
    OFFLINE_CHANNEL_PAGE_HTML,
    TEST_HANDLE,
    TEST_VIDEO_ID
} from '../../lib';

const channel = { kind: 'handle', value: TEST_HANDLE } as const;
const video = { kind: 'video', value: TEST_VIDEO_ID } as const;

const SCHEDULED_PAGE_HTML = buildPageHtml({
    playerResponse: buildPlayerResponse({
        status: 'LIVE_STREAM_OFFLINE',
        videoDetails: { isLive: undefined, isUpcoming: true },
        liveBroadcastDetails: { isLiveNow: false }
    }),
    initialData: buildWatchInitialData()
});

describe('fetchLiveInfoComposite', () => {
    it('reads a channel from its live page', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await expect(fetchLiveInfoComposite({ webClient, channel })).resolves.toMatchObject({ videoId: TEST_VIDEO_ID });
        expect(webClient.getHtmlFromYouTubeWebsite).toHaveBeenCalledWith(`@${TEST_HANDLE}/live`);
    });

    it('reads a video target from its watch page', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await fetchLiveInfoComposite({ webClient, channel: video });

        expect(webClient.getHtmlFromYouTubeWebsite).toHaveBeenCalledWith('watch', { v: TEST_VIDEO_ID });
    });

    it('reads the watch page of a video ID given next to a channel', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await fetchLiveInfoComposite({ webClient, channel, videoId: 'abcdefghijk' });

        expect(webClient.getHtmlFromYouTubeWebsite).toHaveBeenCalledWith('watch', { v: 'abcdefghijk' });
    });
});

describe('RouteConfig', () => {
    it('holds every route, the composites included', () => {
        expect(Object.keys(RouteConfig).sort()).toEqual([
            'fetchIsLiveComposite',
            'fetchLiveChat',
            'fetchLiveInfoComposite',
            'fetchLivePage',
            'fetchWatchPage'
        ]);
        expect(RouteConfig.fetchLiveInfoComposite).toBe(fetchLiveInfoComposite);
        expect(RouteConfig.fetchIsLiveComposite).toBe(fetchIsLiveComposite);
    });

    it('lets a replaced base route change what the composites do', async () => {
        const webClient = createMockWebClient();
        const fetchLivePage = vi.spyOn(RouteConfig, 'fetchLivePage').mockResolvedValue(buildLiveInfo({ isLive: false }));

        await expect(fetchIsLiveComposite({ webClient, channel })).resolves.toBe(false);

        expect(fetchLivePage).toHaveBeenCalledWith({ webClient, channel });
        expect(webClient.getHtmlFromYouTubeWebsite).not.toHaveBeenCalled();
    });

    it('lets a replaced fetchLiveInfoComposite change what fetchIsLiveComposite does', async () => {
        const webClient = createMockWebClient();
        vi.spyOn(RouteConfig, 'fetchLiveInfoComposite').mockResolvedValue(buildLiveInfo({ isLive: true }));

        await expect(fetchIsLiveComposite({ webClient, channel })).resolves.toBe(true);
        expect(webClient.getHtmlFromYouTubeWebsite).not.toHaveBeenCalled();
    });
});

describe('fetchIsLiveComposite', () => {
    it('is true for a channel that is on air', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await expect(fetchIsLiveComposite({ webClient, channel })).resolves.toBe(true);
    });

    it('is false for a channel that is not on air', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(OFFLINE_CHANNEL_PAGE_HTML));

        await expect(fetchIsLiveComposite({ webClient, channel })).resolves.toBe(false);
    });

    it('is false for a channel whose next stream is only scheduled', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(SCHEDULED_PAGE_HTML));

        await expect(fetchIsLiveComposite({ webClient, channel })).resolves.toBe(false);
    });

    it('is true for a video that is on air', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await expect(fetchIsLiveComposite({ webClient, channel: video })).resolves.toBe(true);
    });

    it('rejects, rather than answering false, for a channel that does not exist', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse('', { statusCode: 404 }));

        await expect(fetchIsLiveComposite({ webClient, channel })).rejects.toBeInstanceOf(UserNotFoundError);
    });

    it('rejects, rather than answering false, for a video that does not exist', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(buildPageHtml({
            playerResponse: buildPlayerResponse({ status: 'ERROR', reason: 'Video unavailable', videoDetails: null })
        })));

        await expect(fetchIsLiveComposite({ webClient, channel: video })).rejects.toBeInstanceOf(VideoUnavailableError);
    });
});
