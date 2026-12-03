import { describe, expect, it, vi } from 'vitest';
import { YouTubeHttpClient } from '@/lib/web/lib/http-client';
import { getWebConfig } from '@/lib/web/config';
import YouTubeCookieJar from '@/lib/web/lib/cookie-jar';

function createClient(...args: Partial<ConstructorParameters<typeof YouTubeHttpClient>>) {
    const client = new YouTubeHttpClient(args[0] ?? getWebConfig(), args[1]);
    const request = vi.spyOn(client, 'request');
    return { client, request };
}

describe('YouTubeHttpClient', () => {
    it('moves the default Cookie header into the cookie jar', async () => {
        const { client } = createClient();

        expect(client.clientHeaders.Cookie).toBeUndefined();
        await expect(client.cookieJar.getCookieString()).resolves.toBe('SOCS=CAI');
    });

    it('merges user headers and search params over the defaults', () => {
        const { client } = createClient(getWebConfig(), { headers: { 'User-Agent': 'custom-agent' }, searchParams: { hl: 'de' } });

        expect(client.clientHeaders['User-Agent']).toBe('custom-agent');
        expect(client.clientHeaders['Accept-Language']).toBe('en-US,en;q=0.9');
        expect(client.clientParams).toEqual({ hl: 'de' });
    });

    it('does not change the config it was given', () => {
        const webConfig = getWebConfig();
        createClient(webConfig, { headers: { 'X-Extra': '1' } });

        expect(webConfig.DEFAULT_HTTP_CLIENT_HEADERS.Cookie).toBe('SOCS=CAI');
        expect(webConfig.DEFAULT_HTTP_CLIENT_HEADERS['X-Extra']).toBeUndefined();
    });

    it('starts with the default InnerTube client as its context', () => {
        const { client } = createClient();

        expect(client.innertubeContext).toEqual({ client: getWebConfig().DEFAULT_INNERTUBE_CLIENT });
    });

    it('fetches a page as text without throwing on an error status', async () => {
        const { client, request } = createClient();
        request.mockResolvedValue({ statusCode: 404, url: 'https://www.youtube.com/@nobody/live', body: '<html></html>' } as any);

        await expect(client.getHtmlFromYouTubeWebsite('@nobody/live')).resolves.toEqual({
            statusCode: 404,
            url: 'https://www.youtube.com/@nobody/live',
            body: '<html></html>'
        });

        expect(request).toHaveBeenCalledWith({
            host: 'www.youtube.com',
            path: '@nobody/live',
            searchParams: {},
            responseType: 'text',
            throwHttpErrors: false
        });
    });

    it('posts to InnerTube with the context in the body and the matching headers', async () => {
        const { client, request } = createClient();
        client.innertubeContext = { client: { clientName: 'WEB', clientVersion: '2.2026', visitorData: 'visitor' } };
        request.mockResolvedValue({ body: { ok: true } } as any);

        await expect(client.postJsonObjectToInnertubeApi('live_chat/get_live_chat', { continuation: 'token' })).resolves.toEqual({ ok: true });

        const params = request.mock.calls[0][0];
        expect(params).toMatchObject({
            host: 'www.youtube.com',
            path: 'youtubei/v1/live_chat/get_live_chat',
            method: 'POST',
            responseType: 'json',
            searchParams: { prettyPrint: 'false' },
            headers: {
                'Content-Type': 'application/json',
                'X-Youtube-Client-Name': '1',
                'X-Youtube-Client-Version': '2.2026',
                'X-Goog-Visitor-Id': 'visitor'
            }
        });
        expect(JSON.parse(params.body as string)).toEqual({
            context: { client: { clientName: 'WEB', clientVersion: '2.2026', visitorData: 'visitor' } },
            continuation: 'token'
        });
    });

    it('leaves the visitor header out when the context has no visitor data', async () => {
        const { client, request } = createClient();
        request.mockResolvedValue({ body: {} } as any);

        await client.postJsonObjectToInnertubeApi('live_chat/get_live_chat', {});

        expect(request.mock.calls[0][0].headers).not.toHaveProperty('X-Goog-Visitor-Id');
    });

    it('uses a context passed for one call instead of its own', async () => {
        const { client, request } = createClient();
        request.mockResolvedValue({ body: {} } as any);

        await client.postJsonObjectToInnertubeApi('live_chat/get_live_chat', {}, { client: { clientName: 'WEB', clientVersion: 'other' } });

        expect(request.mock.calls[0][0].headers).toMatchObject({ 'X-Youtube-Client-Version': 'other' });
        expect(JSON.parse(request.mock.calls[0][0].body as string).context.client.clientVersion).toBe('other');
    });
});

describe('YouTubeCookieJar', () => {
    it('keeps what YouTube sets and sends it back', async () => {
        const jar = new YouTubeCookieJar(getWebConfig());

        await jar.setCookie('VISITOR_INFO1_LIVE=abc123; Domain=.youtube.com; Path=/; Secure; HttpOnly', 'https://www.youtube.com/');
        await jar.setCookie('PREF=hl=en&tz=UTC; Path=/', 'https://www.youtube.com/');

        await expect(jar.getCookieString('https://www.youtube.com/')).resolves.toBe('SOCS=CAI; VISITOR_INFO1_LIVE=abc123; PREF=hl=en&tz=UTC');
    });

    it('replaces a cookie that is set again', async () => {
        const jar = new YouTubeCookieJar(getWebConfig());

        await jar.setCookie('SOCS=other', '');

        expect(jar.store).toEqual({ SOCS: 'other' });
    });

    it('ignores an empty or malformed header', async () => {
        const jar = new YouTubeCookieJar(getWebConfig());

        await jar.setCookie('', '');
        await jar.processSetCookieHeader(undefined);
        await jar.processSetCookieHeader('=novalue');

        expect(jar.store).toEqual({ SOCS: 'CAI' });
    });

    it('starts empty when the config has no Cookie header', async () => {
        const webConfig = getWebConfig();
        delete (webConfig.DEFAULT_HTTP_CLIENT_HEADERS as Record<string, string>).Cookie;

        await expect(new YouTubeCookieJar(webConfig).getCookieString()).resolves.toBe('');
    });
});
