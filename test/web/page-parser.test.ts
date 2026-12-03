import { describe, expect, it } from 'vitest';
import {
    extractInitialData,
    extractJsonObjectAt,
    extractYtcfg,
    normalizeContinuationToken,
    PageParserConfig,
    parseLivePage
} from '@/lib/web/lib/page-parser';
import {
    buildPageHtml,
    buildPlayerResponse,
    buildWatchInitialData,
    LIVE_PAGE_HTML,
    OFFLINE_CHANNEL_PAGE_HTML,
    TEST_CHANNEL_ID,
    TEST_CLIENT_VERSION,
    TEST_OFFLINE_CHANNEL_ID,
    TEST_VIDEO_ID
} from '../lib';

describe('extractJsonObjectAt', () => {
    it('reads an object and stops at its closing brace', () => {
        expect(extractJsonObjectAt('x = {"a":{"b":1}};var y = {"c":2};', 0)).toEqual({ a: { b: 1 } });
    });

    it('ignores braces and escaped quotes inside strings', () => {
        const value = { text: 'a } b { c', quoted: 'say "}" twice \\', nested: { ok: true } };
        expect(extractJsonObjectAt(`var x = ${JSON.stringify(value)};</script>`, 0)).toEqual(value);
    });

    it('returns null for an object that never closes', () => {
        expect(extractJsonObjectAt('var x = {"a":{"b":1}', 0)).toBeNull();
    });

    it('returns null when there is no object', () => {
        expect(extractJsonObjectAt('nothing here', 0)).toBeNull();
    });

    it('returns null for something that is not JSON', () => {
        expect(extractJsonObjectAt('function() {window.x = 1;}', 0)).toBeNull();
    });
});

describe('extractYtcfg', () => {
    it('merges every ytcfg.set call, later ones winning', () => {
        const html = '<script>ytcfg.set({"A":1,"B":1});</script><script>ytcfg.set({"B":2,"C":3});</script>';
        expect(extractYtcfg(html)).toEqual({ A: 1, B: 2, C: 3 });
    });

    it('skips a ytcfg.set call that is not given an object literal', () => {
        const html = '<script>function f(a){ytcfg.set(a)}</script><script>ytcfg.set({"A":1});</script>';
        expect(extractYtcfg(html)).toEqual({ A: 1 });
    });

    it('returns an empty object for a page without ytcfg', () => {
        expect(extractYtcfg('<html></html>')).toEqual({});
    });
});

describe('extractInitialData', () => {
    it('reads the window["ytInitialData"] form too', () => {
        expect(extractInitialData('<script>window["ytInitialData"] = {"a":1};</script>')).toEqual({ a: 1 });
    });

    it('follows a marker added through PageParserConfig', () => {
        const markers = PageParserConfig.initialDataMarkers;
        PageParserConfig.initialDataMarkers = [...markers, 'ytData = '];

        try {
            expect(extractInitialData('<script>ytData = {"a":1};</script>')).toEqual({ a: 1 });
        } finally {
            PageParserConfig.initialDataMarkers = markers;
        }
    });
});

describe('normalizeContinuationToken', () => {
    it('decodes a token taken from a page', () => {
        expect(normalizeContinuationToken('0ofMyAObAh%3D%3D')).toBe('0ofMyAObAh==');
    });

    it('leaves a plain token alone', () => {
        expect(normalizeContinuationToken('0ofMyAObAh-_')).toBe('0ofMyAObAh-_');
    });

    it('leaves a token alone when its escapes are broken', () => {
        expect(normalizeContinuationToken('abc%ZZ')).toBe('abc%ZZ');
    });
});

