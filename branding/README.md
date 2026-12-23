# Atoll brand

The brand values, and what to set on every new workspace. Code reads the names from `PRODUCT_NAME`
and `AI_NAME`, and the manifest's theme colour from `THEME_COLOR`, in
[packages/protocol/src/brand.ts](../packages/protocol/src/brand.ts). The titles of
[apps/web/index.html](../apps/web/index.html) and the static error pages repeat `PRODUCT_NAME`, since
a static page can't import it.

| Value | Where it lives |
| --- | --- |
| Product name: Atoll | `PRODUCT_NAME`, and the `<title>` of `apps/web/index.html` |
| AI name: Atoll AI | `AI_NAME`, which names the AI setup in messages such as the one saying it's off. The retired built-in assistant's id stays `atoll` and stays reserved, so old messages and stored data keep working. |
| Teal `#0f766e` | Light theme `--primary`, `--ring` and `--link` in `apps/web/src/index.css`. White text on it. |
| Bright teal `#2dd4bf` | Dark theme `--primary`, `--ring` and `--link`, with dark text (`#171717`) on it. |
| Deep lagoon `#0b3b40` | The icon's tile, the manifest's `theme_color` (`THEME_COLOR`) and the page's `theme-color` tag. |
| White `#ffffff` | Manifest `background_color`. |
| Stock icons | `apps/web/public/logos/*` and `apps/web/public/atoll-icon.png`. |

**Identical SVGs.** These files are byte-for-byte the same and must always be updated together:
`apps/web/public/logos/app-icon.svg`,
`apps/web/src/components/icons/brand/app-icon-light.svg` and
`apps/web/src/components/icons/brand/app-icon-dark.svg`. The avatar the retired assistant's old messages show is
`apps/web/public/assistant-avatar.svg`. If the PNG icons change, also update their hashes in
`e2e/tests/features/platform.spec.ts`.

**The retired assistant in existing workspaces.** Its old messages keep the name it had there, as no
migration renames it.

## Apply in the app after first setup

An administrator sets these by hand on each new workspace. They're stored in the workspace, not in code.

1. **Settings > General**: name **Atoll**. Upload [workspace-logo-upload-512.png](workspace-logo-upload-512.png)
   as the workspace icon.
2. **Settings > General**: tagline, if you want one.

## Files here

- [workspace-logo-upload-512.png](workspace-logo-upload-512.png): the admin upload above. Not served.
- [atoll-wordmark.svg](atoll-wordmark.svg): the wordmark.
