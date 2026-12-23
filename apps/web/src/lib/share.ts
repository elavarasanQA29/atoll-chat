import { PRODUCT_NAME } from "@atoll/protocol";
// Sharing a file through the system's share sheet, from the
// image viewer, a file's card and a file message's action bar.

/** Whether this browser can share, decided before it's ever asked to: it has `navigator.canShare`. */
export const canShare = () => "canShare" in navigator;

/**
 * How sharing a file went: the sheet opened, or was asked to; the file came too late for the click that
 * asked for it, so the next Share of it opens the sheet at once; or the file couldn't be had or shared.
 */
export type Shared = "opened" | "ready" | "failed";

/** How long a file that came too late for its click is kept for the next Share of it. */
const KEPT_MS = 60_000;

/** The file that came too late for its click, with the address it came from. */
let ready: { url: string; file: File } | null = null;

/**
 * Offers the file at `url` to the system's share sheet, titled `title`, with an empty text, and named
 * `Atoll_<random>` with its type's extension. Closing the sheet rejects, which needs no answer. A
 * browser opens the sheet only for a few seconds after a click, which downloading a large file can
 * outlast, so a file that comes too late is kept for the next Share of it. Atoll: a kept file is
 * shared only if its address still opens for this person now, since they may have left the room or been
 * removed in between. An error page isn't shared as the file, and a file the browser won't share, as
 * Chrome won't share a program, fails.
 */
export async function shareFile(url: string, title = ""): Promise<Shared> {
  const kept = ready?.url === url ? ready.file : null;
  ready = null;
  if (kept && !(await stillOpens(url))) return "failed";
  const file = kept ?? (await download(url));
  if (!file) return "failed";
  try {
    await navigator.share({ title, text: "", files: [file] });
  } catch (error) {
    if (!(error instanceof DOMException)) return "failed";
    if (error.name === "AbortError") return "opened";
    // Refused for want of a fresh click, unless it had one, as a file kept for this Share has.
    if (error.name === "NotAllowedError" && !kept) return keep(url, file);
    return "failed";
  }
  return "opened";
}

/** Keeps `file` for the next Share of `url`, for a minute. */
function keep(url: string, file: File): Shared {
  const kept = { url, file };
  ready = kept;
  setTimeout(() => {
    if (ready === kept) ready = null;
  }, KEPT_MS);
  return "ready";
}

/** Whether the address `url` still opens now, asking the server again rather than any copy. */
async function stillOpens(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { method: "HEAD", cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

/** The file at `url`, named as it's shared, or null if it couldn't be had. */
async function download(url: string): Promise<File | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return new File([blob], `${PRODUCT_NAME}_${Math.random().toString(36).slice(2)}.${extensionOf(blob.type)}`, { type: blob.type });
  } catch {
    return null;
  }
}

/**
 * The extension for a file of `type`, without any suffix or parameters: "svg" for a QR code's
 * `image/svg+xml; charset=utf-8`.
 */
const extensionOf = (type: string) => type.replace(/^[^/]*\/|[+;].*$/g, "");
