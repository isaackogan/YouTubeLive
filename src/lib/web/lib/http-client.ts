import got, { Got, Method } from 'got';
import YouTubeCookieJar from '@/lib/web/lib/cookie-jar';
import { YouTubeWebConfigDefaults } from '@/lib/web/defaults';
import {
    InnertubeContext,
    YouTubeGotHttpConfig,
    YouTubeHtmlResponse,
    YouTubeHttpClientRequestParams
} from '@/types/web';


export class YouTubeHttpClient {

    // HTTP Client Instance, protected to hint that you should be careful when accessing this
    protected readonly _gotInstance: Got;
    protected readonly _webConfig: YouTubeWebConfigDefaults;

    // Publicly accessible options
    public readonly clientParams: Record<string, string>;
    public readonly clientHeaders: Record<string, string>;
    public readonly cookieJar: YouTubeCookieJar;

    /**
     * The InnerTube context sent with every youtubei request. Starts as the configured default
     * client and is replaced by the one a YouTube page ships, once a page has been read.
     */
    public innertubeContext: InnertubeContext;

    /**
     * Instantiate a YouTube HTTP Client
     *
     * @param webConfig Config for requests to YouTube
     * @param gotHttpConfig Rarely needed override for the Got HTTP library configuration
     */
    constructor(
        webConfig: YouTubeWebConfigDefaults,
        gotHttpConfig?: YouTubeGotHttpConfig
    ) {

        // Pull anything we manage ourselves out of the got config so it doesn't end up frozen on got's defaults.
        const { headers: userHeaders, searchParams: userSearchParams, ...gotOptions } = gotHttpConfig || {};

        // Merge headers & params
        const cleanWebConfig = structuredClone(webConfig);
        cleanWebConfig.DEFAULT_HTTP_CLIENT_PARAMS = { ...cleanWebConfig.DEFAULT_HTTP_CLIENT_PARAMS, ...userSearchParams };
        cleanWebConfig.DEFAULT_HTTP_CLIENT_HEADERS = { ...cleanWebConfig.DEFAULT_HTTP_CLIENT_HEADERS, ...userHeaders };

        // Assign internally managed objects
        this.clientParams = cleanWebConfig.DEFAULT_HTTP_CLIENT_PARAMS;
        this.clientHeaders = cleanWebConfig.DEFAULT_HTTP_CLIENT_HEADERS;
        this.cookieJar = new YouTubeCookieJar(cleanWebConfig);
        this.innertubeContext = { client: { ...cleanWebConfig.DEFAULT_INNERTUBE_CLIENT } };
        this._webConfig = cleanWebConfig;

        // The jar owns the cookies from here on; a Cookie header next to it would be sent twice
        delete this.clientHeaders.Cookie;

        // Got instance: transport only. NO headers, NO searchParams in the defaults; those live on `this`.
        this._gotInstance = got.extend({

            // Base timeout, can be overridden
            timeout: {
                request: parseInt(process.env.YOUTUBE_CLIENT_TIMEOUT || '10000')
            },

            // Generic options
            ...gotOptions,

            // Explicitly set as we handle this within the client itself
            // Must never be overridden
            searchParams: undefined,
            headers: undefined,
            cookieJar: this.cookieJar
        });

    }

    /**
     * The resolved web config this client was built with
     */
    public get webConfig(): YouTubeWebConfigDefaults {
        return this._webConfig;
    }

    /**
     * Issue an HTTP request, merging the per-call options with the live client state
     * (headers, search params, cookie jar).
     *
     * - `host`: host portion of the request URL.
     * - `path`: path appended to the host.
     * - `searchParams`: merged on top of `clientParams`; per-call values win.
     * - `method`: HTTP method, defaulting to `GET`.
     * - `headers`: merged on top of `clientHeaders`; per-call values win.
     *
     * Other fields are forwarded to `got` (body, responseType, retry, etc.).
     */
    public async request(
        {
            host,
            path,
            searchParams,
            method = 'GET',
            headers,
            ...extraOptions
        }: YouTubeHttpClientRequestParams
    ) {

        // Merge live state from the client into per-call options. Per-call values win on key collision.
        const mergedHeaders: Record<string, string> = { ...this.clientHeaders, ...headers };
        const mergedParams: Record<string, string> = { ...this.clientParams, ...searchParams };

        const query = new URLSearchParams(mergedParams).toString();
        const url = `https://${host}/${path}${query ? `?${query}` : ''}`;

        return this._gotInstance(
            url,
            {
                headers: mergedHeaders,
                method: method as Method,
                ...extraOptions
            }
        );

    }

    /**
     * Get a page from the YouTube website. Does not throw on a 4xx or 5xx: the status is returned
     * for the caller to judge, since a 404 is how YouTube says a channel does not exist.
     *
     * @param path Path to the HTML page
     * @param searchParams Query parameters to be sent with the request
     * @param options Additional request options
     */
    public async getHtmlFromYouTubeWebsite(
        path: string,
        searchParams: Record<string, string> = {},
        options: Partial<YouTubeHttpClientRequestParams> = {}
    ): Promise<YouTubeHtmlResponse> {

        const fetchResponse = await this.request(
            {
                host: this._webConfig.YOUTUBE_HOST_WEB,
                path: path,
                searchParams: searchParams,
                responseType: 'text',
                throwHttpErrors: false,
                ...options
            }
        );

        return {
            statusCode: fetchResponse.statusCode,
            url: fetchResponse.url,
            body: fetchResponse.body as unknown as string
        };
    }

    /**
     * Post to YouTube's InnerTube API (`youtubei/v1`). The client's InnerTube context is added to
     * the body, along with the headers YouTube's web client sends next to it.
     *
     * @param path Path under `youtubei/v1/`, for example `live_chat/get_live_chat`
     * @param data The request body, without `context`
     * @param context Rarely needed override for the client's InnerTube context
     * @param options Additional request options
     */
    public async postJsonObjectToInnertubeApi<T extends Record<string, any>>(
        path: string,
        data: Record<string, any>,
        context: InnertubeContext = this.innertubeContext,
        options: Partial<YouTubeHttpClientRequestParams> = {}
    ): Promise<T> {

        const innertubeHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Youtube-Client-Name': this._webConfig.INNERTUBE_CLIENT_NAME_ID,
            'X-Youtube-Client-Version': context.client.clientVersion
        };

        if (context.client.visitorData) {
            innertubeHeaders['X-Goog-Visitor-Id'] = context.client.visitorData;
        }

        const fetchResponse = await this.request(
            {
                host: this._webConfig.YOUTUBE_HOST_WEB,
                path: 'youtubei/v1/' + path,
                body: JSON.stringify({ context, ...data }),
                responseType: 'json',
                method: 'POST',
                ...options,
                searchParams: {
                    ...this._webConfig.DEFAULT_INNERTUBE_PARAMS,
                    ...options.searchParams
                },
                headers: {
                    ...innertubeHeaders,
                    ...options.headers
                }
            }
        );

        return fetchResponse.body as unknown as T;
    }

}
