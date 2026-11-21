export const YouTubeWebConfigDefaults = {
    YOUTUBE_HOST_WEB: 'www.youtube.com',
    YOUTUBE_HOST_CONSENT: 'consent.youtube.com',
    YOUTUBE_HTTP_ORIGIN: 'https://www.youtube.com',
    DEFAULT_HTTP_CLIENT_HEADERS: {

        // SOCS marks the cookie notice as answered, so regions that show one serve the page instead
        'Cookie': 'SOCS=CAI',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/json,*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Origin': 'https://www.youtube.com',
        'Referer': 'https://www.youtube.com/'
    } as Record<string, string>,
    DEFAULT_HTTP_CLIENT_PARAMS: {} as Record<string, string>,
    DEFAULT_INNERTUBE_PARAMS: {
        'prettyPrint': 'false'
    } as Record<string, string>,

    // Used until a page has been read; every page ships the current values and those take over
    DEFAULT_INNERTUBE_CLIENT: {
        'clientName': 'WEB',
        'clientVersion': '2.20261206.00.00',
        'hl': 'en',
        'gl': 'US'
    },

    // The number YouTube's web client sends for clientName WEB in X-Youtube-Client-Name
    INNERTUBE_CLIENT_NAME_ID: '1'
};

export type YouTubeWebConfigDefaults = typeof YouTubeWebConfigDefaults;
