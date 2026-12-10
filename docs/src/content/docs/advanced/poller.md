---
title: The chat poller
description: Use LiveChatPoller directly to read a chat from a token, without a connection.
sidebar:
  order: 4
---

`LiveChatPoller` is the loop inside a connection: it asks for the next chat batch over and over, each request carrying the token from the previous response. A connection creates one on `connect()` and exposes it as `connection.chatPoller`.

Use it directly when you already have a token and want the responses without the event sorting.

```ts
import { getWebConfig, LiveChatPoller, RouteConfig, validateAndNormalizeChannel, YouTubeHttpClient } from 'youtube-live';

const webClient = new YouTubeHttpClient(getWebConfig());
const liveInfo = await RouteConfig.fetchLivePage({ webClient, channel: validateAndNormalizeChannel('@LofiGirl') });

if (!liveInfo.chatContinuation) throw new Error('No live chat');
if (liveInfo.innertube.context) webClient.innertubeContext = liveInfo.innertube.context;

const poller = new LiveChatPoller({
    webClient,
    continuation: liveInfo.chatContinuation,
    pollIntervalMs: 3000,
    maxPollFailures: 3
});

poller.on('chatResponse', (response) => console.log(`${response.actions.length} actions`));
poller.on('pollError', (error) => console.error(error.message));
poller.on('close', ({ reason }) => console.log(`closed: ${reason}`));

const first = await poller.start();
console.log(`${first.actions.length} recent actions`);

setTimeout(() => poller.stop(), 30_000);
```

## Configuration

| Field | Meaning |
| --- | --- |
| `webClient` | The HTTP client to send requests with. |
| `continuation` | The token to start from. |
| `pollIntervalMs` | Milliseconds between requests. The wait YouTube suggests is used when it is shorter. |
| `maxPollFailures` | Failures in a row before the poller closes. |
| `context` | Optional. An InnerTube context to use instead of the web client's. |

`LiveChatPollerDefaults.MIN_POLL_INTERVAL_MS` is the floor on the wait between requests, 250 milliseconds.

## Lifecycle

| Member | Behavior |
| --- | --- |
| `start()` | Makes the first request and resolves its response, then keeps polling. Rejects if that request fails or returns no token. A poller can be started once. |
| `stop()` | Stops polling. Safe to call more than once. A response that arrives after `stop()` is dropped. |
| `running` | `true` between `start()` and the close. |

| Event | Payload | When |
| --- | --- | --- |
| `chatResponse` | `LiveChatResponse` | Every batch after the first. The first is the return value of `start()`. |
| `pollError` | `Error` | A request failed. The same token is sent again next tick. |
| `close` | `{ reason, error? }` | Once, when the poller stops: `disconnected` after `stop()`, `streamEnded` when a response has no token, `failed` after too many failures. |

The first batch is returned rather than emitted so that a caller can decide what to do with the recent history before live batches start arriving.

## Reading "Live chat"

The token on the page opens "Top chat". To read every message, take the `live` token from the first response's `feeds` and start a poller with that instead. This is what a connection does for `chatMode: 'live'`:

```ts
import { getWebConfig, LiveChatPoller, RouteConfig, YouTubeHttpClient } from 'youtube-live';

async function startOnLiveFeed(webClient: YouTubeHttpClient, pageToken: string): Promise<LiveChatPoller> {
    const opened = await RouteConfig.fetchLiveChat({ webClient, continuation: pageToken });

    const poller = new LiveChatPoller({
        webClient,
        continuation: opened.feeds?.live ?? pageToken,
        pollIntervalMs: 3000,
        maxPollFailures: 3
    });

    await poller.start();
    return poller;
}

console.log(typeof startOnLiveFeed, typeof getWebConfig);
```
