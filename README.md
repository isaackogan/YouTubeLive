# YouTubeLive: YouTube LIVE Chat API for Node.JS (Unofficial)

YouTube LIVE chat client for Node.JS (Unofficial, Unaffiliated with YouTube or Google LLC)

Connect to any [YouTube LIVE](https://www.youtube.com/live) stream and receive real-time chat messages,
Super Chats, Super Stickers, memberships, gifts, polls and emoji reactions using just a channel's handle (`@handle`).
Check whether a channel is live with one call. No API key, login, OAuth app or quota is required.

YouTubeLive reads the internal API that YouTube's own web player uses, which makes it the foundation for
YouTube chat bots, Super Chat trackers, OBS overlays, donation alerts, moderation tools and livestream analytics.
It works for your own live chat and for any other creator's.

Full guides, event reference and API documentation: <https://ytlc.docs.isaackogan.com/>

Tracked events include [Chat Messages](https://ytlc.docs.isaackogan.com/events/chat/#chat), [Super Chats](https://ytlc.docs.isaackogan.com/events/monetization/#super-chat),
[Super Stickers](https://ytlc.docs.isaackogan.com/events/monetization/#super-sticker), [Memberships](https://ytlc.docs.isaackogan.com/events/monetization/#membership), [Gift Memberships](https://ytlc.docs.isaackogan.com/events/monetization/#membership-gift),
[Gifts](https://ytlc.docs.isaackogan.com/events/monetization/#gift), [Polls](https://ytlc.docs.isaackogan.com/events/display/#poll-update), [Reactions](https://ytlc.docs.isaackogan.com/events/chat/#reaction) and [Deleted Messages](https://ytlc.docs.isaackogan.com/events/moderation/#message-deleted).

[![Discord](https://img.shields.io/discord/977648006063091742?logo=discord&label=TikTokLive%20Discord&labelColor=%23171717&color=%231877af)](https://discord.gg/e2XwPNTBBr)
![Downloads](https://img.shields.io/npm/dw/youtube-live?style=flat&color=0274b5&alt=1)
![Stars](https://img.shields.io/github/stars/isaackogan/YouTubeLive?style=flat&color=0274b5&alt=1)
![Issues](https://img.shields.io/github/issues/isaackogan/YouTubeLive?style=flat&color=0274b5&alt=1)
![Forks](https://img.shields.io/github/forks/isaackogan/YouTubeLive?style=flat&color=0274b5&alt=1)

> [!NOTE]
> This is <strong>not</strong> a production-ready API. It is a reverse engineering project, and YouTube can change its site at any time. Read [How it works](https://ytlc.docs.isaackogan.com/advanced/protocol/) to see what it depends on.

> [!TIP]
> Looking for TikTok? See [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector), which this library is shaped after.

### Table of Contents

- [Getting Started](#getting-started)
- [Params and Options](#params-and-options)
- [Methods](#methods)
- [Properties](#properties)
- [Accessing YouTube Routes](#accessing-youtube-routes)
- [Events](#events)
- [Examples](#examples)
- [Frequently Asked Questions](#frequently-asked-questions)
- [Contributors](#contributors)
- [License](#license)

## Getting Started

1. Install the package via NPM

```bash
npm i youtube-live
```

2. Create your first YouTube LIVE chat connection

```ts
// Handle of a channel that is currently live
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const channel = '@LofiGirl';

// Create a new wrapper object and pass the channel
const connection = new YouTubeLiveConnection(channel);

// Connect to the chat (await can be used as well)
connection.connect().then(state => {
    console.info(`Connected to video ${state.videoId}`);
}).catch(err => {
    console.error('Failed to connect', err);
});

// Define the events that you want to handle
// In this case we listen to chat messages
connection.on(ChatEvent.CHAT, data => {
    console.log(`${data.authorName?.simpleText} (channelId:${data.authorExternalChannelId}) writes: ${getMessageText(data.message)}`);
});

// And here we receive Super Chats sent to the streamer
connection.on(ChatEvent.SUPER_CHAT, data => {
    console.log(`${data.authorName?.simpleText} sends ${data.purchaseAmountText?.simpleText}`);
});

// ...and more events described in the documentation below
```

3. Or just check whether a channel is live

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

console.log(await connection.fetchIsLive() ? 'On air' : 'Not live');
```

The package is an ES module and needs Node.js 20 or newer.

## Params and Options

To create a new `YouTubeLiveConnection` object the following parameters can be specified.

`YouTubeLiveConnection(channel, [options])`

| Param Name | Required | Description |
|------------|----------|-------------|
| `channel`  | Yes | The channel to read. Accepts a handle with or without the `@` (`@LofiGirl`), a channel ID (`UCSJ4gkVC6NrvII8umztf0Ow`), or a channel URL (`https://www.youtube.com/@LofiGirl/live`, `/channel/UC…`, `/c/name`, `/user/name`).<br>A video URL (`https://www.youtube.com/watch?v=…`, `/live/…`, `https://youtu.be/…`) points the connection at that one stream.<br>A bare video ID is not accepted here, since it cannot be told apart from a handle: pass a video URL, or give the ID to `connect()`. |
| `options`  | No | Optional connection properties. Defaults are applied when a value is not specified.<br><br>`processInitialData` (default: `true`)<br>Emit the recent messages YouTube returns with the first chat request (a few dozen on a busy stream). Disable to receive only what is sent after connecting.<br><br>`chatMode` (default: `'live'`)<br>Which of YouTube's two chat feeds to read. `'live'` is every message ("Live chat" in YouTube's menu). `'top'` is YouTube's filtered feed ("Top chat"), which hides some messages such as likely spam.<br><br>`pollIntervalMs` (default: `3000`)<br>Milliseconds between chat requests. YouTube suggests its own wait with each response, and the shorter of the two is used. A longer interval delivers messages later; it does not skip them.<br><br>`maxPollFailures` (default: `3`)<br>Chat requests that may fail in a row before the connection gives up and disconnects with reason `failed`.<br><br>`webClientOptions` (default: `{}`)<br>Extra options forwarded to the underlying [`got`](https://github.com/sindresorhus/got) HTTP client (proxy agent, timeout, retries). Headers and search params from this object are merged with the defaults. See [Proxied Connection](#proxied-connection).<br><br>`webConfigOverrides` (default: `{}`)<br>Partial overrides for the resolved `YouTubeWebConfigDefaults` used by the HTTP client. Use this to customize hosts, `DEFAULT_HTTP_CLIENT_HEADERS` (including the `Cookie` header), `DEFAULT_HTTP_CLIENT_PARAMS`, or the fallback InnerTube client. |

#### Example Options

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', {
    processInitialData: false,
    chatMode: 'top',
    pollIntervalMs: 5000,
    maxPollFailures: 5,
    webClientOptions: {
        timeout: { request: 15000 },
        headers: {
            'Accept-Language': 'de-DE,de;q=0.9'
        }
    }
});
```

The request timeout defaults to 10 seconds. Set the `YOUTUBE_CLIENT_TIMEOUT` environment variable (in milliseconds) to change it for every connection.

## Methods

| Method Name | Description |
|-------------|-------------|
| `connect([videoId])` | Connects to the live chat. Returns a `Promise<YouTubeLiveConnectionState>` that resolves once the first chat request has succeeded. Pass a `videoId` to connect to one specific stream instead of whatever the channel is broadcasting. Rejects with `UserOfflineError` when the channel is not live, `ChatUnavailableError` when the stream has no chat, and `UserNotFoundError` when the channel does not exist. |
| `disconnect()` | Stops reading the chat. Safe to call even when not connected. |
| `fetchIsLive([videoId])` | Resolves whether the channel is currently live. A channel whose next stream is only scheduled resolves `false`. A channel that does not exist rejects with `UserNotFoundError`, so "offline" and "no such channel" are never confused. Callable without an active connection. |
| `fetchLiveInfo([videoId])` | Reads the stream's page and resolves a `LiveInfo`: `isLive`, `isUpcoming`, `videoId`, `title`, `channelId`, `channelName`, `concurrentViewers`, `startTimestamp`, plus the page's raw data. Caches the result on `connection.liveInfo`. Callable without an active connection, and for offline channels. See [Retrieve Live Info](#retrieve-live-info). |
| `waitUntilLive([seconds], [abortSignal])` | Polls `fetchIsLive` every `seconds` seconds (default 60, minimum 10) until the channel goes live. Abort via `abortSignal` to cancel. |

## Properties

| Property Name | Description |
|---------------|-------------|
| `channel` | What the connection points at, as `{ kind, value }`. `kind` is `handle`, `channel`, `custom`, `user` or `video`. |
| `options` | The mutable options: `processInitialData`, `chatMode`, `pollIntervalMs`, `maxPollFailures`. A change applies to the next `connect()`. |
| `isConnected` | `true` while the chat is being read. |
| `isConnecting` | `true` while a `connect()` call is in flight. |
| `videoId` | The video being read, once known. |
| `liveInfo` | What was last read about the stream, or `null`. Cleared on disconnect. |
| `state` | `{ isConnected, isConnecting, videoId, liveInfo }` in one object. |
| `webClient` | The `YouTubeHttpClient` behind the connection: its headers, params, cookie jar and InnerTube context. |
| `chatPoller` | The `LiveChatPoller` reading the chat, or `null` when not connected. |

## Accessing YouTube Routes

Every request the library makes is a route held in the global `RouteConfig` registry. A route is a plain async
function that takes a single arguments object, including the `webClient` to call YouTube with.

| Route | Description |
|-------|-------------|
| `RouteConfig.fetchLivePage` | Fetches `/@handle/live` and resolves a `LiveInfo`. |
| `RouteConfig.fetchWatchPage` | Fetches `/watch?v=…` and resolves a `LiveInfo`. |
| `RouteConfig.fetchLiveChat` | Posts a continuation token and resolves one batch of chat. |
| `RouteConfig.fetchLiveInfoComposite` | Picks the watch page or the live page for a connection's target. |
| `RouteConfig.fetchIsLiveComposite` | Resolves whether the target is live. |

### Example Usage

```ts
import { RouteConfig, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

const liveInfo = await RouteConfig.fetchLivePage({
    webClient: connection.webClient,
    channel: connection.channel
});

console.log(liveInfo.isLive, liveInfo.videoId);
```

### Swapping a Route Implementation

Assign a function with the same signature to replace a route for every connection in the process, for example
to cache pages, log requests, or send them through another client:

```ts
import { RouteConfig } from 'youtube-live';

const fetchLiveChat = RouteConfig.fetchLiveChat;

RouteConfig.fetchLiveChat = async (args) => {
    const response = await fetchLiveChat(args);
    console.log(`${response.actions.length} chat actions`);
    return response;
};
```

More in the [routes documentation](https://ytlc.docs.isaackogan.com/advanced/routes/).

## Events

A `YouTubeLiveConnection` object has the following core events, handled via `.on(eventName, eventHandler)`.
Listeners are typed: the handler's argument gets the payload type of the event.

Every payload is the object YouTube sent, untouched. Three helpers read the awkward parts:
`getMessageText(message)` flattens a message's runs to plain text, `getAuthorRoles(badges)` returns
`{ isOwner, isModerator, isVerified, isMember }`, and `getTimestampDate(timestampUsec)` returns a `Date`.

The event reference, with payload fields and real examples, is at <https://ytlc.docs.isaackogan.com/events/>.

### Control Events:

| Event | `ControlEvent` | Description |
|-------|----------------|-------------|
| `connected` | `CONNECTED` | The connection is established. Fires with the connection state, before the recent messages are emitted. |
| `disconnected` | `DISCONNECTED` | The connection ended. Fires with `{ reason, error? }`, where `reason` is `disconnected` (you called `disconnect()`), `streamEnded`, or `failed` (too many failed requests in a row). |
| `error` | `ERROR` | Something failed. Fires with `{ info, exception }`. The connection carries on unless `disconnected` follows. |
| `rawData` | `RAW_DATA` | Every chat response, as `{ continuation, feeds, actions, reactions, raw }`. |
| `chatAction` | `CHAT_ACTION` | Every chat action, before it is sorted into a message event. Use this for action types without an event of their own. |

### Message Events:

| Event | `ChatEvent` | Description |
|-------|-------------|-------------|
| [`chat`](https://ytlc.docs.isaackogan.com/events/chat/#chat) | `CHAT` | A viewer sent a message. |
| [`superChat`](https://ytlc.docs.isaackogan.com/events/monetization/#super-chat) | `SUPER_CHAT` | A paid, highlighted message. `purchaseAmountText.simpleText` holds the amount with its currency. |
| [`superSticker`](https://ytlc.docs.isaackogan.com/events/monetization/#super-sticker) | `SUPER_STICKER` | A paid sticker. |
| [`membership`](https://ytlc.docs.isaackogan.com/events/monetization/#membership) | `MEMBERSHIP` | A new member, or a member's milestone message. |
| [`membershipGift`](https://ytlc.docs.isaackogan.com/events/monetization/#membership-gift) | `MEMBERSHIP_GIFT` | A viewer bought gift memberships for others. |
| [`membershipGiftRedemption`](https://ytlc.docs.isaackogan.com/events/monetization/#membership-gift-redemption) | `MEMBERSHIP_GIFT_REDEMPTION` | A viewer received a gifted membership. |
| [`gift`](https://ytlc.docs.isaackogan.com/events/monetization/#gift) | `GIFT` | A viewer sent a gift (a paid animation). |
| [`reaction`](https://ytlc.docs.isaackogan.com/events/chat/#reaction) | `REACTION` | Viewers sent emoji reactions. Lists each emoji and its count. |
| [`pollUpdate`](https://ytlc.docs.isaackogan.com/events/display/#poll-update) | `POLL_UPDATE` | A running poll's vote shares changed. |
| [`banner`](https://ytlc.docs.isaackogan.com/events/display/#banner) | `BANNER` | Something was pinned to the top of the chat, such as a poll or a pinned message. |
| [`ticker`](https://ytlc.docs.isaackogan.com/events/display/#ticker) | `TICKER` | An item was added to the bar above the chat, such as a Super Chat. |
| [`messageDeleted`](https://ytlc.docs.isaackogan.com/events/moderation/#message-deleted) | `MESSAGE_DELETED` | One message was removed. `targetItemId` is its `id`. |
| [`authorMessagesDeleted`](https://ytlc.docs.isaackogan.com/events/moderation/#author-messages-deleted) | `AUTHOR_MESSAGES_DELETED` | Every message of one author was removed (a ban or a timeout). |
| [`modeChange`](https://ytlc.docs.isaackogan.com/events/moderation/#mode-change) | `MODE_CHANGE` | The chat's mode changed (slow mode, members-only). |
| [`engagement`](https://ytlc.docs.isaackogan.com/events/chat/#engagement) | `ENGAGEMENT` | A notice from YouTube itself. |
| [`streamEnd`](https://ytlc.docs.isaackogan.com/events/control/#stream-end) | `STREAM_END` | YouTube closed the chat, which is how the end of a stream shows. Followed by `disconnected`. |

Not every event has been seen arriving from a real stream yet. The [event catalog](https://ytlc.docs.isaackogan.com/events/) marks which have.

## Examples

Two runnable examples are in [`examples/`](https://github.com/isaackogan/YouTubeLive/tree/master/examples).

### Retrieve Live Info

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const liveInfo = await connection.fetchLiveInfo();

if (liveInfo.isLive) {
    console.log(`"${liveInfo.title}" by ${liveInfo.channelName}: ${liveInfo.concurrentViewers} watching`);
} else if (liveInfo.isUpcoming) {
    console.log(`Next stream scheduled for ${liveInfo.startTimestamp}`);
} else {
    console.log(`${liveInfo.channelName} is offline`);
}
```

### Wait Until Live

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

await connection.waitUntilLive(60);
await connection.connect();
```

### Reconnect

Nothing reconnects on its own. After a connection fails or a stream ends, wait for the channel to be live and connect again:

```ts
import { ControlEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ControlEvent.DISCONNECTED, async ({ reason }) => {
    if (reason === 'disconnected') return;

    await connection.waitUntilLive(30);
    await connection.connect();
});

await connection.connect();
```

### Track Super Chats and Memberships

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.SUPER_CHAT, data => {
    console.log(`${data.authorName?.simpleText} sent ${data.purchaseAmountText?.simpleText}: ${getMessageText(data.message)}`);
});

connection.on(ChatEvent.MEMBERSHIP, data => {
    console.log(`${data.authorName?.simpleText}: ${getMessageText(data.headerPrimaryText) || getMessageText(data.headerSubtext)}`);
});

connection.on(ChatEvent.GIFT, data => {
    console.log(data.giftImageA11yLabel);
});

await connection.connect();
```

The amount is display text in the currency the viewer paid in (`$5.00`, `₹100.00`), not a number.
See [Paid events](https://ytlc.docs.isaackogan.com/guides/paid-events/).

### Proxied Connection

Every request goes through `got`, which accepts a proxy agent. All requests go to `www.youtube.com` over HTTPS,
so one agent covers the pages and the chat:

```ts
import { HttpsProxyAgent } from 'https-proxy-agent';
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', {
    webClientOptions: {
        agent: {
            https: new HttpsProxyAgent('http://username:password@host:port')
        }
    }
});

await connection.connect();
```

## Frequently Asked Questions

### Is there an official YouTube LIVE chat API?

Yes. The [YouTube Data API](https://developers.google.com/youtube/v3/live/docs/liveChatMessages) can list live chat
messages. It requires a Google Cloud project and an API key, and every request is charged against a daily quota.
YouTubeLive is an unofficial, open-source alternative that reads the same chat any viewer can see, without a
key or a quota.

### How do I read YouTube live chat messages in Node.js?

Install with `npm i youtube-live`, create a `YouTubeLiveConnection` with the channel's `@handle`, and
listen for `ChatEvent.CHAT`. See [Getting Started](#getting-started) above; it takes about ten lines of code.

### How do I check if a YouTube channel is live?

Call `fetchIsLive()` on a `YouTubeLiveConnection`. It makes one request and resolves `true` or `false`.
`fetchLiveInfo()` also gives you the video ID, title and viewer count.

### Can I track Super Chats, memberships and gifts in real time?

Yes. [`SUPER_CHAT`](https://ytlc.docs.isaackogan.com/events/monetization/#super-chat), [`MEMBERSHIP`](https://ytlc.docs.isaackogan.com/events/monetization/#membership) and [`GIFT`](https://ytlc.docs.isaackogan.com/events/monetization/#gift) deliver paid events as they happen,
alongside Super Stickers, gift memberships, polls and reactions.

### Does it work without logging in?

Yes. No credentials, cookies or app registration are required. The library reads what a signed-out viewer sees,
so it cannot read members-only chats.

### Can it send chat messages?

No. The library only reads. Sending requires a signed-in account, which it does not use.

### Is it real-time?

Nearly. YouTube's chat is read by asking for new messages on an interval, every 3 seconds by default, so a
message arrives up to that long after it was sent. Lower `pollIntervalMs` for a faster feed.

### Is it free?

Yes, the library is free and open source, and it uses no paid service.

### Is it production-ready?

The library is a reverse-engineering project and YouTube can change its pages and internal API without notice.
Pin a version, handle `disconnected` with reason `failed`, and watch the repository for fixes.

## Contributors

* **Isaac Kogan** - *Creator, Primary Maintainer, and Reverse-Engineering* - [isaackogan](https://github.com/isaackogan)

Join the [community Discord (the TikTokLive Discord)](https://discord.gg/e2XwPNTBBr) and visit the `#youtube-support`
channel for questions, contributions and ideas.

## License

This project is licensed under the MIT License. See the [LICENSE](https://github.com/isaackogan/YouTubeLive/blob/master/LICENSE) file for details.
