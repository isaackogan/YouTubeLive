---
title: Paid events
description: Handle Super Chats, Super Stickers, memberships, gift memberships, and gifts.
sidebar:
  order: 2
---

Money reaches a YouTube stream in five ways, each with its own event. See [monetization events](/events/monetization/) for the field reference.

| What the viewer did | Event |
| --- | --- |
| Paid to highlight a message | `ChatEvent.SUPER_CHAT` |
| Paid for a sticker | `ChatEvent.SUPER_STICKER` |
| Became a member, or posted a membership milestone | `ChatEvent.MEMBERSHIP` |
| Bought memberships for other viewers | `ChatEvent.MEMBERSHIP_GIFT`, then one `ChatEvent.MEMBERSHIP_GIFT_REDEMPTION` per recipient |
| Sent a gift | `ChatEvent.GIFT` |

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.SUPER_CHAT, (message) => {
    const amount = message.purchaseAmountText?.simpleText;
    console.log(`${message.authorName?.simpleText} sent ${amount}: ${getMessageText(message.message)}`);
});

connection.on(ChatEvent.SUPER_STICKER, (message) => {
    console.log(`${message.authorName?.simpleText} sent a ${message.purchaseAmountText?.simpleText} sticker`);
});

connection.on(ChatEvent.MEMBERSHIP, (message) => {
    const milestone = getMessageText(message.headerPrimaryText);
    console.log(`${message.authorName?.simpleText}: ${milestone || getMessageText(message.headerSubtext)}`);
});

connection.on(ChatEvent.MEMBERSHIP_GIFT, (message) => {
    const header = message.header?.liveChatSponsorshipsHeaderRenderer;
    console.log(`${header?.authorName?.simpleText}: ${getMessageText(header?.primaryText)}`);
});

connection.on(ChatEvent.GIFT, (message) => {
    console.log(message.giftImageA11yLabel ?? `${message.authorName?.content} ${message.text?.content}`);
});

await connection.connect();
```

## Amounts are display text

`purchaseAmountText.simpleText` is the amount as YouTube shows it, in the currency the viewer paid in: `$5.00`, `₹100.00`, `R$10.00`. There is no numeric amount or currency code on the object. Treat the string as a label. If you need a number, parse it knowing that the currency symbol, its position, and the separators vary, and that one stream receives many currencies.

## Count a Super Chat once

A Super Chat arrives as a chat item, which fires `ChatEvent.SUPER_CHAT`. YouTube also pins it to the bar above the chat, which fires `ChatEvent.TICKER` with the same message nested inside. Total from `ChatEvent.SUPER_CHAT` and ignore the ticker, or you will count each one twice.

The same holds for memberships and gift memberships, which have ticker items too.

## New members and milestones

`ChatEvent.MEMBERSHIP` covers two things:

- A new member: `headerSubtext` holds the welcome line, and there is no `headerPrimaryText` or `message`.
- A milestone: `headerPrimaryText` holds the length (for example "Member for 6 months"), `headerSubtext` the membership level, and `message` the member's own text.

## Gift memberships

A purchase fires `ChatEvent.MEMBERSHIP_GIFT` once. Its text, in `header.liveChatSponsorshipsHeaderRenderer.primaryText`, states the count: "Sent 50 gift memberships". Each viewer who receives one then produces a `ChatEvent.MEMBERSHIP_GIFT_REDEMPTION`. Count revenue from the purchase, not from the redemptions.

## Gifts

Gifts are paid animations that viewers buy with YouTube's Jewels. `ChatEvent.GIFT` passes a `GiftMessage`, which uses a newer shape than the other chat items: its text is under `content`, not `simpleText` or runs.

| Field | Example |
| --- | --- |
| `authorName.content` | `@viewer` |
| `text.content` | `sent Samosa` |
| `giftImageA11yLabel` | `@viewer sent a gift, Samosa` |

The object does not state the gift's price.

## What has been observed

Super Chats, new-member messages, and gifts were seen arriving from real streams when this version was written, and their fields above are taken from those. Super Stickers, milestone messages, and gift-membership purchases and redemptions as chat items did not occur in that sample; their fields follow the shapes YouTube's web client is known to use. A gift-membership purchase was seen nested inside a ticker item, with the header fields described above.
