# Atoll

Self-hosted team chat that runs entirely on your own Cloudflare account: rooms, threads, DMs,
huddles, files and search, in a React web app you can install on phones and computers.

![Atoll's Launch room: the sidebar, a mention, a link preview and reactions, with a thread open beside the room](docs/screenshots/hero.png)

<sub>The people and conversations in the screenshots are made up: `pnpm seed` creates them.</sub>

## Features

- **Conversations:** open and private rooms, direct and group messages, threads, mentions, quotes,
  reactions, edits, scheduled messages, typing and presence.
- **Writing:** rich text, highlighted code blocks, / commands, drafts, audio and video clips.
- **Files:** uploads to R2, with pictures, video and audio shown in the conversation.
- **Search:** full-text search over rooms and DMs, with filters, including Chinese, Japanese and
  Korean text.
- **Huddles:** voice, camera and screen sharing over Cloudflare's Realtime SFU (optional).
- **Bots:** [Slack-compatible incoming webhooks](docs/slack-webhooks.md), with Block Kit cards,
  buttons that act and bots that reply.
- **AI (optional):** custom agents, through Cloudflare AI Gateway or Workers AI, with
  MCP servers as their tools.
- **Access:** invitations, join link, email domain, open sign-up, OpenID Connect single sign-on and
  Memberful.
- **Apps:** installable web app with push notifications, and a separate
  [Electron desktop app](apps/desktop/README.md).
- **Administration:** roles, reports, blocked words, bans, your own name, logo and styles, and a
  [restricted mode](docs/restricted-mode.md) for invite-only deployments.

| Dark mode, with a bot's card | On a phone |
| --- | --- |
| ![The Engineering room in dark mode, with a deploy bot's card and a CSV shown in its message](docs/screenshots/dark.png) | ![A room and the conversations drawer on a phone](docs/screenshots/phones.png) |

## Tech stack

| Part | Built with |
| --- | --- |
| Web app | TypeScript, React, Vite, Tailwind CSS, shadcn/ui |
| Backend | Cloudflare Workers and Durable Objects (WebSocket hibernation) |
| Data | Durable Object SQLite (default) or D1, FTS5 for search, R2 for files |
| Desktop | Electron |
| Tests | Vitest (including inside `workerd`), Playwright |
| Tooling | pnpm workspaces, Wrangler |

## Architecture

```mermaid
flowchart LR
  Browser["Browser, installed web app or desktop app"]
  Worker["Worker: API, pages, headers"]
  Assets["Static assets: React app"]
  Workspace["Workspace Durable Object: accounts, people, sessions, rooms, memberships"]
  Room["ChatRoom Durable Object, one per room: sockets, presence, messages"]
  Search["SearchIndex Durable Object: FTS5"]
  Helpers["Short-lived Durable Objects: PasswordHasher, Unfurler, AppConnector, OutsideAi"]
  SQL[("DO SQLite or D1")]
  R2[("R2: files")]

  Browser -- HTTP --> Worker
  Browser <-- "WebSockets (through the Worker)" --> Room
  Browser <-- "WebSockets (through the Worker)" --> Workspace
  Worker --> Assets
  Worker --> Workspace
  Worker --> Room
  Worker --> Helpers
  Room <-- "events and revocations" --> Workspace
  Room -- "changed messages" --> Search
  Room --> SQL
  Workspace --> SQL
  Worker --> R2
  Room --> R2
```

Each room is its own Durable Object, so rooms don't wait on each other and quiet ones hibernate. One
`Workspace` object holds what rooms share and closes sockets when someone's access ends. The same
schema and queries run on Durable Object SQLite or D1, chosen by `STORAGE_BACKEND` in
[`wrangler.jsonc`](wrangler.jsonc). WebSocket frames are typed and validated in one shared package.
[`docs/database.md`](docs/database.md) explains the schema.

## Repository layout

| Path | What |
| --- | --- |
| `apps/web` | The React web app |
| `apps/worker` | The Worker, Durable Objects, migrations and scripts |
| `apps/desktop` | The Electron desktop app, installed and built on its own |
| `packages/protocol` | WebSocket frame types and validation |
| `packages/richtext` | Message body sanitizing and parsing |
| `e2e` | Playwright browser tests |
| `perf` | Load and rendering tests |
| `docs` | Guides |

## Run locally

With Node 22.22.2+, 24.15+ or 26+, and pnpm 10:

```sh
pnpm install
pnpm build   # once: wrangler dev serves the app's files from the build
pnpm dev     # http://localhost:5173
pnpm seed    # in a second terminal: a made-up team sets Atoll up and talks
```

`pnpm seed` prints how to sign in as each of the team. [Development](docs/development.md) has more.

## Testing

- **Unit tests** (Vitest) for the packages, the web app and the Worker. The Worker's run inside
  `workerd`, once per storage backend.
- **Browser tests** (Playwright) against `wrangler dev`: features on a desktop, emulated phones, and
  Safari's engine.
- **Performance tests** for latency, fan-out, search and rendering ([`perf/README.md`](perf/README.md)).

```sh
pnpm typecheck
pnpm test

pnpm --filter @atoll/e2e exec playwright install chromium   # once
pnpm test:e2e        # every browser suite
pnpm test:features   # features only
pnpm test:mobile     # phones only

pnpm perf --quick
```

## Deploy

```sh
pnpm exec wrangler login
pnpm build
pnpm run deploy      # not `pnpm deploy`, which is pnpm's own command
```

R2 has to be turned on for the account first. The deploy prints a setup link for a new Worker. The
[self-hosting guide](docs/self-hosting.md) covers domains, email, push, AI, huddles, updates and
costs, and [restricted deployments](docs/restricted-mode.md) the invite-only setup.

## License

MIT. See [LICENSE](LICENSE) for the copyright notices of the open-source code this project includes.
