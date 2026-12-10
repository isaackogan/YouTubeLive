---
title: Proxies
description: Send page and chat requests through an HTTP proxy.
sidebar:
  order: 3
---

Every request the library makes goes through one Got instance, and all of them go to `www.youtube.com` over HTTPS. A proxy is therefore one agent, set in `webClientOptions`.

## Use a proxy agent

Got does not create proxy agents itself. Install one, for example [`https-proxy-agent`](https://www.npmjs.com/package/https-proxy-agent):

```sh
npm install https-proxy-agent
```

```ts
import { HttpsProxyAgent } from 'https-proxy-agent';
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', {
    webClientOptions: {
        agent: {
            https: new HttpsProxyAgent('http://user:pass@proxy.example.com:8080')
        }
    }
});

await connection.connect();
```

The agent covers the live page, the watch page, and every chat request. There is no second transport to configure.

Only an HTTP proxy is covered by the test suite. Got accepts any Node `https.Agent` here, so a SOCKS agent such as `socks-proxy-agent` goes in the same place.

## One proxy per connection

An agent belongs to the connection it was given to. To spread channels over several proxies, build one agent per connection:

```ts
import { HttpsProxyAgent } from 'https-proxy-agent';
import { YouTubeLiveConnection } from 'youtube-live';

const proxies = ['http://proxy-1.example.com:8080', 'http://proxy-2.example.com:8080'];
const channels = ['@LofiGirl', '@NASA', '@SkyNews'];

const connections = channels.map((channel, index) => new YouTubeLiveConnection(channel, {
    webClientOptions: {
        agent: { https: new HttpsProxyAgent(proxies[index % proxies.length]) }
    }
}));

console.log(await Promise.all(connections.map((connection) => connection.fetchIsLive())));
```

## Keep a connection on one exit address

The first chat token comes from the page, and the visitor token the page issued is sent with every later request. Whether YouTube objects to the page being read from one address and the chat from another has not been tested. A sticky session, or a proxy that keeps its exit address for the life of the connection, is the conservative choice.

## Region

YouTube takes the region from the exit address: the request context a page ships carries it as `gl`. Some regions show a cookie notice before the page. The default `SOCS=CAI` cookie marks it as answered. If a request still lands on the notice, it rejects with an `InvalidResponseError` that says so; see [troubleshooting](/troubleshooting/#the-cookie-consent-page).
