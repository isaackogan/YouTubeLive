---
title: Monitoring many channels
description: Watch a list of channels, connect to each as it goes live, and release it when its stream ends.
sidebar:
  order: 3
---

One `YouTubeLiveConnection` reads one channel. To follow a list, keep one connection per channel and let each run its own loop: wait until live, connect, wait for the end, repeat.

```ts
import { ChatEvent, ControlEvent, getMessageText, UserNotFoundError, YouTubeLiveConnection } from 'youtube-live';

async function follow(channel: string, signal: AbortSignal): Promise<void> {
    const connection = new YouTubeLiveConnection(channel);

    connection.on(ChatEvent.CHAT, (message) => {
        console.log(`[${channel}] ${message.authorName?.simpleText}: ${getMessageText(message.message)}`);
    });

    signal.addEventListener('abort', () => void connection.disconnect(), { once: true });

    while (!signal.aborted) {
        try {
            await connection.waitUntilLive(120, signal);
            await connection.connect();

            // Resolves when this connection ends, for whatever reason
            await new Promise((resolve) => connection.once(ControlEvent.DISCONNECTED, resolve));
        } catch (error) {
            if (signal.aborted) return;

            if (error instanceof UserNotFoundError) {
                console.error(`[${channel}] no such channel, giving up`);
                return;
            }

            console.error(`[${channel}] ${error instanceof Error ? error.message : error}`);
            await new Promise((resolve) => setTimeout(resolve, 60_000));
        }
    }
}

const stop = new AbortController();
process.once('SIGINT', () => stop.abort());

await Promise.all(['@LofiGirl', '@NASA', '@SkyNews'].map((channel) => follow(channel, stop.signal)));
```

## What it costs

| Activity | Requests |
| --- | --- |
| A live check | One page. YouTube's pages are well over a megabyte before compression. |
| Connecting | One page, plus one or two chat requests. |
| Staying connected | One chat request every `pollIntervalMs`. These are small. |

Live checks dominate when most channels are offline. With 500 channels checked every two minutes, that is about four page requests a second from one address. No rate limit was reached while this version was tested, and no systematic measurement of YouTube's limits has been made. Start slower than you think you need, watch for `InvalidResponseError` with HTTP 429 or 403, and spread channels over [proxies](/configuration/proxies/).

## Stagger the checks

Channels started together check together. Give each a random delay before its first check so the load is even:

```ts
const channels = ['@LofiGirl', '@NASA', '@SkyNews'];

for (const [index, channel] of channels.entries()) {
    setTimeout(() => console.log(`start following ${channel}`), index * 500 + Math.random() * 500);
}
```

## Use channel IDs

Handles can be changed by their owners; channel IDs cannot. If a channel list is long-lived, resolve each handle once with `fetchLiveInfo()`, store `liveInfo.channelId`, and construct connections from the ID.

## One stream out of several

A channel's live page shows one stream. When a channel runs several at once, find the video IDs yourself and give each connection a video URL, or pass the ID to `connect(videoId)`.
