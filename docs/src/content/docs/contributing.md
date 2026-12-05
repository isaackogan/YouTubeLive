---
title: Contributing to the docs
description: Build, validate, and maintain the documentation with the library source.
---

## Run locally

The documentation is a private Starlight project under `docs/`. Its dependencies and lockfile are separate from the library's. Building the docs requires Node.js 22.22 or newer; the package's own Node.js requirement is unchanged.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --dir docs install --frozen-lockfile
pnpm --dir docs dev
```

The first command installs the library dependencies needed to resolve its source. The second installs the site tooling.

```sh
pnpm --dir docs check
pnpm --dir docs build
```

The content check verifies that every event, chat item, connection option, route, public client member, error class, and environment variable in the source is documented, then type-checks the TypeScript snippets in the authored pages and in the repository README against the current source. A production build also generates the API pages and validates internal links with Starlight Links Validator.

## Where to edit

- Write guides and event explanations in `docs/src/content/docs/`.
- Edit public API comments at the source declaration, so the generated reference pages and editor hints agree.
- `api/` inside the content directory is generated and ignored by Git. Do not hand-edit or commit it.

The event catalog and the grouped event references are authored Markdown. When adding or renaming an event, update its enum name, listener string, payload type, and explanation. The coverage check catches omissions; it cannot verify what a sentence claims.

## Verify behavior

Read the implementation and its tests before describing behavior. Type definitions establish which fields are typed; the dispatch code in `src/lib/client/index.ts` establishes which event is emitted.

YouTube's payloads are not documented by YouTube. When describing a field, say whether it was seen in a real response or is taken from the web client's known shape, as the event pages do. To see what a stream actually sends, run the live tests or listen to `ControlEvent.CHAT_ACTION` on a busy stream and log each kind once.

Use short, complete TypeScript examples in `ts` or `typescript` code fences. Each is compiled as a separate module against the current source, so it must declare what it uses; none is executed. Shell commands use `sh` fences. An example that intentionally shows an old API uses a `js` fence and says so.

Use sanitized data in examples and fixtures: replace viewer names, channel IDs, and avatars, and never paste a visitor token, cookie, or IP address from a real response.

## Deployment

The documentation workflow validates pull requests and uploads the static site as a review artifact. Pushes to `master` also deploy the site to Cloudflare Workers at `https://ytlc.docs.isaackogan.com/` when the repository has the Cloudflare secrets. See [Cloudflare Workers hosting](/hosting/) for the Worker configuration, the secrets, and how to deploy from a checkout.

`DOCS_SITE` sets the public origin and defaults to the custom domain. `DOCS_BASE` sets the deployment subpath and defaults to `/`. Neither needs to be set for a normal build.
