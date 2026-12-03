import fs from 'node:fs';
import path from 'node:path';
import type { ChatAction, LiveChatRawResponse, LiveChatResponse } from '@/types/chat';
import type { LiveInfo } from '@/types/client';
import { readChatContinuation, readChatFeeds, readReactionUpdates } from '@/lib/web/routes/base/fetch-live-chat';

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures');

function readFixture(name: string): string {
    return fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8');
}

// What the fixtures were cut from: a live channel's /live page, an offline channel's /live page,
// and two consecutive live chat responses. See test/fixtures/README.md.
export const TEST_HANDLE = 'LofiGirl';
export const TEST_VIDEO_ID = '4t4AQ15yj1M';
export const TEST_CHANNEL_ID = 'UCSJ4gkVC6NrvII8umztf0Ow';
export const TEST_OFFLINE_CHANNEL_ID = 'UCX6OQ3DkcsbYNE6H8uQQuVA';
export const TEST_CLIENT_VERSION = '2.20261206.00.00';

export const LIVE_PAGE_HTML = readFixture('live-page.html');
export const OFFLINE_CHANNEL_PAGE_HTML = readFixture('offline-channel-page.html');

export function getChatInitialRawFixture(): LiveChatRawResponse {
    return JSON.parse(readFixture('chat-initial.json'));
}

export function getChatNextRawFixture(): LiveChatRawResponse {
    return JSON.parse(readFixture('chat-next.json'));
}

/**
 * A page shaped like YouTube's, holding the given blobs
 */
export function buildPageHtml(
    {
        ytcfg = { INNERTUBE_API_KEY: 'api-key', INNERTUBE_CLIENT_VERSION: TEST_CLIENT_VERSION, INNERTUBE_CONTEXT: { client: { clientName: 'WEB', clientVersion: TEST_CLIENT_VERSION, visitorData: 'visitor-data' } } },
        initialData = {},
        playerResponse = null
    }: {
        ytcfg?: Record<string, any> | null,
        initialData?: Record<string, any> | null,
        playerResponse?: Record<string, any> | null
    } = {}
): string {
    return [
        '<!DOCTYPE html><html><head>',
        ytcfg ? `<script>ytcfg.set(${JSON.stringify(ytcfg)});</script>` : '',
        '</head><body>',
        playerResponse ? `<script>var ytInitialPlayerResponse = ${JSON.stringify(playerResponse)};var meta = document.createElement('meta');</script>` : '',
        initialData ? `<script>var ytInitialData = ${JSON.stringify(initialData)};</script>` : '',
        '</body></html>'
    ].join('');
}

/**
 * The player response of a watch page, in the few fields the parser reads
 */
export function buildPlayerResponse(
    overrides: {
        status?: string,
        reason?: string,
        videoDetails?: Record<string, any> | null,
        liveBroadcastDetails?: Record<string, any> | null
    } = {}
): Record<string, any> {
    const videoDetails = overrides.videoDetails === null ? undefined : {
        videoId: TEST_VIDEO_ID,
        title: 'A stream',
        channelId: TEST_CHANNEL_ID,
        author: 'A channel',
        isLive: true,
        isLiveContent: true,
        ...overrides.videoDetails
    };

    return {
        playabilityStatus: { status: overrides.status ?? 'OK', reason: overrides.reason },
        videoDetails,
        microformat: {
            playerMicroformatRenderer: {
                liveBroadcastDetails: overrides.liveBroadcastDetails === null ? undefined : {
                    isLiveNow: true,
                    startTimestamp: '2026-12-01T00:00:00+00:00',
                    ...overrides.liveBroadcastDetails
                }
            }
        }
    };
}

/**
 * The `ytInitialData` of a watch page with a live chat
 */
