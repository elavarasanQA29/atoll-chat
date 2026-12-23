import type { RoomId, StoredFile } from "@atoll/protocol";
import { toBase64url } from "../encoding";
import { hmacKey } from "../hmac";
import { escapePath } from "./filename";

// The addresses that show and download a room's files, /files/<room id>/<key>/<signature>/<name>: the
// signature says Atoll made the address for that file in that room, so nobody can guess one or move it
// to another room. An address alone opens nothing; serving.ts checks, on every request,
// that whoever asks may read the room now. The name is there for whoever saves the file, but what it's
// saved as is the name Atoll keeps. A file's preview is at /previews/<room id>/<key>/<signature>/<name>,
// under the same signature. Room ids are sortable ids (ids.ts), which an address holds as they are.

const encoder = new TextEncoder();

/** How much of its HMAC a signature keeps, as avatar tokens keep. */
const SIGNATURE_BYTES = 16;

/** The addresses that show a file and download it, and show its preview if it has one. */
export type FileUrls = Pick<StoredFile, "url" | "downloadUrl" | "previewUrl">;

/**
 * The signature of file `key` in room `roomId` under `hmac`: the first 16 bytes of its HMAC, as
 * base64url. Changing the secret changes them all. It
 * signs the room's id as well as the key, so an address signed over `file:<key>` alone isn't valid.
 */
async function signature(hmac: CryptoKey, roomId: RoomId, key: string): Promise<string> {
  const signed = await crypto.subtle.sign("HMAC", hmac, encoder.encode(`room-file:${roomId}:${key}`));
  return toBase64url(new Uint8Array(signed, 0, SIGNATURE_BYTES));
}

/** Whether `given` is the signature of file `key` in room `roomId` under `secret`. */
export async function isFileSignature(secret: string, roomId: RoomId, key: string, given: string): Promise<boolean> {
  const [a, b] = [encoder.encode(given), encoder.encode(await signature(await hmacKey(secret), roomId, key))];
  return a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
}

/**
 * `name` as an address holds it, escaped as Active Storage's routes escape a path. A name a browser
 * would take out of the address, `.` or `..`, or no name at all, goes in as `-`, as sanitizing replaces
 * what a name can't hold.
 */
const addressName = (name: string) => (name === "" || name === "." || name === ".." ? "-" : escapePath(name));

/**
 * Signs files' addresses under `secret`, which it takes as a key once, however many files it signs: the
 * address that shows file `key` of room `roomId`, named `name`, the one that downloads it, which asks
 * for it as an attachment, and the one that shows its preview, if it has one.
 */
export async function fileSigner(secret: string): Promise<(roomId: RoomId, key: string, name: string, preview?: boolean) => Promise<FileUrls>> {
  const hmac = await hmacKey(secret);
  return async (roomId, key, name, preview) => {
    const signed = `${roomId}/${key}/${await signature(hmac, roomId, key)}/${addressName(name)}`;
    const url = `/files/${signed}`;
    return { url, downloadUrl: `${url}?disposition=attachment`, ...(preview && { previewUrl: `/previews/${signed}` }) };
  };
}
