---
title: Feeding a webpage or overlay
description: Run the connection in a Node.js backend and forward selected events to browsers.
sidebar:
  order: 4
---

The library runs in Node.js. It cannot run in a browser: YouTube's pages and chat endpoint do not allow cross-origin requests from other sites, and the library uses Node's HTTP stack. For an overlay, a dashboard, or a bot's web UI, run the connection in a backend and send the browser only what it needs.

## Server-Sent Events

Server-Sent Events fit a chat feed well: one direction, automatic reconnects in the browser, and no extra dependency.

```ts
import http from 'node:http';
import { ChatEvent, getAuthorRoles, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl', { processInitialData: false });
const clients = new Set<http.ServerResponse>();

function broadcast(event: string, data: unknown): void {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) client.write(frame);
}

connection.on(ChatEvent.CHAT, (message) => {
    broadcast('chat', {
        id: message.id,
        author: message.authorName?.simpleText,
        text: getMessageText(message.message),
        ...getAuthorRoles(message.authorBadges)
    });
});

connection.on(ChatEvent.SUPER_CHAT, (message) => {
    broadcast('superChat', {
        id: message.id,
        author: message.authorName?.simpleText,
        amount: message.purchaseAmountText?.simpleText,
        text: getMessageText(message.message)
    });
});

connection.on(ChatEvent.MESSAGE_DELETED, ({ targetItemId }) => {
    broadcast('deleted', { id: targetItemId });
});

http.createServer((request, response) => {
    if (request.url !== '/events') {
        response.writeHead(404).end();
        return;
    }

    response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*'
    });

    clients.add(response);
    request.on('close', () => clients.delete(response));
}).listen(8080);

await connection.connect();
```

In the page:

```js
const events = new EventSource('http://localhost:8080/events');

events.addEventListener('chat', (event) => {
    const { author, text } = JSON.parse(event.data);
    const line = document.createElement('p');
    line.textContent = `${author}: ${text}`;
    document.body.append(line);
});
```

## Guidelines

- **Send a small object, not the event.** A chat item carries menus, tracking tokens, and several image sizes. Pick the fields the page shows.
- **Set text with `textContent`.** Message text and author names are written by viewers.
- **Forward deletions.** When a moderator removes a message, an overlay that keeps showing it is showing something the channel chose to hide.
- **One connection, many viewers.** Open one `YouTubeLiveConnection` per channel and fan out. A connection per browser multiplies requests to YouTube for the same data.
- **Skip the history for live displays.** `processInitialData: false` avoids replaying the last messages each time the backend restarts.