export function buildWatchInitialData(
    { continuation = 'page-token', isReplay = false }: { continuation?: string | null, isReplay?: boolean } = {}
): Record<string, any> {
    return {
        contents: {
            twoColumnWatchNextResults: {
                conversationBar: continuation === null ? undefined : {
                    liveChatRenderer: {
                        continuations: [{ reloadContinuationData: { continuation } }],
                        isReplay: isReplay || undefined
                    }
                }
            }
        }
    };
}

export function buildLiveInfo(overrides: Partial<LiveInfo> = {}): LiveInfo {
    return {
        isLive: true,
        isUpcoming: false,
        videoId: TEST_VIDEO_ID,
        title: 'A stream',
        channelId: TEST_CHANNEL_ID,
        channelName: 'A channel',
        concurrentViewers: 100,
        startTimestamp: '2026-12-01T00:00:00+00:00',
        chatContinuation: 'page-token',
        innertube: {
            apiKey: 'api-key',
            clientVersion: TEST_CLIENT_VERSION,
            visitorData: 'visitor-data',
            context: { client: { clientName: 'WEB', clientVersion: TEST_CLIENT_VERSION, visitorData: 'visitor-data' } }
        },
        playerResponse: {},
        initialData: {},
        ...overrides
    };
}

export function buildTextAction(id: string, text: string = `message ${id}`): ChatAction {
    return {
        addChatItemAction: {
            item: {
                liveChatTextMessageRenderer: {
                    id,
                    timestampUsec: '1796865103151587',
                    authorName: { simpleText: '@viewer' },
                    authorExternalChannelId: 'UC0000000000000000000001',
                    message: { runs: [{ text }] }
                }
            }
        }
    };
}

/**
 * A raw live chat response. `continuation: null` builds the response YouTube gives once a chat is over.
 */
export function buildChatRaw(
    {
        continuation = 'next-token',
        timeoutMs = 10000,
        actions = [],
        feeds,
        reactionTotals
    }: {
        continuation?: string | null,
        timeoutMs?: number,
        actions?: ChatAction[],
        feeds?: { top: string, live: string },
        reactionTotals?: number[]
    } = {}
): LiveChatRawResponse {
    const raw: LiveChatRawResponse = { responseContext: {} };

    if (continuation !== null) {
        raw.continuationContents = {
            liveChatContinuation: {
                continuations: [{ invalidationContinuationData: { timeoutMs, continuation } }],
                actions: actions.length ? actions : undefined,
                header: feeds ? {
                    liveChatHeaderRenderer: {
                        viewSelector: {
                            sortFilterSubMenuRenderer: {
                                subMenuItems: [
                                    { title: 'Top chat', selected: true, continuation: { reloadContinuationData: { continuation: feeds.top } } },
                                    { title: 'Live chat', selected: false, continuation: { reloadContinuationData: { continuation: feeds.live } } }
                                ]
                            }
                        }
                    }
                } : undefined
            }
        };
    }

    if (reactionTotals) {
        raw.frameworkUpdates = {
            entityBatchUpdate: {
                mutations: [
                    { entityKey: 'other', payload: { flowStateEntity: { key: 'other' } } },
                    {
                        entityKey: 'fountain',
                        payload: {
                            emojiFountainDataEntity: {
                                key: 'fountain',
                                reactionBuckets: reactionTotals.map((totalReactions) => ({ totalReactions, duration: { seconds: '1' }, intensityScore: 1 }))
                            }
                        }
                    }
                ]
            }
        };
    }

    return raw;
}

/**
 * A live chat response as `fetchLiveChatRoute` resolves it
 */
export function toChatResponse(raw: LiveChatRawResponse): LiveChatResponse {
    return {
        continuation: readChatContinuation(raw),
        feeds: readChatFeeds(raw),
        actions: raw.continuationContents?.liveChatContinuation?.actions ?? [],
        reactions: readReactionUpdates(raw),
        raw
    };
}

export function buildChatResponse(options: Parameters<typeof buildChatRaw>[0] = {}): LiveChatResponse {
    return toChatResponse(buildChatRaw(options));
}
