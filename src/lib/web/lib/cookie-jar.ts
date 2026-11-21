import { YouTubeWebConfigDefaults } from '@/lib/web/defaults';
import { AbstractYouTubeCookieJar } from '@/types/web';


/**
 * Cookie jar for got.
 *
 * Cookies are kept in a simple name/value store and are not scoped by request URL, path, or domain:
 * the client only ever talks to YouTube, and whatever YouTube sets is sent back on every request.
 */
export default class YouTubeCookieJar implements AbstractYouTubeCookieJar {

    /**
     * The internal cookie store. The keys are cookie names, the values are cookie values as received.
     */
    public readonly store: Record<string, string>;

    /**
     * @param webConfig The web config of the HTTP client; its default Cookie header seeds the store
     */
    constructor(
        public readonly webConfig: YouTubeWebConfigDefaults
    ) {
        this.store = YouTubeCookieJar.parseCookies(webConfig.DEFAULT_HTTP_CLIENT_HEADERS.Cookie);
    }

    /**
     * Process a single set-cookie header
     *
     * @param setCookieHeader The set-cookie header
     */
    public async processSetCookieHeader(setCookieHeader: unknown): Promise<void> {

        if (typeof setCookieHeader !== 'string') {
            return;
        }

        const nameValuePart = setCookieHeader.split(';')[0];
        const parts = nameValuePart.split('=');
        const cookieName = parts.shift()?.trim();
        const cookieValue = parts.join('=').trim();

        if (cookieName) {
            this.store[cookieName] = cookieValue;
        }

    }

    /**
     * @param __url Ignored, cookies are not scoped
     */
    async getCookieString(__url: string = ''): Promise<string> {
        return Object.entries(this.store)
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
    }

    /**
     * @param rawCookie The raw cookie string from the set-cookie header
     * @param __url Ignored, cookies are not scoped
     */
    async setCookie(rawCookie: string, __url: string = ''): Promise<void> {
        if (!rawCookie) return;
        await this.processSetCookieHeader(rawCookie);
    }

    /**
     * Parse a cookie header string into a name/value record. For example, 'SOCS=CAI; PREF=hl=en'
     * becomes { SOCS: 'CAI', PREF: 'hl=en' }
     *
     * @param header The Cookie header
     */
    private static parseCookies(header: string | undefined): Record<string, string> {
        const cookies: Record<string, string> = {};
        if (!header) return cookies;

        header.split(';').forEach((pair) => {
            const parts = pair.trim().split('=');
            const cookieName = parts.shift();
            if (!cookieName) return;
            cookies[cookieName] = parts.join('=');
        });

        return cookies;
    }

}
