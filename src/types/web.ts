import { OptionsInit as BaseGotHttpConfig, PromiseCookieJar } from 'got';

/**
 * The `context` object every InnerTube (youtubei) request carries. YouTube's pages ship a full one;
 * only `client.clientName` and `client.clientVersion` are required by the live chat endpoint.
 */
export type InnertubeContext = Record<string, any> & {
    client: Record<string, any> & {
        clientName: string;
        clientVersion: string;
        hl?: string;
        gl?: string;
        visitorData?: string;
    }
};

/**
 * What a YouTube page says about the InnerTube API it talks to.
 */
export type InnertubeConfig = {
    apiKey: string | null;
    clientVersion: string | null;
    visitorData: string | null;
    context: InnertubeContext | null;
};

export interface AbstractYouTubeCookieJar extends PromiseCookieJar {

    // Inherited
    getCookieString: (url: string) => Promise<string>;
    setCookie: (rawCookie: string, url: string) => Promise<unknown>;

    // Added
    processSetCookieHeader(setCookieHeader: unknown): Promise<void>;
}

/**
 * Got options for the HTTP client. Narrowed to Record-based params; the client keeps its own cookie jar.
 */
export type YouTubeGotHttpConfig = Omit<BaseGotHttpConfig, 'searchParams' | 'cookieJar' | 'headers'> & {
    searchParams?: Record<string, string>,
    headers?: Record<string, string>
};

export type YouTubeHttpClientRequestParams =
    Omit<BaseGotHttpConfig, 'url' | 'prefixUrl' | 'searchParams' | 'cookieJar' | 'headers'>
    & {
    host: string;
    path: string;
    headers?: Record<string, string>
    searchParams?: Record<string, string>;
};

export type YouTubeHtmlResponse = {
    statusCode: number;
    /** The URL the response came from, after redirects. */
    url: string;
    body: string;
};
