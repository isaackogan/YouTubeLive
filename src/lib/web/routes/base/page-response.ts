import { InvalidResponseError } from '@/types/errors';
import { YouTubeHtmlResponse } from '@/types/web';
import { YouTubeHttpClient } from '@/lib/web/lib/http-client';

/**
 * Reject the answers that are not a YouTube page at all: the cookie-consent wall, a block page,
 * a server error. A 404 is left to the caller, since what it means depends on the page asked for.
 *
 * @param routeId The route the page was fetched for
 * @param webClient The client that fetched it
 * @param response The page response
 */
export function assertYouTubePage(routeId: string, webClient: YouTubeHttpClient, response: YouTubeHtmlResponse): void {

    let host: string = '';
    try {
        host = new URL(response.url).hostname;
    } catch {
        // No usable URL on the response; the status check below still applies
    }

    if (host === webClient.webConfig.YOUTUBE_HOST_CONSENT) {
        throw new InvalidResponseError(
            { routeId },
            'YouTube answered with its cookie-consent page instead of the page asked for.',
            'Send a consent cookie (SOCS) through webConfigOverrides.DEFAULT_HTTP_CLIENT_HEADERS.Cookie.'
        );
    }

    if (response.statusCode === 429 || response.statusCode === 403) {
        throw new InvalidResponseError({ routeId }, `YouTube refused the request (HTTP ${response.statusCode}). You might be rate limited or blocked.`);
    }

    if (response.statusCode >= 500) {
        throw new InvalidResponseError({ routeId }, `YouTube answered with a server error (HTTP ${response.statusCode}).`);
    }
}
