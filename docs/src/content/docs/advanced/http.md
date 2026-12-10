---
title: HTTP transport
description: The HTTP client behind a connection, with its headers, cookies, timeouts, retries, and InnerTube context.
sidebar:
  order: 3
---

Every connection owns a `YouTubeHttpClient`, available as `connection.webClient`. It wraps one [Got](https://github.com/sindresorhus/got) instance and keeps the state requests share.

## State on the client

| Member | Holds |
| --- | --- |
| `clientHeaders` | Headers sent with every request. Mutable. |
| `clientParams` | Query parameters added to every request. Mutable, empty by default. |
| `cookieJar` | Cookies YouTube has set, plus the default consent cookie. |
| `innertubeContext` | The `context` object sent in InnerTube request bodies. |
| `webConfig` | The resolved `YouTubeWebConfigDefaults` the client was built with. |

Changing `clientHeaders` after construction affects later requests:

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.webClient.clientHeaders['Accept-Language'] = 'ja-JP,ja;q=0.9';
```

## Got options

`webClientOptions` is passed to Got, with three exceptions the client manages itself:

- `headers` are merged over the default headers.
- `searchParams` are merged into `clientParams`.
- `cookieJar` is not accepted; the client always uses its own.

Everything else is Got's: `agent`, `timeout`, `retry`, `hooks`, `http2`, `dnsLookup`, and so on.

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', {
    webClientOptions: {
        timeout: { request: 15000 },
        retry: { limit: 1 },
        hooks: {
            beforeRequest: [(options) => console.log(options.method, String(options.url))]
        }
    }
});
```

## Timeouts and retries

The request timeout defaults to 10 seconds, or to the `YOUTUBE_CLIENT_TIMEOUT` environment variable in milliseconds. `webClientOptions.timeout` replaces it.

Retries are Got's defaults unless `webClientOptions.retry` says otherwise. Got does not retry `POST` requests by default, so a failed chat request is not retried by the transport. The chat poller handles that instead: it sends the same token again on its next tick, and gives up after `maxPollFailures` failures in a row.

## Cookies

The cookie jar is a plain name-to-value store. It is seeded from the `Cookie` entry of the default headers (`SOCS=CAI`, which marks YouTube's cookie notice as answered), stores whatever YouTube sets, and sends everything back on every request. Cookies are not scoped by domain or path, because the client only talks to YouTube.

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
await connection.fetchLiveInfo();

console.log(Object.keys(connection.webClient.cookieJar.store));
```

To start with different cookies, replace the default header:

```ts
import { getWebConfig, YouTubeLiveConnection } from 'youtube-live';

const headers = getWebConfig().DEFAULT_HTTP_CLIENT_HEADERS;

const connection = new YouTubeLiveConnection('@LofiGirl', {
    webConfigOverrides: {
        DEFAULT_HTTP_CLIENT_HEADERS: { ...headers, Cookie: 'SOCS=CAI; PREF=hl=en' }
    }
});
```

The library is written for signed-out reading. Sending an account's session cookies is not supported or tested.

## The InnerTube context

InnerTube requests carry a `context` describing the client: its name and version, language, region, and a visitor token. The client starts with a small built-in one. Each YouTube page ships the context its own requests use, and `fetchLiveInfo()` and `connect()` adopt it, so chat requests match the page they came from.

Three headers are derived from the context on each InnerTube request: `X-Youtube-Client-Name`, `X-Youtube-Client-Version`, and, when the context has a visitor token, `X-Goog-Visitor-Id`.

## Request methods

| Method | Does |
| --- | --- |
| `getHtmlFromYouTubeWebsite(path, searchParams, options)` | `GET`s a page and resolves `{ statusCode, url, body }`. Does not throw on an error status. |
| `postJsonObjectToInnertubeApi(path, data, context, options)` | `POST`s to `youtubei/v1/` with the context added to the body. Throws Got's `HTTPError` on an error status. |
| `request(params)` | The method both use: merges headers and params, builds the URL from `host` and `path`, and calls Got. |

```ts
import { getWebConfig, YouTubeHttpClient } from 'youtube-live';

const webClient = new YouTubeHttpClient(getWebConfig());
const page = await webClient.getHtmlFromYouTubeWebsite('@LofiGirl/live');

console.log(page.statusCode, page.url, page.body.length);
```
