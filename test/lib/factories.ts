import { vi } from 'vitest';
import type { YouTubeHttpClient } from '@/lib/web/lib/http-client';
import type { YouTubeHtmlResponse } from '@/types/web';
import { YouTubeWebConfigDefaults } from '@/lib/web/defaults';

export function createMockWebClient(overrides: Record<string, any> = {}) {
    const webClient = {
        clientParams: {},
        clientHeaders: {
            'User-Agent': 'vitest-agent'
        },
        webConfig: structuredClone(YouTubeWebConfigDefaults),
        innertubeContext: { client: { clientName: 'WEB', clientVersion: '1.0' } },
        getHtmlFromYouTubeWebsite: vi.fn(),
        postJsonObjectToInnertubeApi: vi.fn()
    };

    return {
        ...webClient,
        ...overrides
    } as unknown as YouTubeHttpClient & typeof webClient;
}

export function createHtmlResponse(
    body: string,
    overrides: Partial<YouTubeHtmlResponse> = {}
): YouTubeHtmlResponse {
    return {
        statusCode: 200,
        url: 'https://www.youtube.com/',
        body,
        ...overrides
    };
}

/**
 * Let every promise that is already resolved run its continuations
 */
export async function flushPromises(): Promise<void> {
    for (let i = 0; i < 10; i++) {
        await Promise.resolve();
    }
}

export type MockWebClient = ReturnType<typeof createMockWebClient>;