describe('parseLivePage', () => {
    it('reads a live stream from a real watch page', () => {
        const liveInfo = parseLivePage(LIVE_PAGE_HTML);

        expect(liveInfo).toMatchObject({
            isLive: true,
            isUpcoming: false,
            videoId: TEST_VIDEO_ID,
            channelId: TEST_CHANNEL_ID,
            channelName: 'Lofi Girl',
            concurrentViewers: 6789,
            startTimestamp: '2026-11-03T18:00:39+00:00'
        });
        expect(liveInfo.title).toContain('lofi radio');
        expect(liveInfo.innertube.clientVersion).toBe(TEST_CLIENT_VERSION);
        expect(liveInfo.innertube.visitorData).toBe('VISITOR_DATA_FIXTURE');
        expect(liveInfo.innertube.context?.client.clientName).toBe('WEB');
    });

    it('takes the chat token from the chat renderer, decoded, and not from the feed menu', () => {
        const liveInfo = parseLivePage(LIVE_PAGE_HTML);

        expect(liveInfo.chatContinuation).toMatch(/^0ofMyAO/);
        expect(liveInfo.chatContinuation).not.toContain('%');

        // The feed menu's tokens are short stubs that the API answers with HTTP 400
        expect(liveInfo.chatContinuation!.length).toBeGreaterThan(100);
    });

    it('reads a channel that is not on air from a real channel page', () => {
        const liveInfo = parseLivePage(OFFLINE_CHANNEL_PAGE_HTML);

        expect(liveInfo).toMatchObject({
            isLive: false,
            isUpcoming: false,
            videoId: null,
            title: null,
            channelId: TEST_OFFLINE_CHANNEL_ID,
            channelName: 'MrBeast',
            concurrentViewers: null,
            chatContinuation: null,
            playerResponse: null
        });
        expect(liveInfo.innertube.clientVersion).toBe(TEST_CLIENT_VERSION);
    });

    it('does not call a scheduled stream live', () => {
        const html = buildPageHtml({
            playerResponse: buildPlayerResponse({
                status: 'LIVE_STREAM_OFFLINE',
                videoDetails: { isLive: undefined, isUpcoming: true },
                liveBroadcastDetails: { isLiveNow: false, startTimestamp: '2027-01-01T00:00:00+00:00' }
            }),
            initialData: buildWatchInitialData()
        });

        expect(parseLivePage(html)).toMatchObject({ isLive: false, isUpcoming: true, videoId: TEST_VIDEO_ID, chatContinuation: 'page-token' });
    });

    it('does not call a finished stream live, nor offer its chat replay', () => {
        const html = buildPageHtml({
            playerResponse: buildPlayerResponse({
                videoDetails: { isLive: undefined },
                liveBroadcastDetails: { isLiveNow: false, endTimestamp: '2026-12-01T02:00:00+00:00' }
            }),
            initialData: buildWatchInitialData({ isReplay: true })
        });

        expect(parseLivePage(html)).toMatchObject({ isLive: false, chatContinuation: null });
    });

    it('does not call a regular video live', () => {
        const html = buildPageHtml({
            playerResponse: buildPlayerResponse({ videoDetails: { isLive: undefined, isLiveContent: false }, liveBroadcastDetails: null }),
            initialData: buildWatchInitialData({ continuation: null })
        });

        expect(parseLivePage(html)).toMatchObject({ isLive: false, isUpcoming: false, chatContinuation: null, startTimestamp: null });
    });

    it('reports a live stream whose chat is turned off as live without a chat token', () => {
        const html = buildPageHtml({
            playerResponse: buildPlayerResponse(),
            initialData: buildWatchInitialData({ continuation: null })
        });

        expect(parseLivePage(html)).toMatchObject({ isLive: true, chatContinuation: null });
    });

    it('resolves with empty fields for a page that holds none of the blobs', () => {
        expect(parseLivePage('<html><body>Sorry</body></html>')).toMatchObject({
            isLive: false,
            videoId: null,
            initialData: null,
            playerResponse: null,
            innertube: { apiKey: null, clientVersion: null, visitorData: null, context: null }
        });
    });
});
