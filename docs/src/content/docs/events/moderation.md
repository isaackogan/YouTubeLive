---
title: Moderation
description: Deleted messages, removed authors, and chat mode changes.
sidebar:
  order: 4
---

A message you received can be taken back. If you store or display chat, these events tell you what to remove.

## Message deleted

`ChatEvent.MESSAGE_DELETED` (`messageDeleted`) fires when one message is removed. The payload is a `MessageDeleted`.

| Field | Value |
| --- | --- |
| `targetItemId` | The `id` of the removed message. |

Two chat actions produce this event: `removeChatItemAction`, which removes the item, and `markChatItemAsDeletedAction`, which replaces its text with a "message deleted" notice in YouTube's own window. Both identify the message the same way. The first was observed; it is common on busy streams.

The removed message may be one you never received, for example when it was sent before you connected.

## Author messages deleted

`ChatEvent.AUTHOR_MESSAGES_DELETED` (`authorMessagesDeleted`) fires when everything one author wrote is removed, which is what viewers see when someone is timed out or banned. The payload is an `AuthorMessagesDeleted`.

| Field | Value |
| --- | --- |
| `externalChannelId` | The channel ID of the author. Match it against `authorExternalChannelId`. |

Two chat actions produce it: `removeChatItemByAuthorAction` (observed) and `markChatItemsByAuthorAsDeletedAction`.

The event does not say whether the author was timed out or banned, for how long, or by whom.

```ts
import { ChatEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const messages = new Map<string, { authorChannelId?: string }>();

connection.on(ChatEvent.CHAT, (message) => {
    messages.set(message.id, { authorChannelId: message.authorExternalChannelId });
});

connection.on(ChatEvent.MESSAGE_DELETED, ({ targetItemId }) => {
    messages.delete(targetItemId);
});

connection.on(ChatEvent.AUTHOR_MESSAGES_DELETED, ({ externalChannelId }) => {
    for (const [id, message] of messages) {
        if (message.authorChannelId === externalChannelId) messages.delete(id);
    }
});
```

## Mode change

`ChatEvent.MODE_CHANGE` (`modeChange`) fires when the chat's mode changes, `liveChatModeChangeMessageRenderer`: slow mode, members-only, subscribers-only. The payload is a `ModeChangeMessage`.

| Field | Value |
| --- | --- |
| `id` | The item ID. |
| `icon.iconType` | An icon name for the mode. |
| `text` | The headline as runs. |
| `subtext` | The explanation as runs. |

Not observed in this project's sample; the fields follow the web client's known shape. The mode a chat is already in when you connect shows up differently, as an [engagement](/events/chat/#engagement) notice.

## What the library cannot see

Reading without an account shows what any signed-out viewer sees. Messages held for review, and the moderator who acted, are not part of that.
