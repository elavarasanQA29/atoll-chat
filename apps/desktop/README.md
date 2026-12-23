# Atoll for desktop

The desktop app for Mac, Windows and Linux. It opens each Atoll site's own web app in windows of its
own, with menus, huddles, system notifications and an unread count in the Dock or taskbar. It holds no
chat of its own, so it needs the address of a running Atoll site.

On first start, type that address (`localhost:5173` while developing the web app). **Sites** adds,
switches between and removes sites, each with its own sign-in. **Help > Licenses** opens the MIT
License and copyright notices packaged with the app.

## Run, build and test

The app is a project of its own, outside the pnpm workspace, so installing the rest of the repository
never downloads Electron. From this folder:

```sh
pnpm install     # its own lockfile
pnpm start       # builds into dist/ and opens the app
pnpm build       # builds into dist/ only
pnpm typecheck
pnpm test        # unit tests (src/ and scripts/)
pnpm test:app    # drives the built app with Playwright (test/), against made-up local sites
```

On Linux, `pnpm test:app` needs a display (`xvfb-run`), and Ubuntu 24.04 or later also needs
`sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`.

## Package locally, unsigned

```sh
pnpm package     # for the system you're on, into release/
```

On a Mac without a Developer ID certificate, sign ad hoc and leave sign-ins unencrypted:

```sh
pnpm package -c.mac.identity=- -c.mac.hardenedRuntime=false -c.electronFuses.enableCookieEncryption=false
```

Packaging on a Mac needs Xcode 26 or later, which compiles the icon in `build/icon.icon`.

Each system warns before opening an unsigned build: on a Mac, choose **Open Anyway** in **System
Settings > Privacy & Security**; on Windows, **More info > Run anyway**; on Linux, `chmod +x` the
`.AppImage`, or install the `.deb`.

## Signing the Mac app

Optional, and needs your own Apple Developer account. electron-builder signs and
notarizes the app when its own environment variables name a Developer ID certificate and an App Store
Connect API key. `pnpm check:mac --signed` checks the result.

## Publishing the Mac app

Optional: a local package carries no update feed and never updates itself. `scripts/publish-mac.ts`
uploads a signed build and its update feed to a Cloudflare R2 bucket (`r2.ts`, `mac-feed.ts`). It reads
`DESKTOP_DOWNLOADS_URL`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, and
only publishes a version later than the one already there.
