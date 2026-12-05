---
title: Environment variables
description: Environment variables read by the library and by its test suite.
sidebar:
  order: 2
---

## Read by the library

| Variable | Default | Effect |
| --- | --- | --- |
| `YOUTUBE_CLIENT_TIMEOUT` | `10000` | Request timeout in milliseconds for every HTTP request, read when a connection is constructed. `webClientOptions.timeout` overrides it for one connection. |

The library reads no credentials from the environment, because it uses none.

## Read by the test suite

These only matter when running the repository's tests.

| Variable | Default | Effect |
| --- | --- | --- |
| `YOUTUBE_LIVE_TESTS` | Unset | Set to any value to run the tests under `test/live`, which call YouTube. `pnpm test:live` sets it. |
| `YOUTUBE_LIVE_CHANNEL` | `@LofiGirl` | A channel that is on air, for the live tests to connect to. |
| `YOUTUBE_OFFLINE_CHANNEL` | `@MrBeast` | A channel that exists and is not broadcasting. The test that uses it skips itself when the channel turns out to be live. |

The test setup loads a `.env` file from the repository root, so the three can be kept there.
