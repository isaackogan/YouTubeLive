---
title: Reading chat
description: Read message text, emoji, authors, badges, and timestamps from chat events.
sidebar:
  order: 1
---

`ChatEvent.CHAT` passes a `ChatMessage`: the object YouTube's own chat window renders, untouched.

```ts
import { ChatEvent, getAuthorRoles, getMessageText, getTimestampDate, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.CHAT, (message) => {
    const { isOwner, isModerator, isMember } = getAuthorRoles(message.authorBadges);
    const tag = isOwner ? '[owner] ' : isModerator ? '[mod] ' : isMember ? '[member] ' : '';
    const time = getTimestampDate(message.timestampUsec)?.toISOString();

    console.log(`${time} ${tag}${message.authorName?.simpleText}: ${getMessageText(message.message)}`);
});

await connection.connect();
```

## Fields

| Field | Value |
| --- | --- |
| `id` | The message's ID. Deletions refer to it. |
| `message.runs` | The text, as a list of runs. Each run has `text`, or an `emoji`. |
| `authorName.simpleText` | The author's handle, with its `@`. |
| `authorExternalChannelId` | The author's channel ID (`UC…`). This is the stable way to identify a viewer; handles can change. |
| `authorPhoto.thumbnails` | The author's avatar in a few sizes. |
| `authorBadges` | Present when the author is the owner, a moderator, verified, or a member. |
| `timestampUsec` | When the message was sent, in microseconds since the epoch, as a string. |

Fields can be absent, and the object carries more than is typed here.

## Text and emoji

A message is not a string. `getMessageText()` joins its runs:

- a text run contributes its `text`;
- a standard emoji contributes its character, taken from `emoji.emojiId`;
- a channel's custom emoji contributes its shortcut, such as `:channel-wave:`.

To render emoji as images instead, walk the runs yourself:

```ts
import type { ChatMessage } from 'youtube-live';

function toHtml(message: ChatMessage): string {
    return (message.message?.runs ?? []).map((run) => {
        if (run.emoji) {
            const image = run.emoji.image?.thumbnails.at(-1)?.url;
            const label = run.emoji.shortcuts?.[0] ?? '';
            return image ? `<img src="${image}" alt="${label}">` : label;
        }

        return (run.text ?? '').replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
    }).join('');
}
```

Message text is written by viewers. Escape it before putting it in a page, as above.

## Who is speaking

`getAuthorRoles(message.authorBadges)` returns `{ isOwner, isModerator, isVerified, isMember }`. Owner, moderator, and verified come from a badge's `icon.iconType`; a member badge is the one with a `customThumbnail`. A member badge's `tooltip` holds the membership length as YouTube shows it, for example `New member`.

## The two feeds

YouTube offers viewers "Top chat" and "Live chat". The default `chatMode: 'live'` reads every message. `chatMode: 'top'` reads YouTube's filtered feed, which leaves some messages out, such as likely spam. Choose `top` when you want YouTube's filtering applied for you.

## Deduplicate after a reconnect

A connection opens with the chat's recent messages. After a reconnect those can include messages you already handled. Remember recent IDs:

```ts
import { ChatEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const seen = new Set<string>();

connection.on(ChatEvent.CHAT, (message) => {
    if (seen.has(message.id)) return;
    seen.add(message.id);

    // Keep the set from growing for the whole stream
    if (seen.size > 5000) seen.delete(seen.values().next().value!);

    console.log(message.id);
});
```

## Deleted messages

A message you received can later be removed. `ChatEvent.MESSAGE_DELETED` carries the `targetItemId` of one message; `ChatEvent.AUTHOR_MESSAGES_DELETED` carries the `externalChannelId` of an author whose messages were all removed. See [moderation events](/events/moderation/).
