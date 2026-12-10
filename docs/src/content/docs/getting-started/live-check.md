---
title: Live checks
description: Check whether a YouTube channel or video is live, and tell offline, scheduled, and missing channels apart.
---

A live check is one request for the channel's live page. It does not open the chat and leaves nothing running.

## fetchIsLive

```ts
import { UserNotFoundError, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

try {
    const isLive = await connection.fetchIsLive();
    console.log(isLive ? 'On air' : 'Not live');
} catch (error) {
    if (error instanceof UserNotFoundError) {
        console.log('No such channel');
    } else {
        throw error;
    }
}
```

`fetchIsLive()` resolves to a boolean:

| The channel | Result |
| --- | --- |
| Is broadcasting right now | `true` |
| Is not broadcasting | `false` |
| Has a stream scheduled that has not started | `false` |
| Does not exist | Rejects with `UserNotFoundError` |

A missing channel rejects instead of resolving `false`, so "offline" and "no such channel" are never confused. A blocked or unreadable response rejects with `InvalidResponseError`; see [troubleshooting](/troubleshooting/).

## fetchLiveInfo

`fetchLiveInfo()` makes the same request and resolves everything the page says, as a `LiveInfo`:

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const liveInfo = await connection.fetchLiveInfo();

if (liveInfo.isLive) {
    console.log(`"${liveInfo.title}" by ${liveInfo.channelName}`);
    console.log(`Video ${liveInfo.videoId}, ${liveInfo.concurrentViewers} watching, live since ${liveInfo.startTimestamp}`);
} else if (liveInfo.isUpcoming) {
    console.log(`Next stream: "${liveInfo.title}", scheduled for ${liveInfo.startTimestamp}`);
} else {
    console.log(`${liveInfo.channelName} is offline`);
}
```

| Field | Meaning |
| --- | --- |
| `isLive` | `true` only while the stream is on air. |
| `isUpcoming` | `true` when the page shows a scheduled stream that has not started. |
| `videoId` | The stream's video ID. `null` when the channel is offline with nothing scheduled. |
| `title` | The stream's title, or `null`. |
| `channelId` | The channel's `UC…` ID. Present for offline channels too. |
| `channelName` | The channel's display name. Present for offline channels too. |
| `concurrentViewers` | People watching right now. `null` unless the stream is live and the page states a count. |
| `startTimestamp` | When the stream went on air, or is scheduled to, as an ISO 8601 string. |
| `chatContinuation` | The token that opens the live chat, or `null` when the page has no live chat. |
| `innertube` | The API key, client version, visitor token, and request context the page uses. |
| `playerResponse` | The page's raw `ytInitialPlayerResponse`. `null` on a channel page. |
| `initialData` | The page's raw `ytInitialData`. |

The result is also kept on `connection.liveInfo` until the next fetch or a disconnect. The two raw objects are large and are there for fields this library does not read, such as the description or thumbnails.

## One specific video

A channel can run more than one stream at a time; its live page shows one of them. To check a specific stream, give its ID to either method, or construct the connection from a video URL:

```ts
import { VideoUnavailableError, YouTubeLiveConnection } from 'youtube-live';

const byChannel = new YouTubeLiveConnection('@LofiGirl');
console.log(await byChannel.fetchIsLive('4t4AQ15yj1M'));

const byVideo = new YouTubeLiveConnection('https://www.youtube.com/watch?v=4t4AQ15yj1M');

try {
    console.log(await byVideo.fetchIsLive());
} catch (error) {
    if (error instanceof VideoUnavailableError) console.log('No such video, or it is private');
    else throw error;
}
```

A regular upload and a finished stream resolve `false`. A video that does not exist, is private, or cannot be played rejects with `VideoUnavailableError`.

## Wait for a channel to go live

`waitUntilLive(seconds, abortSignal)` checks every `seconds` seconds and resolves once the channel is live. The interval defaults to 60 and cannot go below 10.

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const giveUp = AbortSignal.timeout(6 * 60 * 60 * 1000);

await connection.waitUntilLive(60, giveUp);
await connection.connect();
```

When the signal aborts, the promise rejects with the signal's reason and checking stops. A check that fails, for a missing channel for example, also rejects.

## Checking many channels

Each check downloads a full YouTube page, well over a megabyte before compression. Space checks out, reuse one connection object per channel, and send them through [proxies](/configuration/proxies/) when checking at volume. See [monitoring many channels](/guides/many-channels/).
