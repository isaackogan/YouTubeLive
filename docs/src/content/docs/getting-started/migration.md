---
title: Migration
description: Move code written for YouTubeLive 0.0.x to the 1.0 API.
---

Version 1.0 is a rewrite. Versions 0.0.1 and 0.0.2 were only ever installed from the Git repository; 1.0 is the first release on npm, under the same name, `youtube-live`.

## What changed

| 0.0.x | 1.0 |
| --- | --- |
| `new YouTubeLiveClient(username, httpProxy, axiosConfig)` | `new YouTubeLiveConnection(channel, options)` |
| `client.start()` | `connection.connect()` |
| `client.disconnect()` | `connection.disconnect()` |
| `client.getIsConnected()` | `connection.isConnected` |
| `httpProxy` argument | An agent in `options.webClientOptions.agent`; see [proxies](/configuration/proxies/) |
| `axiosConfig` argument | `options.webClientOptions`, which takes Got options |
| `LiveEvent.COMMENT` | `ChatEvent.CHAT` |
| `LiveEvent.EMOJI` | `ChatEvent.REACTION` |
| `LiveEvent.FETCH_COMMENTS` | `ControlEvent.RAW_DATA` |
| `LiveEvent.CONNECT_ERROR` | `connect()` rejects, and `ControlEvent.ERROR` fires |
| `LiveEvent.CONNECTED`, `DISCONNECTED`, `ERROR` | `ControlEvent.CONNECTED`, `DISCONNECTED`, `ERROR` |
| CommonJS | ES module, Node.js 20 or newer |

## Behavior to recheck

- **Recent messages are emitted by default.** `start()` skipped the first response unless told otherwise. `connect()` emits it. Set `processInitialData: false` for the old behavior.
- **Every message is read by default.** The old client read YouTube's filtered "Top chat" feed. The default is now the full feed; set `chatMode: 'top'` for the old one.
- **Event payloads moved.** `ChatEvent.REACTION` passes the whole reaction entity, with the buckets under `reactionBuckets`; `LiveEvent.EMOJI` passed the bucket array. `ControlEvent.RAW_DATA` passes a `LiveChatResponse`; the body the old event passed is its `raw` field.
- **Disconnect carries a reason.** `ControlEvent.DISCONNECTED` passes `{ reason, error }` instead of a bare error.
- **The stream's end is detected.** The old client reported a missing continuation as a fetch error. It now emits `ChatEvent.STREAM_END` and disconnects with reason `streamEnded`.
- **Errors moved.** `UserNotFoundError` and `UserOfflineError` keep their names. `LiveChatFetchError` and `DeviceContextMissingError` are gone; route failures are `InvalidResponseError`.

## Before and after

The 0.0.x client:

```js
const client = new YouTubeLiveClient('LofiGirl');

client.on(LiveEvent.COMMENT, (comment) => {
    console.log(comment.authorName.simpleText, comment.message.runs);
});

await client.start(false);
```

The same in 1.0:

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('LofiGirl');

connection.on(ChatEvent.CHAT, (message) => {
    console.log(message.authorName?.simpleText, getMessageText(message.message));
});

await connection.connect();
```

## New in 1.0

- `fetchIsLive()`, `fetchLiveInfo()`, and `waitUntilLive()`; see [live checks](/getting-started/live-check/).
- Channel IDs, channel URLs, and video URLs as the constructor argument.
- Events for Super Chats, Super Stickers, memberships, gifts, polls, banners, deletions, and the stream's end; see the [event catalog](/events/).
- Typed listeners and payloads.
- Replaceable routes; see [routes](/advanced/routes/).
