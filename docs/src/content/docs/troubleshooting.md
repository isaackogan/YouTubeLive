---
title: Troubleshooting
description: Errors the library throws, what causes them, and what to do.
---

## Errors

Every error class is exported from the package root. Route errors start their message with the route's ID in square brackets and carry it as `config.routeId`.

| Error | Thrown when | What to do |
| --- | --- | --- |
| `InvalidChannelError` | The constructor argument is not a handle, channel ID, or YouTube URL. | Check the argument; see [the channel argument](/configuration/options/#the-channel-argument). |
| `UserNotFoundError` | YouTube answered HTTP 404 for the channel's page. | Check the handle. A renamed channel's old handle stops resolving. |
| `VideoUnavailableError` | A watch page's video does not exist, is private, or cannot be played. `config.status` holds YouTube's playability status. | Check the video ID. A video that needs a signed-in viewer cannot be read. |
| `UserOfflineError` | `connect()` found the stream not on air, or only scheduled. | Use `waitUntilLive()`, or check `fetchIsLive()` first. |
| `ChatUnavailableError` | `connect()` found a live stream whose page has no live chat. | The streamer has usually turned the chat off. There is nothing to read. |
| `AlreadyConnectedError` | `connect()` was called on a connected connection. | Call `disconnect()` first, or check `isConnected`. |
| `AlreadyConnectingError` | `connect()` was called while another `connect()` was in flight. | Await the first call. |
| `InvalidResponseError` | YouTube answered, but not with what the route needs. The message says what was missing. | See the sections below. |

Transport failures are not wrapped. A timeout, a refused connection, or an error status on a chat request surfaces as Got's own error (`TimeoutError`, `RequestError`, `HTTPError`).

```ts
import {
    ChatUnavailableError,
    InvalidResponseError,
    UserNotFoundError,
    UserOfflineError,
    YouTubeLiveConnection
} from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

try {
    await connection.connect();
} catch (error) {
    if (error instanceof UserOfflineError) console.log('Not live');
    else if (error instanceof ChatUnavailableError) console.log('No chat');
    else if (error instanceof UserNotFoundError) console.log('No such channel');
    else if (error instanceof InvalidResponseError) console.log(`YouTube sent something unexpected: ${error.message}`);
    else throw error;
}
```

## The cookie-consent page

**Message:** `YouTube answered with its cookie-consent page instead of the page asked for.`

In some regions YouTube redirects a new visitor to `consent.youtube.com`. The library sends `SOCS=CAI` by default, a cookie that marks the notice as answered. If you see this error, that value is no longer accepted where your requests exit.

Take a `SOCS` cookie from a browser that has answered the notice in that region and set it as the default:

```ts
import { getWebConfig, YouTubeLiveConnection } from 'youtube-live';

const headers = getWebConfig().DEFAULT_HTTP_CLIENT_HEADERS;

const connection = new YouTubeLiveConnection('@LofiGirl', {
    webConfigOverrides: {
        DEFAULT_HTTP_CLIENT_HEADERS: { ...headers, Cookie: 'SOCS=your-value-here' }
    }
});
```

The default cookie has only been exercised from North America by this project.

## Refused requests

**Message:** `YouTube refused the request (HTTP 429). You might be rate limited or blocked.` The same message is used for HTTP 403.

YouTube is limiting the address the requests come from. Slow down, and move the traffic to other addresses with [proxies](/configuration/proxies/). This project has not measured where YouTube's limits are.

A block can also arrive as a normal-looking page that asks you to confirm you are not a robot. That page has none of the data the parser needs, and shows up as the next error.

## Missing page data

**Message:** `Failed to extract ytInitialData from the live page, you might be blocked by YouTube.` or the same for `ytInitialPlayerResponse` on a watch page.

Either YouTube served a block or challenge page, or it changed how its pages embed their data. To tell which, look at what came back:

```ts
import { getWebConfig, YouTubeHttpClient } from 'youtube-live';

const webClient = new YouTubeHttpClient(getWebConfig());
const page = await webClient.getHtmlFromYouTubeWebsite('@LofiGirl/live');

console.log(page.statusCode, page.url, page.body.length);
console.log(page.body.includes('ytInitialData'), page.body.slice(0, 300));
```

A short body that mentions unusual traffic is a block. A full-size page where `ytInitialData` appears with different surrounding text is a markup change: add the new text to `PageParserConfig.initialDataMarkers` and report it.

## A live channel reads as offline

`fetchIsLive()` returns `false` for a channel you can see streaming. In order of likelihood:

1. **The stream is unlisted or members-only.** A channel's live page shows its public stream. Connect by video URL instead.
2. **The stream just started.** The live page can lag a stream's start. `waitUntilLive()` covers this.
3. **The channel runs several streams** and the live page chose another. Connect by video URL.
4. **YouTube changed the page.** Check `liveInfo.playerResponse?.videoDetails` from `fetchLiveInfo()`: if `isLive` is there under another name, see [what can break](/advanced/protocol/#what-can-break).

Points 1 to 3 describe how YouTube's live page is understood to behave; they were not each reproduced by this project.

## Chat requests fail with HTTP 400

The token was not accepted. The tokens in the watch page's own feed menu are answered this way, and so is anything that is not a token. How long a real token stays valid has not been measured, so do not reuse one saved from an earlier run: start from a fresh `fetchLiveInfo()` or `connect()`.

If fresh tokens fail too, YouTube has changed what the endpoint requires. See [what can break](/advanced/protocol/#what-can-break).

## Messages are missing

- **Compared with YouTube's window on "Top chat":** you are reading "Live chat", which has more, not fewer. Compared the other way round, set `chatMode: 'live'`.
- **Messages from before you connected:** only the recent history is returned on connect. There is no way to page further back in a live chat.
- **Held or hidden messages:** a signed-out reader sees what a signed-out viewer sees.
- **A gap after a reconnect:** set `processInitialData: true` and deduplicate by `id`; see [reading chat](/guides/chat-messages/#deduplicate-after-a-reconnect).

## Messages are late

Messages arrive up to `pollIntervalMs` after they are sent, 3 seconds by default. Lower it for a faster feed, at the cost of more requests.

## The process does not exit

A connected connection keeps a timer running. Call `disconnect()` when done, including in your signal handlers:

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

process.once('SIGINT', () => void connection.disconnect());
process.once('SIGTERM', () => void connection.disconnect());
```

## `require()` fails

The package is an ES module. Use `import`, from an `.mjs` file or a package with `"type": "module"`. From CommonJS, use `await import('youtube-live')`.

## Reporting a problem

Open an issue on [GitHub](https://github.com/isaackogan/YouTubeLive/issues) with the package version (`VERSION`), the channel or video, the full error message, and, for a parsing problem, the first lines of the page as printed by the snippet above. Remove cookies and visitor tokens from anything you paste.
