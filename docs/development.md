# Developing Atoll

Atoll is a React app served by a Worker, with one Durable Object per room holding its WebSockets,
presence, typing state and messages. This is how its code is laid out, how to run it on your machine,
and how it's tested. The [self-hosting guide](self-hosting.md) covers deploying it, and
[`AGENTS.md`](../AGENTS.md) the conventions changes follow.

## Layout

| Path | Package | What |
|---|---|---|
| `apps/web` | `@atoll/web` | React + Vite + Tailwind CSS v4 + shadcn/ui. The workspace UI. |
| `apps/worker` | `@atoll/worker` | The Worker (`/api/*`, `/up`, the app's pages with their security headers and error pages, the web app manifest, static assets) and the `ChatRoom`, `Workspace`, `SearchIndex`, `PasswordHasher`, `Unfurler`, `AppConnector` and `OutsideAi` Durable Objects. |
| `apps/desktop` | `atoll-desktop` | The desktop app for Mac, Windows and Linux: Electron around each Atoll site's own web app. It installs, builds and is tested on its own, outside the workspace, so installing Atoll never downloads Electron ([`apps/desktop/README.md`](../apps/desktop/README.md)). |
| `packages/protocol` | `@atoll/protocol` | WebSocket frame types and validation shared by both, and the addresses of the app's pages. |
| `packages/richtext` | `@atoll/richtext` | Message bodies: sanitizing, plain text, mentions and emoji-only bodies, golden-tested against a corpus of recorded outputs. |

```
browser ──HTTP──▶ Worker ──▶ static assets (apps/web/dist)
   │                ├─────▶ Workspace Durable Object (one: the account, people, sessions, rooms, memberships,
   │                │        each tab's workspace socket, and the outbox that closes sockets in every room
   │                │        when access ends)
   │                ├─────▶ SearchIndex Durable Object (one: every message's plain text in an FTS5 table,
   │                │        in its own SQLite storage, which each room sends its changes)
   │                │
   └──WebSocket─────┴──▶ ChatRoom Durable Object (one per room, by id)
                            ├─ sockets, presence, typing (hibernation API)
                            └─ messages + boosts ─▶ DO SQLite (default) or D1
```

## Getting started

Requires Node 22.22.2+, 24.15+ or 26+ (jsdom's supported versions) and pnpm 10.

```sh
pnpm install
pnpm build          # once: wrangler dev serves the app's files from apps/web/dist
pnpm dev            # wrangler dev on :8787 and Vite on :5173 (proxies /api)
```

`pnpm dev` sets a `SESSION_SECRET` for your machine and lets anyone sign in with just a name. The
optional settings, such as push notifications' keys, go in a `.dev.vars` beside `wrangler.jsonc`:
`.dev.vars.example` lists them.

Open http://localhost:5173 and set up Atoll: the first visitor creates the workspace's administrator
and its rooms, general and random. Then open a second browser, pick a name, and chat with yourself.
On localhost setup is open to whoever's there; a deployed Worker takes its setup password, or the
setup link its deploy prints ([Deploying](self-hosting.md#deploying)).

Or, before setting it up, run `pnpm seed` to have a made-up team set it up and fill its rooms and DMs
with conversations that use everything a message can: threads, quotes, mentions, reactions, pictures,
files, link previews and bots. It prints how to sign in as each of them (`apps/worker/scripts/seed.ts` says more).

```sh
pnpm typecheck
pnpm test           # unit tests; worker tests run in workerd, once per storage backend
pnpm build
```

## Storage

Where messages live, each room's Durable Object SQLite or one D1 database, is a deploy's choice:
[Storage](self-hosting.md#storage-durable-object-sqlite-or-d1) in the self-hosting guide says how
each works, and [`docs/database.md`](database.md) describes the schema.

## Browser tests

`e2e/` drives the production build in Chromium, and in Safari's engine, WebKit, against
`wrangler dev` on :8788 with its own state in `e2e/.wrangler`. Every suite shares `e2e/playwright.config.ts` and `e2e/fixtures.ts`
(sign in, an isolated room, other participants over a real WebSocket); each adds its projects
from `e2e/projects/` and its specs under `e2e/tests/<suite>/`. The fixtures have Playwright send a
test's request again, once, should its connection be reset: `wrangler dev` closes a connection that
has been idle for five seconds, and a request sent at that moment, on one Playwright kept open, is
lost before the server reads it.

```sh
pnpm --filter @atoll/e2e exec playwright install chromium   # once
pnpm test:e2e       # every suite
pnpm test:features  # just the feature-by-feature suite, on a desktop browser
pnpm test:mobile    # just the phones
pnpm screenshots    # remakes the phone screenshots

pnpm --filter @atoll/e2e exec playwright install webkit   # once
E2E_BROWSER=webkit pnpm test:e2e   # the first run, the features and two iPhones, in WebKit
```

`E2E_BROWSER=webkit` swaps the projects for those in `e2e/projects/webkit.ts`, under the same
names, so `E2E_BROWSER=webkit pnpm test:features` runs just the features. Every browser on an iPhone
or iPad is WebKit, as an iPhone app of Atoll's would be, and CI runs these beside the Chromium ones.
WebKit can't be told about a notch, so its iPhones report no safe-area insets, and the few tests
that drive Chromium's DevTools run in Chromium alone. Playwright can't hand WebKit a 304, so a route
that changes the server's answer goes through `answerChanged` in `e2e/fixtures.ts`, which asks the
server for the whole answer. WebKit can let go of what a script sets on an object such as
`navigator.mediaDevices` once nothing else holds it, handing the page a fresh one, so a stand-in for
part of the browser goes on its prototype. WebKit on Linux names a download with an underscore for
each space, which `downloadName` reads past, and Playwright's WebKit sends no click after a tap whose
pointerdown the page cancelled, as the emoji picker's emoji do, though Safari on an iPhone does.
WebKit's phones have no mouse wheel, nor notifications and push, which Safari on an iPhone has only
for Atoll on the Home Screen, and a page has WebKit's camera and microphone only once it's granted
them. On a Mac, WebKit's Tab skips links and buttons unless Option is held, and a click focuses
neither, as in Safari, End and Home scroll rather than move the cursor, and its iPhones draw a
`<select>` 23px tall, too small a target for the phones' audit, so the tests that press those keys,
expect a clicked link to have focus, or show a select on a phone fail there; CI runs WebKit on Linux,
where they pass.

Before the other suites start, the `first-run` project sets up the test server through the Set up
Atoll page, as its first visitor would. The `workspace-settings` suites, which change the whole
workspace, get a second server, over HTTPS, which the same first run sets up. Their browsers have a
made-up microphone, camera and screen to share, for the huddles spec, whose stand-in for Cloudflare's
Realtime SFU (`e2e/tests/workspace-settings/fake-sfu.ts`) passes what each browser says and shows on
to the others through a page of its own, so a huddle there is heard and seen for real, each camera
in whichever of its sizes the room asks for. It answers for Cloudflare's TURN service too, with
servers at an address where nothing listens, so the spec sees which servers each tab's connections
go by, and nothing is relayed.

The features suite (`e2e/tests/features/`) has a spec per area of the app. Each test gets rooms of
its own, and `members.signIn` opens a browser per person, so tests can chat, react and watch
each other type without seeing another test's messages.

The mobile suite (`e2e/tests/mobile/`) emulates seven phones, from a 320px iPhone SE to an iPhone
17 Pro Max on its side, with their notches, home indicators and on-screen keyboards. On every
screen it checks that nothing overflows sideways or sits under the notch, that every control is a
44px tap target, and that text fields are 16px so iOS doesn't zoom in on focus. Where a browser is
already installed, point Playwright at it with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chrome`.

The screenshots suite (`e2e/tests/screenshots/`) makes pictures of a few people chatting, on a phone.
The web app manifest doesn't list them, since each workspace has its own name and logo.
`pnpm screenshots` saves them over `apps/web/public/screenshots/`, and every other run with the test's
results, so they keep working.

## Releasing

Atoll's version is `version` in `apps/worker/package.json`, which the Worker reports in its
`X-Version` header. A pull request that raises it is a release: once it's merged, the Release
workflow (`.github/workflows/release.yml`), run by hand from the Actions tab, tags the commit
`v<version>` and publishes the release, with notes listing the pull requests merged since the last,
and every copy's Update Atoll workflow offers it within a week
([Updating](self-hosting.md#updating)), as General settings tells their administrators, going by
GitHub's latest release. Copies move from release to release, never to `main` between them, and may
skip any number of releases or go back one, so:

- A released migration never changes, a beta's included, since copies that update have applied it
  already: CI fails a pull request that changes one. A schema change goes in a new migration.
- A migration adds to the tables rather than takes away, so the release before still runs on what it
  leaves: drop a column or table a release after the code stops using it.
- `.github/workflows/update-atoll.yml` stays thin, since an update can't change a copy's
  workflows: change `apps/worker/scripts/update-atoll.ts`, which updates bring, instead, and add to
  the workflow only what a copy with the one before can do without, as the box for a beta is. Its copy
  beside that script, which the deploy and General's release card offer copies without the
  workflow, as Deploy to Cloudflare's are, is the same file, as CI checks. The tests read that
  copy, never `.github`, since a copy's `.github` keeps its own workflow, or none, and a copy's
  owner may run them.
- Atoll's other workflows run only in its own repository (CI on pushes to `main` and pull requests,
  with its browser tests only when run by hand, and Performance by hand), and `pnpm run deploy`
  stays the deploy command, which every copy's Workers Builds runs.

A beta of the next release, for trying it before it's out, is a pull request that sets the version
to that release's with `-beta.1`, such as `0.5.0-beta.1`, then `-beta.2` and so on. The Release
workflow publishes it as a pre-release, "Atoll 0.5.0 beta 1", whose notes start with a Deploy to
Cloudflare button for it and list what's changed since the release or beta before, and no copy is
offered it unless it asks for one, or runs an earlier beta ([Betas](self-hosting.md#betas)). The
tests that name the release expect it named "0.5 beta 1". The release itself then sets `0.5.0`, and
its notes list what's changed since the release before, as the copies it's offered come from there.
Atoll's version is a release's or a beta's, which the Release workflow checks, since copies tell
them apart by their tags and know no other kind.

The desktop app (`apps/desktop`) isn't part of Atoll's releases. It has a version of its own: label
a pull request that changes it alone `desktop`, which keeps it out of Atoll's release notes.
[Its README](../apps/desktop/README.md) says how it's built and packaged. It's never released on
this repository's Releases page, nor are its builds attached to one of Atoll's: General settings
takes the latest release there for Atoll's, and GitHub makes a newly published release the latest.
Its tags, once it has releases, are named like `desktop/v1.0.0`, which no `v*` pattern matches.

## Performance

`pnpm perf` load-tests the Worker under `wrangler dev` on both storage backends (latency,
throughput, fan-out, room size, history paging, search, huddles) and measures how the web app loads
and renders a busy room. `perf/README.md` explains the scenarios and how to compare two runs; the numbers the
suite started with are in `perf/baseline/report.md`.
