---
title: Control events
description: Connection, error, raw-response, and end-of-stream events.
sidebar:
  order: 1
---

Control events describe the connection rather than the chat. `ChatEvent.STREAM_END` is documented here too, because it is about the connection's end.

## Connected

`ControlEvent.CONNECTED` (`connected`) fires once per successful `connect()`, with the connection state.

```ts
import { ControlEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ControlEvent.CONNECTED, (state) => {
    console.log(state.videoId, state.liveInfo?.title, state.liveInfo?.concurrentViewers);
});
```

It fires before the chat's recent messages are emitted, so a listener sees `connected` first and the history after.

## Disconnected

`ControlEvent.DISCONNECTED` (`disconnected`) fires once when a connection that was established ends.

| Field | Value |
| --- | --- |
| `reason` | `disconnected`, `streamEnded`, or `failed`. |
| `error` | The last request failure, when `reason` is `failed`. |

A `connect()` that fails never established a connection, so it rejects without this event. See [connection lifecycle](/getting-started/connection/#how-a-connection-ends).

## Error

`ControlEvent.ERROR` (`error`) reports a failure without ending anything by itself.

| Field | Value |
| --- | --- |
| `info` | What failed, in words. |
| `exception` | The error. |

| `info` | When |
| --- | --- |
| `Error while connecting` | `connect()` failed. The promise also rejects. |
| `Failed to fetch live chat` | One chat request failed. The same token is retried on the next tick. |
| `Failed to process chat action` | Sorting one chat action into an event threw. |
| `Failed to fetch live info.` | `fetchLiveInfo()` failed. The promise also rejects. |
| `Failed to retrieve live status.` | `fetchIsLive()` failed. The promise also rejects. |

The event is only emitted when it has a listener. Node treats an `error` event without a listener as an uncaught exception, and the library avoids that.

## Raw data

`ControlEvent.RAW_DATA` (`rawData`) fires for every chat response, before its contents are emitted as events. The payload is a `LiveChatResponse`:

| Field | Value |
| --- | --- |
| `actions` | The chat actions in this batch. Often empty. |
| `reactions` | Emoji reaction updates in this batch. |
| `continuation` | `{ kind, token, timeoutMs }` for the next request, or `null` when the chat is over. |
| `feeds` | `{ top, live }` tokens that reopen the chat on each feed. Only present on a response that opened the chat. |
| `raw` | The untouched response body. |

Use it to record a stream for later replay, or to read parts of the response the library ignores.

## Chat action

`ControlEvent.CHAT_ACTION` (`chatAction`) fires for every entry of a response's `actions`, before the action is sorted into a `ChatEvent`. It also fires for actions that have no `ChatEvent`.

Each action is an object with one meaningful key naming its kind:

```ts
import { ControlEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const counts = new Map<string, number>();

connection.on(ControlEvent.CHAT_ACTION, (action) => {
    const kind = Object.keys(action).find((key) => key !== 'clickTrackingParams') ?? 'unknown';
    const item = action.addChatItemAction?.item;
    const name = item ? `${kind}/${Object.keys(item)[0]}` : kind;

    counts.set(name, (counts.get(name) ?? 0) + 1);
});
```

This is the place to handle a kind of action the library does not name yet. If you find one worth an event, open an issue with a sample.

## Stream end

`ChatEvent.STREAM_END` (`streamEnd`) fires when a chat response has no continuation token, which is how YouTube closes a chat. It has no payload. `ControlEvent.DISCONNECTED` follows with reason `streamEnded`.

This event is inferred, and has not been observed on a real stream by this project. If a stream ends and the chat instead starts failing, the connection disconnects with reason `failed` after `maxPollFailures` attempts. Handle both when deciding that a stream is over:

```ts
import { ControlEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ControlEvent.DISCONNECTED, async ({ reason }) => {
    if (reason === 'disconnected') return;

    const stillLive = await connection.fetchIsLive().catch(() => false);
    console.log(stillLive ? 'The chat dropped but the stream is on air' : 'The stream is over');
});
```
