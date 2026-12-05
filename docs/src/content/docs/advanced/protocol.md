---
title: How it works
description: The YouTube pages and internal API the library reads, and what it depends on.
sidebar:
  order: 1
---

The library reads two things: an HTML page, and one endpoint of InnerTube, the internal JSON API behind YouTube's web client. Both are undocumented and can change.

## The live page

`https://www.youtube.com/@handle/live` answers in one of three ways:

| The channel | YouTube answers with |
| --- | --- |
| Is on air | The watch page of its current stream |
| Has a stream scheduled | The watch page of that stream |
| Neither | The plain channel page |
| Does not exist | HTTP 404 |

The same works for `/channel/UC…/live`, `/c/name/live`, and `/user/name/live`. A specific video is read from `/watch?v=…`.

Each page embeds three JSON objects in script tags:

| Object | What the library takes from it |
| --- | --- |
| `ytcfg` | The InnerTube API key, client version, and request context, including a visitor token. |
| `ytInitialPlayerResponse` | `videoDetails` (video ID, title, channel, `isLive`, `isUpcoming`), the playability status, and the broadcast's start time. Absent on a channel page. |
| `ytInitialData` | The viewer count, the chat's opening token, and on a channel page the channel's ID and name. |

A stream is treated as live when `videoDetails.isLive` is `true` and the broadcast details do not say `isLiveNow: false`.

The objects are located by the script text that precedes them, such as `var ytInitialData = `, and read by matching braces. Those markers are in `PageParserConfig` and can be changed at runtime if YouTube rewords them.

## The chat endpoint

`POST https://www.youtube.com/youtubei/v1/live_chat/get_live_chat` takes a JSON body with two fields:

| Field | Value |
| --- | --- |
| `context` | The request context from the page's `ytcfg`. |
| `continuation` | A token. |

The response holds the chat actions since the token was issued and a token for the next request. That is the whole protocol: send a token, get a batch and the next token.

The first token is on the watch page, under the chat panel's `liveChatRenderer`. It opens YouTube's default feed, "Top chat". The response to it contains the chat's recent messages and, in the chat header's feed menu, tokens that reopen the chat on "Top chat" or "Live chat". The library uses the second of those for `chatMode: 'live'`.

The watch page has a feed menu of its own with tokens in it. Those are stubs: the endpoint answers them with HTTP 400. Only the tokens from a chat response work.

Tokens appear URL-encoded in places (`%3D` for `=`). The library decodes them before sending.

## Continuations

The next token arrives wrapped in an object whose name says how YouTube's own client should use it:

| Wrapper | Meaning for the web client |
| --- | --- |
| `invalidationContinuationData` | Wait for a push notification, or ask again after `timeoutMs`. Seen on every live response in testing, with `timeoutMs` of 10000. |
| `timedContinuationData` | Ask again after `timeoutMs`. |
| `reloadContinuationData` | Reload the chat with this token. |

The library reads the token and `timeoutMs` from whichever wrapper is present. It does not subscribe to push notifications, which is why it polls on its own interval and why messages arrive up to one interval late.

When a response has no continuation, YouTube has closed the chat. The library reports that as the end of the stream.

## Reactions

Emoji reactions are not chat actions. They come in the same response under `frameworkUpdates.entityBatchUpdate.mutations`, as an `emojiFountainDataEntity` holding a few one-second buckets.

## What can break

| If YouTube changes | The symptom | Where to adjust |
| --- | --- | --- |
| The script text before a JSON object | `InvalidResponseError` naming `ytInitialData` or `ytInitialPlayerResponse` | `PageParserConfig` |
| The path of a field the parser reads | A `LiveInfo` field is `null`, or a live channel reads as offline | Replace `RouteConfig.fetchLivePage`; the raw objects are on `LiveInfo` |
| The chat endpoint's path | Chat requests fail with HTTP 404 | `LiveChatRouteConfig.path` |
| The name of a chat item | Its event stops firing; `ControlEvent.CHAT_ACTION` still carries it | Handle it from `ControlEvent.CHAT_ACTION` |
| Requiring a signed or attested request | Chat requests fail with HTTP 400 or 403 | Replace `RouteConfig.fetchLiveChat` |

See [routes](/advanced/routes/) for replacing a route.

## What the library does not do

- It does not log in, send chat messages, or act on behalf of an account.
- It does not read a finished stream's chat replay. A watch page's chat panel marked as a replay is treated as having no live chat.
- It does not read members-only chats, which need a member's session.
- It does not download or inspect the video.
