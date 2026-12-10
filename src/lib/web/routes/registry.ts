import type { LiveInfo } from '@/types/client';
import type { LiveChatResponse } from '@/types/chat';
import type { HttpRoute } from '@/types/route';
import { fetchLiveChatRoute, FetchLiveChatRouteParams } from '@/lib/web/routes/base/fetch-live-chat';
import { fetchLivePageRoute, FetchLivePageRouteParams } from '@/lib/web/routes/base/fetch-live-page';
import { fetchWatchPageRoute, FetchWatchPageRouteParams } from '@/lib/web/routes/base/fetch-watch-page';
import type { FetchLiveInfoRouteParams } from '@/lib/web/routes/composite/fetch-live-info';
import type { FetchIsLiveRouteParams } from '@/lib/web/routes/composite/fetch-is-live';

export type RouteRegistry = {
    // Base (webClient)
    fetchLivePage: HttpRoute<FetchLivePageRouteParams, LiveInfo>;
    fetchWatchPage: HttpRoute<FetchWatchPageRouteParams, LiveInfo>;
    fetchLiveChat: HttpRoute<FetchLiveChatRouteParams, LiveChatResponse>;

    // Composite
    fetchLiveInfoComposite: HttpRoute<FetchLiveInfoRouteParams, LiveInfo>;
    fetchIsLiveComposite: HttpRoute<FetchIsLiveRouteParams, boolean>;
};

/**
 * Global route registry. Call sites should read handlers from here (e.g. RouteConfig.fetchLiveChat(...))
 * rather than importing the route functions directly, so downstream consumers can swap implementations:
 *
 *   import { RouteConfig } from 'youtube-live';
 *   RouteConfig.fetchLiveChat = async ({ webClient, continuation }) => { ... };
 *
 * The composite routes read the routes they are built from through this registry too, so replacing
 * `fetchLivePage` changes what `fetchLiveInfoComposite` and `fetchIsLiveComposite` do.
 *
 * The base routes are set here. Each composite route adds itself when its module loads: a composite
 * needs the registry to exist first, so the registry cannot import it.
 */
export const RouteConfig = {
    fetchLivePage: fetchLivePageRoute,
    fetchWatchPage: fetchWatchPageRoute,
    fetchLiveChat: fetchLiveChatRoute
} as RouteRegistry;
