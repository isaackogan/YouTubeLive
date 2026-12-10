---
title: Getting Started
description: Install YouTubeLive, check whether a YouTube channel is live, and read its live chat with Node.js.
---

YouTubeLive checks whether a YouTube channel is live and reads its live chat as it happens: messages, Super Chats, Super Stickers, memberships, gifts, polls, deletions, and emoji reactions. Point a `YouTubeLiveConnection` at a channel handle and listen.

## Prerequisites

- Node.js 20 or newer, with the library running in a Node.js process. It uses Node HTTP libraries; a webpage should receive selected events through your own backend.
- An ESM entry point. Use an `.mjs` file, or set `"type": "module"` in your application's `package.json`.
- Nothing else. There is no API key, no Google login, no OAuth consent screen, and no quota.

This is an unofficial reverse-engineering project. It reads the internal API that YouTube's own web player uses, and YouTube can change that API without notice. See [how it works](/advanced/protocol/) for what the library depends on, and the [event catalog](/events/) for which events have been observed on real streams.

## Install

```sh
npm install youtube-live
```

## Check whether a channel is live

```ts
import { YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

if (await connection.fetchIsLive()) {
    console.log('On air');
} else {
    console.log('Not live right now');
}
```

`fetchIsLive()` makes one request and opens nothing. See [live checks](/getting-started/live-check/) for what counts as live and what else the page tells you.

## Read a live chat

Save this as `chat.mjs`, replace `@LofiGirl` with a channel that is live, and run `node chat.mjs`.

```ts
import { ChatEvent, ControlEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ControlEvent.ERROR, ({ info, exception }) => {
    console.error(info, exception);
});

connection.on(ChatEvent.CHAT, (message) => {
    console.log(`${message.authorName?.simpleText ?? 'unknown'}: ${getMessageText(message.message)}`);
});

connection.on(ChatEvent.SUPER_CHAT, (message) => {
    console.log(`${message.authorName?.simpleText ?? 'unknown'} paid ${message.purchaseAmountText?.simpleText}`);
});

connection.on(ControlEvent.DISCONNECTED, ({ reason }) => {
    console.log(`Disconnected: ${reason}`);
});

try {
    const state = await connection.connect();
    console.log(`Connected to video ${state.videoId}`);
} catch (error) {
    console.error('Could not connect', error);
}

process.once('SIGINT', () => {
    void connection.disconnect();
});
```

Register listeners before calling `connect()`: the first chat response holds the chat's recent messages, and they are emitted before the connection promise resolves.

The constructor accepts a handle with or without `@`, a channel ID (`UC…`), a channel URL, or a video URL. Its second argument is an optional [options](/configuration/options/) object.

## Read the payloads

Every event hands you the object YouTube sent, untouched. Text is a list of runs rather than a string, so use `getMessageText()` to flatten it. Most fields are optional: use optional chaining. The fields this library knows about are typed; anything else YouTube includes is still on the object.

```ts
import { ChatEvent, getAuthorRoles, getMessageText, getTimestampDate, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.CHAT, (message) => {
    const roles = getAuthorRoles(message.authorBadges);

    console.log({
        id: message.id,
        author: message.authorName?.simpleText,
        authorChannelId: message.authorExternalChannelId,
        text: getMessageText(message.message),
        sentAt: getTimestampDate(message.timestampUsec),
        isModerator: roles.isModerator,
        isMember: roles.isMember
    });
});
```

## Next steps

- [Live checks](/getting-started/live-check/): offline, scheduled, and missing channels.
- [Connection lifecycle](/getting-started/connection/): what `connect()` does, disconnects, and reconnecting.
- [Event catalog](/events/): find an event by its name or what it does.
- [Paid events](/guides/paid-events/): Super Chats, Super Stickers, memberships, and gifts.
- [Configuration](/configuration/options/): options and their defaults.
- [API reference](/api/): generated from the TypeScript source in this checkout.

The guides and generated API belong to the same checkout, so check the package version when comparing these pages with an installed release. Code written for versions before 1.0 uses a different API; see the [migration guide](/getting-started/migration/).
