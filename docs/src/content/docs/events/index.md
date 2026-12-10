---
title: Event catalog
description: Every event, its subscription name, payload type, and whether it has been observed on real streams.
sidebar:
  order: 0
---

Use `connection.on(ChatEvent.NAME, handler)` for what happens in the chat and `ControlEvent.NAME` for connection notifications. Enum values and their string aliases identify the same listener.

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.CHAT, (message) => {
    console.log(message.authorName?.simpleText, getMessageText(message.message));
});

await connection.connect();
```

The tables cover all 16 `ChatEvent` members and all five `ControlEvent` members in this checkout. Listener types are inferred from `ClientEventMap`; the [API reference](/api/) has each payload's full definition.

Payloads are not flattened: each is the object YouTube sent. Known fields are typed, most of them optional, and the object keeps whatever else YouTube includes.

## Find an event

| Event | Listener string | Payload | Reference | Observed |
| --- | --- | --- | --- | :---: |
| `ChatEvent.CHAT` | `chat` | `ChatMessage` | [Chat](/events/chat/#chat) | Yes |
| `ChatEvent.ENGAGEMENT` | `engagement` | `EngagementMessage` | [Chat](/events/chat/#engagement) | Yes |
| `ChatEvent.REACTION` | `reaction` | `ReactionUpdate` | [Chat](/events/chat/#reaction) | Yes |
| `ChatEvent.SUPER_CHAT` | `superChat` | `SuperChatMessage` | [Monetization](/events/monetization/#super-chat) | Yes |
| `ChatEvent.SUPER_STICKER` | `superSticker` | `SuperStickerMessage` | [Monetization](/events/monetization/#super-sticker) | No |
| `ChatEvent.MEMBERSHIP` | `membership` | `MembershipMessage` | [Monetization](/events/monetization/#membership) | Yes |
| `ChatEvent.MEMBERSHIP_GIFT` | `membershipGift` | `MembershipGiftMessage` | [Monetization](/events/monetization/#membership-gift) | No |
| `ChatEvent.MEMBERSHIP_GIFT_REDEMPTION` | `membershipGiftRedemption` | `MembershipGiftRedemptionMessage` | [Monetization](/events/monetization/#membership-gift-redemption) | No |
| `ChatEvent.GIFT` | `gift` | `GiftMessage` | [Monetization](/events/monetization/#gift) | Yes |
| `ChatEvent.MESSAGE_DELETED` | `messageDeleted` | `MessageDeleted` | [Moderation](/events/moderation/#message-deleted) | Yes |
| `ChatEvent.AUTHOR_MESSAGES_DELETED` | `authorMessagesDeleted` | `AuthorMessagesDeleted` | [Moderation](/events/moderation/#author-messages-deleted) | Yes |
| `ChatEvent.MODE_CHANGE` | `modeChange` | `ModeChangeMessage` | [Moderation](/events/moderation/#mode-change) | No |
| `ChatEvent.BANNER` | `banner` | Untyped object | [Display](/events/display/#banner) | Yes |
| `ChatEvent.TICKER` | `ticker` | Untyped object | [Display](/events/display/#ticker) | Yes |
| `ChatEvent.POLL_UPDATE` | `pollUpdate` | `PollUpdate` | [Display](/events/display/#poll-update) | Yes |
| `ChatEvent.STREAM_END` | `streamEnd` | None | [Control](/events/control/#stream-end) | No |
| `ControlEvent.CONNECTED` | `connected` | `YouTubeLiveConnectionState` | [Control](/events/control/#connected) | Yes |
| `ControlEvent.DISCONNECTED` | `disconnected` | `{ reason, error? }` | [Control](/events/control/#disconnected) | Yes |
| `ControlEvent.ERROR` | `error` | `{ info, exception }` | [Control](/events/control/#error) | Yes |
| `ControlEvent.RAW_DATA` | `rawData` | `LiveChatResponse` | [Control](/events/control/#raw-data) | Yes |
| `ControlEvent.CHAT_ACTION` | `chatAction` | `ChatAction` | [Control](/events/control/#chat-action) | Yes |

## What "observed" means

"Yes" marks an event that arrived from a real stream when this version was written: 32 live streams were read for 40 seconds each on 2026-12-09, and the fields documented for those events are taken from what came back.

"No" marks an event that did not occur in that sample. Its dispatch is covered by unit tests, and its documented fields follow the shapes YouTube's web client is known to use, but neither has been checked against a live stream by this project. Read those payloads defensively, and log one before relying on a field.

`ChatEvent.STREAM_END` is a special case: it is inferred from a chat response that has no token for the next request. No stream ended during the sample.

## Events without a name

YouTube sends more kinds of chat action than have an event here. Every action, named or not, is emitted as `ControlEvent.CHAT_ACTION` first. Actions seen in the sample with no event of their own:

| Action key | What it appears to be |
| --- | --- |
| `addChatItemAction` with `liveChatPlaceholderItemRenderer` | A placeholder for a message that is held back, later replaced or removed. |
| `liveChatReportModerationStateCommand` | A moderation state signal with an empty body. |
| `showCreatorGoalTickerChipCommand` | A Super Chat goal chip for the bar above the chat. |
| `elementsCommand` | An internal UI state update. |

See [chat action](/events/control/#chat-action) for how to handle them.
