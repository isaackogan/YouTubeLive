import type { YouTubeHttpClient } from '@/lib/web/lib/http-client';

/**
 * Arguments every route takes: the HTTP client to call YouTube with, plus the route's own.
 */
export type YouTubeHttpRouteArgs<T = {}> = {
    webClient: YouTubeHttpClient
} & T

export type HttpRoute<P, R> = (args: P) => Promise<R>
export type WrappedHttpRoute<P, R> = (args: P & { routeId: string }) => Promise<R>
