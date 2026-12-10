---
title: Connection options
description: Every YouTubeLiveConnection constructor option and its current behavior.
sidebar:
  order: 1
---

Construct a client with `new YouTubeLiveConnection(channel, options)`. The options object is optional and defaults to `{}`.

## The channel argument

| Form | Example |
| --- | --- |
| Handle, with or without `@` | `@LofiGirl`, `LofiGirl` |
| Channel ID | `UCSJ4gkVC6NrvII8umztf0Ow` |
| Channel URL | `https://www.youtube.com/@LofiGirl/live`, `https://www.youtube.com/channel/UC…`, `/c/name`, `/user/name` |
| Video URL | `https://www.youtube.com/watch?v=4t4AQ15yj1M`, `https://www.youtube.com/live/4t4AQ15yj1M`, `https://youtu.be/4t4AQ15yj1M` |

A video URL points the connection at that one stream instead of whatever the channel is broadcasting. A bare video ID is not accepted here, because an 11-character word cannot be told apart from a handle; pass a video URL, or give the ID to `connect()`, `fetchIsLive()`, or `fetchLiveInfo()`.

An argument that is none of these throws `InvalidChannelError` from the constructor. The result is on `connection.channel` as `{ kind, value }`, where `kind` is `handle`, `channel`, `custom`, `user`, or `video`.

## Connection behavior

| Option | Default | Behavior |
| --- | --- | --- |
| `processInitialData` | `true` | Emits the recent messages returned by the first chat request, a few dozen on a busy stream. Disable to receive only what is sent after connecting. |
| `chatMode` | `'live'` | Which of YouTube's two feeds to read. `'live'` is every message ("Live chat" in YouTube's menu) and costs one extra request while connecting. `'top'` is YouTube's filtered feed ("Top chat"), which hides some messages such as likely spam. |
| `pollIntervalMs` | `3000` | Milliseconds between chat requests. YouTube suggests its own wait with each response; the shorter of the two is used, never below 250. |
| `maxPollFailures` | `3` | Chat requests that may fail in a row before the connection disconnects with reason `failed`. |

These four are copied to `connection.options` and can be changed there. A change applies to the next `connect()`, not to a connection that is already running.

## Transport

| Option | Default | Behavior |
| --- | --- | --- |
| `webClientOptions` | `{}` | Options for the Got HTTP client, including proxy agents, timeout, retries, headers, and query parameters. Headers and `searchParams` are merged over the defaults. See [HTTP transport](/advanced/http/) and [proxies](/configuration/proxies/). |
| `webConfigOverrides` | `{}` | Shallow replacement of fields in `YouTubeWebConfigDefaults`: hosts, default headers, default params, and the fallback InnerTube client. |

Nested objects in `webConfigOverrides` are replaced, not recursively merged. Supplying `DEFAULT_HTTP_CLIENT_HEADERS` replaces that whole object, including its `User-Agent` and `Cookie`. To change one header, prefer `webClientOptions.headers`, which is merged.

## Example

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', {
    processInitialData: false,
    chatMode: 'top',
    pollIntervalMs: 5000,
    maxPollFailures: 5,
    webClientOptions: {
        timeout: { request: 15000 },
        headers: { 'Accept-Language': 'de-DE,de;q=0.9' }
    }
});
```

## Web config defaults

`YouTubeWebConfigDefaults` holds what `webConfigOverrides` replaces. `getWebConfig()` returns a fresh copy.

| Field | Default | Use |
| --- | --- | --- |
| `YOUTUBE_HOST_WEB` | `www.youtube.com` | Host for pages and the InnerTube API. |
| `YOUTUBE_HOST_CONSENT` | `consent.youtube.com` | A response from this host is reported as the cookie-consent page. |
| `YOUTUBE_HTTP_ORIGIN` | `https://www.youtube.com` | The site origin. |
| `DEFAULT_HTTP_CLIENT_HEADERS` | A desktop Chrome `User-Agent`, `Accept`, `Accept-Language`, `Origin`, `Referer`, and `Cookie: SOCS=CAI` | Sent with every request. The `Cookie` value seeds the cookie jar. |
| `DEFAULT_HTTP_CLIENT_PARAMS` | `{}` | Query parameters added to every request. |
| `DEFAULT_INNERTUBE_PARAMS` | `{ prettyPrint: 'false' }` | Query parameters added to InnerTube requests. |
| `DEFAULT_INNERTUBE_CLIENT` | `clientName: 'WEB'`, a `clientVersion`, `hl: 'en'`, `gl: 'US'` | The request context used until a page has been read. Every page ships the current values, and those take over. |
| `INNERTUBE_CLIENT_NAME_ID` | `'1'` | The `X-Youtube-Client-Name` header value for the `WEB` client. |
