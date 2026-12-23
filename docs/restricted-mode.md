# Restricted deployments

For a small private workspace that should be invite-only and use no paid Cloudflare services, Atoll
has a restricted mode, turned on by `ATOLL_PILOT_LOCK="true"`, and a config template that goes with
it, [`wrangler.pilot.jsonc`](../wrangler.pilot.jsonc). [`wrangler.jsonc`](../wrangler.jsonc) stays
the standard config; the template is used only when named with `--config`.

This guide covers what the template and the mode change, what they leave to you, and how to set up,
recover and roll back such a deployment. For everything else, see the
[self-hosting guide](self-hosting.md).

## What the template changes

| Setting | `wrangler.jsonc` | `wrangler.pilot.jsonc` | Effect |
| --- | --- | --- | --- |
| `name` | `atoll` | `atoll-chat-pilot-placeholder` | A placeholder. Replace it in your private copy. |
| `workers_dev` | `true` | `false` | No public `*.workers.dev` address. With no routes either, a deploy answers at **no address**. |
| `preview_urls`, `previews` | `false`, `{}` | `false`, removed | No Preview URLs or Preview builds. |
| `r2_buckets` (`FILES`) | `atoll` bucket | removed | No R2. |
| `images` (`IMAGES`) | bound | removed | No Images. |
| `send_email` (`EMAIL`) | bound | removed | No Cloudflare email binding. |
| `d1_databases` | `atoll` | removed | No D1. The deploy script refuses `STORAGE_BACKEND=d1` without it. |
| `observability`, `logpush`, `upload_source_maps`, `send_metrics` | logs, traces and source maps on | all off | No Workers Logs, traces, Logpush, source maps or Wrangler metrics. |
| `vars.ATOLL_MODELS_URL` | unset | `""` | No daily fetch of the published models file. |
| `vars.ATOLL_PILOT_LOCK` | unset | `"true"` | Turns restricted mode on. |

`main`, the compatibility date and flags, the `assets` block, the Durable Object bindings and the
migration tags are the same in both. Keep them in step. No account ID, domain, contact address or
secret is in either file.

### What stops working

- **Files and photos.** Uploads answer 503 and file addresses 404. `/up` reports files as off.
- **Profile pictures, the uploaded workspace logo and the AI avatar.** Uploading them answers 503, and
  the web app manifest falls back to the built-in icon.
- **Bot file uploads.**
- **Email.** Copy invitation links and send them privately. There's no emailed password reset.

## Restricted mode

Implemented in [`pilot-lock.ts`](../apps/worker/src/pilot-lock.ts) and tested in
[`pilot-lock.test.ts`](../apps/worker/test/pilot-lock.test.ts). Only the exact string `"true"` turns
it on.

| Area | In restricted mode |
| --- | --- |
| Ways in | Only a copied, single-use invitation, good for 7 days. The join link, open sign-up, Email domain, Memberful and single sign-on read as off whatever is stored: their pages answer 404 and their API calls 403. Guest sign-in is off even with `ATOLL_GUEST_SIGN_IN`. |
| Email | No sender at all, Cloudflare or Resend. Saving a Resend key is refused. |
| R2 and Images | The Worker and rooms see neither binding, even if one is bound. The Workspace keeps `FILES` only to delete pictures. |
| Huddles | Saving SFU or TURN keys is refused, and stored keys are ignored. |
| AI Gateway and AI apps | Saving the AI Gateway token, changing the offered models and turning outside AI on are refused. What was stored before is ignored. |
| Turning things **off** | Still allowed. |
| Chat, push, invitations and the recovery script | Work as usual. |

Use it only for a fresh Worker with no existing data, keys or integrations, add no paid bindings or
provider keys, and keep it set on every version you deploy, rollback targets included.

## What the mode doesn't cover

These stay rules for whoever runs the deployment.

- **Outside calls.** Bots' webhooks and connected apps still call the addresses an administrator
  gives, and Turnstile keys can still be saved. Bot keys are bearer secrets: add no bot, webhook or
  app you don't need, and reset a bot's key when its holder changes.
