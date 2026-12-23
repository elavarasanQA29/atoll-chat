import { PRODUCT_NAME, THEME_COLOR } from "@atoll/protocol";
import type { Env } from "./env";
import { ACCOUNT_NAME, workspace } from "./workspace";

// The web app manifest, which lets browsers install Atoll as an app.

/** What the manifest says the app is. */
const DESCRIPTION = `${PRODUCT_NAME}, team chat that runs on Cloudflare.`;

/**
 * The manifest for a workspace named `name` whose logo is at `logo`. Its icons are the logo's variants,
 * or the stock Atoll icons while there's no logo, whose maskable one fills its square, for the system to
 * cut to its own shape. It lists no screenshots: those `pnpm screenshots` makes show Atoll's brand.
 */
export function webManifest(name: string, logo: string | null) {
  const [small, large, maskable] = logo ? [`${logo}&size=small`, logo, logo] : ["/logos/app-icon-192.png", "/logos/app-icon.png", "/logos/app-icon-maskable.png"];
  return {
    name,
    icons: [
      { src: small, type: "image/png", sizes: "192x192" },
      { src: large, type: "image/png", sizes: "512x512" },
      { src: maskable, type: "image/png", sizes: "512x512", purpose: "maskable" },
    ],
    start_url: "/",
    display: "standalone",
    scope: "/",
    description: DESCRIPTION,
    categories: ["social", "business", "productivity"],
    // Atoll Navy, as the owner chose (2026-12-14); the page's own theme-color tags still colour its bar once it's open.
    theme_color: THEME_COLOR,
    background_color: "#ffffff",
    shortcuts: [
      // Relative, so it resolves against the manifest's address to /rooms/opens/new.
      { name: "New chat room", description: `Open ${PRODUCT_NAME} and start a new chat room`, url: "rooms/opens/new", icons: [{ src: "/shortcuts/plus.svg", sizes: "any" }] },
      { name: "My profile", description: `Open ${PRODUCT_NAME} and view your profile`, url: "/users/me/profile", icons: [{ src: "/shortcuts/user.svg", sizes: "any" }] },
    ],
  };
}

/** The format a request for the manifest asks for: "" for /webmanifest, "json" for /webmanifest.json, or null for any other path. */
export function manifestFormatOf(pathname: string): string | null {
  const match = pathname.match(/^\/webmanifest(?:\.(.+))?$/);
  return match ? (match[1] ?? "") : null;
}

/** `GET /webmanifest.json`, which pages link, and `/webmanifest`: public, and named after the workspace. */
export async function manifest(env: Env, format: string): Promise<Response> {
  // It's answered only as JSON.
  if (format !== "" && format !== "json") return new Response(null, { status: 406 });
  const account = await workspace(env).account();
  return new Response(JSON.stringify(webManifest(account?.name ?? ACCOUNT_NAME, account?.logo ?? null)), {
    // Revalidated every time, so an installed app finds a renamed workspace or a new logo.
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
