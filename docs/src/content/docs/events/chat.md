---
title: Chat
description: Chat messages, YouTube's own notices, and emoji reactions.
sidebar:
  order: 2
---

## Chat

`ChatEvent.CHAT` (`chat`) fires for each viewer message. YouTube's name for the item is `liveChatTextMessageRenderer`. The payload is a `ChatMessage`.

| Field | Value |
| --- | --- |
| `id` | The message ID. |
| `message` | The text as runs; flatten with `getMessageText()`. |
| `authorName.simpleText` | The author's handle. |
| `authorExternalChannelId` | The author's channel ID. |
| `authorPhoto.thumbnails` | Avatar images. |
| `authorBadges` | Owner, moderator, verified, and member badges; read with `getAuthorRoles()`. |
| `timestampUsec` | Send time in microseconds; convert with `getTimestampDate()`. |

A message as it arrives, shortened:

```json
{
  "id": "ChwKGkNOcjN1cEhVeDVnREZaakdjZ2tkWndJQlpB",
  "timestampUsec": "1796865103151587",
  "authorName": { "simpleText": "@viewer" },
  "authorExternalChannelId": "UC0000000000000000000001",
  "authorPhoto": { "thumbnails": [{ "url": "https://yt4.ggpht.com/…=s32", "width": 32, "height": 32 }] },
  "authorBadges": [{ "liveChatAuthorBadgeRenderer": { "customThumbnail": {}, "tooltip": "New member" } }],
  "message": { "runs": [{ "text": "hello " }, { "emoji": { "emojiId": "🎄", "shortcuts": [":christmas_tree:"] } }] }
}
```

See [reading chat](/guides/chat-messages/) for text, emoji, roles, and deduplication.

## Engagement

`ChatEvent.ENGAGEMENT` (`engagement`) fires for a message from YouTube itself, `liveChatViewerEngagementMessageRenderer`. These are the notices YouTube places at the top of a chat, and one arrives with the recent history on connect. The payload is an `EngagementMessage`.

| Field | Value |
| --- | --- |
| `id` | The item ID. |
| `icon.iconType` | The notice's icon; `YOUTUBE_ROUND` on the ones observed. |
| `message` | The notice text as runs. |

The notice can describe the chat's current mode. One observed read: "Subscribers-only mode. Messages that appear are from people who subscribe to this channel." It has no author, and most applications ignore it.

## Reaction

`ChatEvent.REACTION` (`reaction`) fires when viewers send emoji reactions, the floating hearts and faces over the player. The payload is a `ReactionUpdate`.

| Field | Value |
| --- | --- |
| `reactionBuckets` | A few buckets, each covering about a second. |
| `reactionBuckets[].totalReactions` | Reactions in that bucket. |
| `reactionBuckets[].reactionsData` | `{ unicodeEmojiId, reactionCount }` per emoji. Absent on an empty bucket. |
| `updateTimeUsec` | When the update was produced. |

```ts
import { ChatEvent, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');
const totals = new Map<string, number>();

connection.on(ChatEvent.REACTION, (update) => {
    for (const bucket of update.reactionBuckets ?? []) {
        for (const { unicodeEmojiId, reactionCount } of bucket.reactionsData ?? []) {
            totals.set(unicodeEmojiId, (totals.get(unicodeEmojiId) ?? 0) + reactionCount);
        }
    }
});
```

Reactions are not chat actions. They arrive beside the actions, as an entity update in the response, and YouTube includes that update in most responses whether or not anyone reacted. The library emits the event only when at least one bucket has reactions.

Reactions are anonymous: nothing says who sent them. Whether consecutive updates can overlap in time has not been established, so treat sums as approximate.
