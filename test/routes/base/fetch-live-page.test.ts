import { describe, expect, it } from 'vitest';
import { fetchLivePageRoute } from '@/lib/web/routes/base/fetch-live-page';
import { InvalidResponseError, UserNotFoundError } from '@/types/errors';
import {
    createHtmlResponse,
    createMockWebClient,
    LIVE_PAGE_HTML,
    OFFLINE_CHANNEL_PAGE_HTML,
    TEST_HANDLE,
    TEST_VIDEO_ID
} from '../../lib';

const channel = { kind: 'handle', value: TEST_HANDLE } as const;

describe('fetchLivePageRoute', () => {
    it('reads a live stream from the channel live page', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(LIVE_PAGE_HTML));

        await expect(fetchLivePageRoute({ webClient, channel })).resolves.toMatchObject({ isLive: true, videoId: TEST_VIDEO_ID });
        expect(webClient.getHtmlFromYouTubeWebsite).toHaveBeenCalledWith(`@${TEST_HANDLE}/live`);
    });

    it('resolves, not live, for a channel that is not on air', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse(OFFLINE_CHANNEL_PAGE_HTML));

        await expect(fetchLivePageRoute({ webClient, channel })).resolves.toMatchObject({ isLive: false, videoId: null, channelName: 'MrBeast' });
    });

    it('rejects with UserNotFoundError when YouTube answers 404', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse('<html><title>404 Not Found</title></html>', { statusCode: 404 }));

        await expect(fetchLivePageRoute({ webClient, channel })).rejects.toBeInstanceOf(UserNotFoundError);
    });

    it('rejects when YouTube answers with its consent page', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(
            createHtmlResponse('<html>Before you continue</html>', { url: 'https://consent.youtube.com/m?continue=https%3A%2F%2Fwww.youtube.com%2F' })
        );

        await expect(fetchLivePageRoute({ webClient, channel })).rejects.toThrow(/cookie-consent/);
    });

    it.each([403, 429, 500, 503])('rejects with InvalidResponseError on HTTP %i', async (statusCode) => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse('<html></html>', { statusCode }));

        await expect(fetchLivePageRoute({ webClient, channel })).rejects.toBeInstanceOf(InvalidResponseError);
    });

    it('rejects when the page holds no ytInitialData', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockResolvedValue(createHtmlResponse('<html><body>Unusual traffic</body></html>'));

        await expect(fetchLivePageRoute({ webClient, channel })).rejects.toThrow(/\[fetchLivePageRoute\].*ytInitialData/);
    });

    it('passes a transport failure through', async () => {
        const webClient = createMockWebClient();
        webClient.getHtmlFromYouTubeWebsite.mockRejectedValue(new Error('socket hang up'));

        await expect(fetchLivePageRoute({ webClient, channel })).rejects.toThrow('socket hang up');
    });
});
