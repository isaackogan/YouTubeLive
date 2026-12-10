---
title: Routes
description: The requests the library makes, how to call them directly, and how to replace one.
sidebar:
  order: 2
---

Each request the library makes is a route: an async function that takes one arguments object, including the HTTP client to use, and resolves parsed data. The routes in use are held in `RouteConfig`.

## The registry

| `RouteConfig` member | Default | Does |
| --- | --- | --- |
| `fetchLivePage` | `fetchLivePageRoute` | Fetches `/@handle/live` and resolves a `LiveInfo`. Rejects with `UserNotFoundError` on HTTP 404. |
| `fetchWatchPage` | `fetchWatchPageRoute` | Fetches `/watch?v=…` and resolves a `LiveInfo`. Rejects with `VideoUnavailableError` when the video cannot be played. |
| `fetchLiveChat` | `fetchLiveChatRoute` | Posts a continuation token and resolves a `LiveChatResponse`. |
| `fetchLiveInfoComposite` | `fetchLiveInfoComposite` | Picks the watch page for a video target or an explicit video ID, and the live page otherwise. |
| `fetchIsLiveComposite` | `fetchIsLiveComposite` | Resolves `isLive` from `fetchLiveInfoComposite`. |

`YouTubeLiveConnection` and `LiveChatPoller` call routes through `RouteConfig`, so replacing a member changes what they do.

## Call a route directly

Routes need a `YouTubeHttpClient`. Take the one from a connection, or build your own:

```ts
import { getWebConfig, RouteConfig, validateAndNormalizeChannel, YouTubeHttpClient } from 'youtube-live';

const webClient = new YouTubeHttpClient(getWebConfig());

const liveInfo = await RouteConfig.fetchLivePage({
    webClient,
    channel: validateAndNormalizeChannel('@LofiGirl')
});

if (liveInfo.isLive && liveInfo.chatContinuation) {

    // The page ships the request context its own chat requests use
    if (liveInfo.innertube.context) webClient.innertubeContext = liveInfo.innertube.context;

    const chat = await RouteConfig.fetchLiveChat({ webClient, continuation: liveInfo.chatContinuation });
    console.log(chat.actions.length, chat.continuation?.token, chat.feeds);
}
```

This is all a connection does, without the loop.

## Replace a route

Assign a function with the same signature. Wrapping the original is the usual shape:

```ts
import { RouteConfig } from 'youtube-live';

const fetchLiveChat = RouteConfig.fetchLiveChat;

RouteConfig.fetchLiveChat = async (args) => {
    const started = Date.now();
    const response = await fetchLiveChat(args);

    console.log(`chat: ${response.actions.length} actions in ${Date.now() - started} ms`);
    return response;
};
```

The registry is global: a replacement applies to every connection in the process.

Things a replacement is good for:

- caching live pages when several consumers check the same channel;
- sending requests through another HTTP client or a signing service;
- recording responses, or replaying recorded ones in tests;
- patching the parser when YouTube changes a page before a release catches up.

The two composites read the routes they are built from through the registry as well. Replacing `fetchLivePage` changes what `fetchLiveInfoComposite` and `fetchIsLiveComposite` do, and so what `connect()` and `fetchIsLive()` do. To cover both the live page and the watch page with one replacement, replace `fetchLiveInfoComposite`:

```ts
import { RouteConfig } from 'youtube-live';
import type { LiveInfo } from 'youtube-live';

const cache = new Map<string, { at: number, liveInfo: LiveInfo }>();
const fetchLiveInfo = RouteConfig.fetchLiveInfoComposite;

RouteConfig.fetchLiveInfoComposite = async (args) => {
    const key = `${args.channel.kind}:${args.channel.value}:${args.videoId ?? ''}`;
    const cached = cache.get(key);

    if (cached && Date.now() - cached.at < 30_000) return cached.liveInfo;

    const liveInfo = await fetchLiveInfo(args);
    cache.set(key, { at: Date.now(), liveInfo });
    return liveInfo;
};
```

## Route configuration

Three routes read mutable settings, for adjusting to a change in YouTube without replacing the route:

| Object | Field | Default | Use |
| --- | --- | --- | --- |
| `LiveChatRouteConfig` | `path` | `live_chat/get_live_chat` | The endpoint under `youtubei/v1/`. |
| `WatchPageRouteConfig` | `readableStatuses` | `['OK', 'LIVE_STREAM_OFFLINE']` | Playability statuses that are not an error. `LIVE_STREAM_OFFLINE` is what a scheduled stream reports. |
| `PageParserConfig` | `initialDataMarkers`, `initialPlayerResponseMarkers`, `ytcfgMarker` | The script text before each object | Where the parser looks for each JSON object. |

## Route helpers and identifiers

`createRoute(routeId, handler)` adds the route ID to the handler's arguments. It does not add retries, caching, response validation, or error translation on its own. `HttpRoute` and `WrappedHttpRoute` describe the unwrapped and wrapped signatures.

`BaseFetchRoute` and `CompositeFetchRoute` enumerate the route IDs. An ID appears in square brackets at the start of a route error's message, and on the error as `config.routeId`.

`assertYouTubePage(routeId, webClient, response)` is the check both page routes run first: it rejects the cookie-consent page, HTTP 403 and 429, and server errors with an `InvalidResponseError`.