- **Link previews.** The Worker still fetches pages people paste.
- **The release check.** An administrator's browser session can make the Worker ask GitHub for the
  latest release.
- **Push contact.** Without `VAPID_SUBJECT`, push services are told this project's address. Set your
  own `mailto:` or `https:` contact in your private copy.
- **`wrangler tail`.** `console.error` output still reaches anyone tailing the Worker, and it isn't
  proven free of sensitive values.
- **Billing.** Workers Paid, subscriptions, credits and payment methods are account settings no Worker
  code can see.
- **Administrators.** An administrator can make a sign-in link for anyone, other administrators
  included. Keep the number of administrators small.
- **Deploying without `--config`.** `pnpm run deploy` alone deploys the standard `wrangler.jsonc`:
  public address, R2, logs on and no restricted mode. The Deploy to Cloudflare button and Workers
  Builds read `wrangler.jsonc` too, so don't use them for a restricted deployment.

## Setting one up

1. Work in a private copy of the repository, since the config's paths are relative to the file. There,
   set the Worker's `name` to a new, unused one, set `vars.VAPID_SUBJECT`, and decide how it will be
   reached: `workers_dev: true` (public) or a route on your own domain. Never commit these values.
2. Unset provider keys in your shell. The deploy script uploads `MEMBERFUL_*`, `SSO_*`, `TURNSTILE_*`
   and `RESEND_API_KEY` from the environment with every deploy.
3. Set a long, random `ATOLL_SETUP_PASSWORD` in the deploy's environment. Without one, the deploy
   prints a setup link in the terminal instead.
4. Build and deploy:

   ```sh
   pnpm build
   pnpm run deploy --config wrangler.pilot.jsonc
   ```

5. Open `/first_run` at once, create the administrator, and check that `/first_run` now sends you home.
6. From a signed-out private window, check that the join link, sign-up and guest entry fail.
7. Invite people, one copied link each, over a private channel. Revoke links nobody used.

To try the mode on your computer first:

```sh
pnpm exec wrangler dev --config wrangler.pilot.jsonc --ip 127.0.0.1 --port 8790 \
  --persist-to .wrangler/pilot-state --var SESSION_SECRET:local-dev-only
```

## Secrets

The deploy script makes these if they're missing and never prints them, so nobody can back up the
ones it makes. If you need to, make your own and set them as Worker secrets before the first deploy.

| Secret | Losing or changing it |
| --- | --- |
| `SESSION_SECRET` | Signs everyone out, breaks sign-in links and invitations, and leaves sealed settings unreadable. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Every push subscription is lost, and everyone turns notifications on again. |

## Account recovery

With no email, there is no self-service password reset. Set `ATOLL_RECOVERY_TOKEN` on the Worker, run
`apps/worker/scripts/reset-password.ts`, and delete the secret, all in one sitting, as
[Resetting a password](self-hosting.md#resetting-a-password) says. While the token is set, whoever
has it can take over any account. Verify who is asking through a second channel first.

## Backup, restore and rollback

- The template stores messages in Durable Object SQLite, for which Atoll has **no export or restore
  feature**. A bad migration or deletion can lose history. If that isn't acceptable, don't use this
  setup.
- Before each deploy, note the revision and the Worker version ID.
- If a bad deploy ran no new migration, roll back to the previous Worker version with
  `wrangler rollback` or the dashboard, keeping the same secrets and storage.
- A code rollback can't undo a migration.
- Never roll back to a version or config without restricted mode, which would turn every stored setting
  back on at once.

## Turning restricted mode off

The mode mostly **masks** settings rather than erasing them, so removing it brings back whatever the
database holds. Before you do, review every admin setting: who can join, email, Turnstile, AI Gateway
and agents, outside AI, huddles, apps, bots and their webhooks, the custom domain and custom styles.
Turn off what you don't want right after, check from a signed-out window that no unwanted way in
works, and remember that bound R2, Images and email start working at once.

## Free plan limits

On Workers Free the daily allowances can interrupt service, the one reached first being Durable
Objects' rows written. [What it costs](self-hosting.md#what-it-costs) has the details.
