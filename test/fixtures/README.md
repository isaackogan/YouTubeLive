# Fixtures

Cut down from real YouTube responses captured on 2026-12-09, so the parsers are tested against the
shapes YouTube actually sends.

| File | Cut from |
|------|----------|
| `live-page.html` | `https://www.youtube.com/@LofiGirl/live` while on air: the watch page of the current stream |
| `offline-channel-page.html` | `https://www.youtube.com/@MrBeast/live` while not on air: the plain channel page |
| `chat-initial.json` | The first `live_chat/get_live_chat` response for that stream (recent history, feed menu) |
| `chat-next.json` | The response to the token the first one returned |

Each page keeps only its three data blobs (`ytcfg`, `ytInitialPlayerResponse`, `ytInitialData`), and
each blob only the fields the library reads. Viewer names, channel IDs, photos and message text are
replaced, and so are the visitor token, IP address and web API key YouTube writes into the page.
