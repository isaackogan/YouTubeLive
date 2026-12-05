---
title: Monetization
description: Super Chats, Super Stickers, memberships, gift memberships, and gifts.
sidebar:
  order: 3
---

See [paid events](/guides/paid-events/) for how to total these without counting twice.

## Super Chat

`ChatEvent.SUPER_CHAT` (`superChat`) fires for a paid, highlighted message, `liveChatPaidMessageRenderer`. The payload is a `SuperChatMessage`.

| Field | Value |
| --- | --- |
| `id`, `timestampUsec`, `authorName`, `authorExternalChannelId`, `authorPhoto` | As on a chat message. |
| `purchaseAmountText.simpleText` | The amount as displayed, with its currency: `₹100.00`. |
| `message` | The viewer's text as runs. Absent when they sent none. |
| `headerBackgroundColor`, `bodyBackgroundColor` | The highlight colors, as ARGB integers. The color reflects the amount's tier. |

Observed, shortened:

```json
{
  "id": "ChwKGkNMaW50WnpSeDVnREZZTGM1d01kU2VnZFlB",
  "timestampUsec": "1796864366573721",
  "authorName": { "simpleText": "@viewer" },
  "authorExternalChannelId": "UC0000000000000000000001",
  "purchaseAmountText": { "simpleText": "₹100.00" },
  "message": { "runs": [{ "text": "great stream" }] },
  "headerBackgroundColor": 4278239141,
  "bodyBackgroundColor": 4280150454
}
```

## Super Sticker

`ChatEvent.SUPER_STICKER` (`superSticker`) fires for a paid sticker, `liveChatPaidStickerRenderer`. The payload is a `SuperStickerMessage`.

| Field | Value |
| --- | --- |
| `id`, `timestampUsec`, `authorName`, `authorExternalChannelId`, `authorPhoto` | As on a chat message. |
| `purchaseAmountText.simpleText` | The amount as displayed. |
| `sticker.thumbnails` | The sticker image. |
| `sticker.accessibility.accessibilityData.label` | The sticker's description. |

Not observed in this project's sample; the fields follow the web client's known shape.

## Membership

`ChatEvent.MEMBERSHIP` (`membership`) fires for a new member and for a member's milestone message, both `liveChatMembershipItemRenderer`. The payload is a `MembershipMessage`.

| Field | New member | Milestone |
| --- | --- | --- |
| `headerSubtext` | The welcome line, for example "Welcome to Lofi Family!" | The membership level |
| `headerPrimaryText` | Absent | The length, for example "Member for 6 months" |
| `message` | Absent | The member's own text |
| `authorName`, `authorExternalChannelId`, `authorBadges` | The member | The member |

A new-member message was observed. The milestone column follows the web client's known shape.

## Membership gift

`ChatEvent.MEMBERSHIP_GIFT` (`membershipGift`) fires when a viewer buys memberships for others, `liveChatSponsorshipsGiftPurchaseAnnouncementRenderer`. The payload is a `MembershipGiftMessage`.

Unlike other items, the buyer's details sit under a header:

| Field | Value |
| --- | --- |
| `authorExternalChannelId` | The buyer's channel ID. |
| `header.liveChatSponsorshipsHeaderRenderer.authorName.simpleText` | The buyer's handle. |
| `header.liveChatSponsorshipsHeaderRenderer.primaryText` | Runs that read "Sent 50 (channel name) gift memberships". The count is one of the runs. |
| `header.liveChatSponsorshipsHeaderRenderer.authorBadges` | The buyer's badges. |

This item was observed nested in a ticker, with the fields above. It did not arrive as a chat item during the sample.

## Membership gift redemption

`ChatEvent.MEMBERSHIP_GIFT_REDEMPTION` (`membershipGiftRedemption`) fires once for each viewer who receives a gifted membership, `liveChatSponsorshipsGiftRedemptionAnnouncementRenderer`. The payload is a `MembershipGiftRedemptionMessage`.

| Field | Value |
| --- | --- |
| `authorName`, `authorExternalChannelId` | The recipient. |
| `message` | Runs that name who gave the gift. |

Not observed in this project's sample.

## Gift

`ChatEvent.GIFT` (`gift`) fires when a viewer sends a gift, a paid animation. YouTube's name for the item is `giftMessageViewModel`. The payload is a `GiftMessage`.

| Field | Value |
| --- | --- |
| `id` | The item ID. |
| `authorName.content` | The sender's handle. It can carry a trailing space. |
| `text.content` | What happened: `sent Samosa`. |
| `giftImageA11yLabel` | The whole event in a sentence: `@viewer sent a gift, Samosa`. |
| `giftImage` | The gift's image. |

Observed, shortened:

```json
{
  "id": "ChwKGkNKeTI2NlBNeDVnREZaNlVfd1FkLWdJQ2t3",
  "authorName": { "content": "@viewer " },
  "text": { "content": "sent Samosa" },
  "giftImageA11yLabel": "@viewer sent a gift, Samosa"
}
```

A gift has no `authorExternalChannelId`, no `timestampUsec`, and no price in the observed payloads. The sender can only be identified by handle.
