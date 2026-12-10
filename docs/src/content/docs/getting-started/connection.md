---
title: Connection lifecycle
description: What connect() does, how a chat connection ends, and how to reconnect.
---

YouTube's chat has no socket to hold open. A connection is a loop of requests: each one carries a token from the previous response and returns everything that happened since. `YouTubeLiveConnection` runs that loop and turns the responses into events.

## What connect() does

1. Fetches the channel's live page, or the watch page when the connection points at a video or `connect(videoId)` is given one.
2. Rejects with `UserOfflineError` if the stream is not on air, including when it is only scheduled.
3. Rejects with `ChatUnavailableError` if the stream is live but its page has no chat.
4. With `chatMode: 'live'` (the default), makes one chat request with the page's token to obtain the token of the full "Live chat" feed. With `chatMode: 'top'` this step is skipped.
5. Makes the first chat request on the chosen feed. Its response holds the chat's recent messages.
6. Emits `ControlEvent.CONNECTED`, then emits the recent messages unless `processInitialData` is `false`, then resolves with the connection state.

From then on the chat poller asks again every `pollIntervalMs` milliseconds.

```ts
import { ChatUnavailableError, UserNotFoundError, UserOfflineError, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

try {
    const state = await connection.connect();
    console.log(state.isConnected, state.videoId, state.liveInfo?.title);
} catch (error) {
    if (error instanceof UserOfflineError) console.log('Not live');
    else if (error instanceof ChatUnavailableError) console.log('Live, but the chat is off');
    else if (error instanceof UserNotFoundError) console.log('No such channel');
    else throw error;
}
```

Calling `connect()` while connected rejects with `AlreadyConnectedError`, and while a connect is in flight with `AlreadyConnectingError`. A failed `connect()` leaves the connection disconnected and can be retried.

## State

| Member | Value |
| --- | --- |
| `isConnected` | `true` between a successful `connect()` and the disconnect. |
| `isConnecting` | `true` while `connect()` is in flight. |
| `videoId` | The video being read, once known. |
| `liveInfo` | What the stream's page said. Cleared on disconnect. |
| `state` | The four above in one object; `connect()` resolves with it. |
| `chatPoller` | The running `LiveChatPoller`, or `null`. |
| `channel` | What the constructor argument was read as: `{ kind, value }`. |
| `options` | The mutable options. A change applies to the next `connect()`. |
| `webClient` | The HTTP client; see [HTTP transport](/advanced/http/). |

## How a connection ends

`ControlEvent.DISCONNECTED` fires once, with a `reason`:

| `reason` | Cause |
| --- | --- |
| `disconnected` | You called `disconnect()`. |
| `streamEnded` | A chat response came back without a token for the next request. `ChatEvent.STREAM_END` fires first. |
| `failed` | `maxPollFailures` chat requests failed in a row. `error` holds the last failure. |

A single failed request does not end the connection. It emits `ControlEvent.ERROR` and the same token is sent again on the next tick, so no messages are lost.

`disconnect()` is safe to call at any time, including when not connected and while `connect()` is in flight; in the latter case `connect()` rejects.

## Reconnecting

Nothing reconnects on its own. After a `failed` disconnect, wait for the channel to be live and connect again:

```ts
import { ControlEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ControlEvent.DISCONNECTED, async ({ reason, error }) => {
    if (reason === 'disconnected') return;

    console.log(`Connection ended (${reason})`, error?.message ?? '');

    await connection.waitUntilLive(30);
    await connection.connect();
});

await connection.connect();
```

A new connection starts from the chat's recent history again, so the first batch can repeat messages you already handled. Deduplicate on the message `id`, or set `processInitialData` to `false` and accept a gap. See [reading chat](/guides/chat-messages/#deduplicate-after-a-reconnect).

After `streamEnded`, the same loop waits for the channel's next stream.

## Timing

Messages arrive up to one poll interval after they were sent. YouTube returns a suggested wait with each response, and the shorter of that and `pollIntervalMs` is used, with a floor of 250 milliseconds. Each response covers everything since the previous token, so a longer interval delays messages rather than skipping them. How far back YouTube will go for a very long gap has not been measured.
