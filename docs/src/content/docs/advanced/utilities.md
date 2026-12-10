---
title: Utilities
description: Exported helpers for chat payloads, channel arguments, and page parsing.
sidebar:
  order: 5
---

These are exported from the package root alongside the connection.

## Chat payloads

| Function | Returns |
| --- | --- |
| `getMessageText(message)` | The plain text of a runs object. Standard emoji become their character, custom emoji their shortcut. Returns `''` for a missing message. |
| `getAuthorRoles(badges)` | `{ isOwner, isModerator, isVerified, isMember }` from a chat item's `authorBadges`. |
| `getTimestampDate(timestampUsec)` | A `Date` from a microsecond timestamp string, or `null`. |

```ts
import { getAuthorRoles, getMessageText, getTimestampDate } from 'youtube-live';

console.log(getMessageText({ runs: [{ text: 'hi ' }, { emoji: { emojiId: '🎄' } }] }));
console.log(getAuthorRoles([{ liveChatAuthorBadgeRenderer: { icon: { iconType: 'MODERATOR' } } }]).isModerator);
console.log(getTimestampDate('1796865103151587')?.toISOString());
```

`getMessageText` accepts any object with `runs` or `simpleText`, so it also reads `headerSubtext`, `purchaseAmountText`, poll choices, and banner text.

## Channel arguments

| Function | Returns |
| --- | --- |
| `validateAndNormalizeChannel(input)` | `{ kind, value }` for a handle, channel ID, or URL. Throws `InvalidChannelError` otherwise. |
| `getLivePagePath(target)` | The path of a channel target's live page, such as `@LofiGirl/live`. Throws for a video target. |
| `isVideoId(value)` | Whether a string has the form of a video ID. |

```ts
import { getLivePagePath, validateAndNormalizeChannel } from 'youtube-live';

const target = validateAndNormalizeChannel('https://www.youtube.com/@LofiGirl/streams');
console.log(target, getLivePagePath(target));
```

## Page parsing

| Function | Returns |
| --- | --- |
| `parseLivePage(html)` | A `LiveInfo` from a live page or watch page. Never throws; fields it cannot find are `null`. |
| `extractYtcfg(html)` | The page's `ytcfg`, merged from every `ytcfg.set({…})` call. |
| `extractInitialData(html)` | The page's `ytInitialData`, or `null`. |
| `extractInitialPlayerResponse(html)` | The page's `ytInitialPlayerResponse`, or `null`. |
| `extractJsonObjectAfter(html, markers)` | The JSON object right after the first marker found. |
| `extractJsonObjectAt(text, fromIndex)` | The JSON object starting at the first `{` at or after an index. |
| `normalizeContinuationToken(token)` | A token with its URL-encoding removed. |

Use these to parse a page you fetched some other way, for example from a headless browser or a cache:

```ts
import { parseLivePage } from 'youtube-live';

const response = await fetch('https://www.youtube.com/@LofiGirl/live', {
    headers: { 'Accept-Language': 'en-US', Cookie: 'SOCS=CAI' }
});

const liveInfo = parseLivePage(await response.text());
console.log(liveInfo.isLive, liveInfo.videoId);
```

## Chat responses

| Function | Returns |
| --- | --- |
| `readChatContinuation(raw)` | `{ kind, token, timeoutMs }` from a raw chat response, or `null`. |
| `readChatFeeds(raw)` | `{ top, live }` tokens from a raw chat response's feed menu, or `null`. |
| `readReactionUpdates(raw)` | The reaction entities in a raw chat response. |

`fetchLiveChatRoute` applies all three; they are exported for reading recorded responses.

## Event maps

`ChatItemEventMap` and `ChatActionEventMap` are the tables the connection sorts by: the first maps a chat item's renderer name to a `ChatEvent`, the second maps other action names. They are plain objects, useful for building your own dispatcher over recorded data.

## Version

`VERSION` is the package version as a string.
