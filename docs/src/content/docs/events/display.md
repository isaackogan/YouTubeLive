---
title: Display
description: Banners, the ticker bar, and poll updates.
sidebar:
  order: 5
---

These events describe what YouTube's chat window pins around the message list. Their payloads are large and written for a UI, so only the outline is typed.

## Banner

`ChatEvent.BANNER` (`banner`) fires when something is pinned to the top of the chat, `addBannerToLiveChatCommand`. The payload is the command object.

| Field | Value |
| --- | --- |
| `bannerRenderer.liveChatBannerRenderer.header` | The banner's title row. Its `liveChatBannerHeaderRenderer.icon.iconType` says what kind of banner it is. |
| `bannerRenderer.liveChatBannerRenderer.contents` | The pinned thing: a `pollRenderer`, or a chat item such as a `liveChatTextMessageRenderer` for a pinned message. |

Observed for a poll, shortened:

```json
{
  "bannerRenderer": {
    "liveChatBannerRenderer": {
      "header": { "liveChatBannerHeaderRenderer": { "icon": { "iconType": "POLL" }, "text": { "runs": [{ "text": "Poll" }] } } },
      "contents": { "pollRenderer": { "choices": [{ "text": { "runs": [{ "text": "Arsenal" }] } }, { "text": { "runs": [{ "text": "Draw" }] } }] } }
    }
  }
}
```

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.BANNER, (banner) => {
    const contents = banner.bannerRenderer?.liveChatBannerRenderer?.contents;

    if (contents?.pollRenderer) {
        const choices = contents.pollRenderer.choices.map((choice: any) => getMessageText(choice.text));
        console.log('Poll started:', choices.join(' / '));
    } else if (contents?.liveChatTextMessageRenderer) {
        console.log('Pinned:', getMessageText(contents.liveChatTextMessageRenderer.message));
    }
});
```

Only poll banners were observed. The pinned-message branch follows the web client's known shape.

## Ticker

`ChatEvent.TICKER` (`ticker`) fires when an item is added to the bar above the chat, `addLiveChatTickerItemAction`. The payload is the action object, with the item under `item`.

| `item` key | Stands for |
| --- | --- |
| `liveChatTickerPaidMessageItemRenderer` | A Super Chat. |
| `liveChatTickerSponsorItemRenderer` | A membership or a gift-membership purchase. |
| `liveChatTickerPaidStickerItemRenderer` | A Super Sticker. |

The first two were observed. Each ticker item carries `durationSec`, how long it stays pinned, and the full chat item it stands for under `showItemEndpoint.showLiveChatItemEndpoint.renderer`.

A ticker repeats an event that already arrived as a chat item. Do not total paid events from tickers; see [count a Super Chat once](/guides/paid-events/#count-a-super-chat-once).

## Poll update

`ChatEvent.POLL_UPDATE` (`pollUpdate`) fires as votes come in on a running poll, `updateLiveChatPollAction`. The payload is a `PollUpdate`.

| Field | Value |
| --- | --- |
| `pollToUpdate.pollRenderer.liveChatPollId` | The poll's ID, the same across its updates. |
| `pollToUpdate.pollRenderer.header.pollHeaderRenderer.pollQuestion` | The question as runs. |
| `pollToUpdate.pollRenderer.choices[].text` | The choice as runs. |
| `pollToUpdate.pollRenderer.choices[].voteRatio` | The share of votes, from 0 to 1. |
| `pollToUpdate.pollRenderer.choices[].votePercentage.simpleText` | The share as displayed: `31%`. |

```ts
import { ChatEvent, getMessageText, YouTubeLiveConnection } from 'youtube-live';

const connection = new YouTubeLiveConnection('@LofiGirl');

connection.on(ChatEvent.POLL_UPDATE, (update) => {
    for (const choice of update.pollToUpdate?.pollRenderer?.choices ?? []) {
        console.log(`${getMessageText(choice.text)}: ${choice.votePercentage?.simpleText}`);
    }
});
```

A poll starts with a `ChatEvent.BANNER` holding the choices and then sends updates. The updates give shares, not vote counts. No event of its own marks a poll's end.
