import { ASSISTANT_ID, AVATAR_TOO_LARGE, MAX_AVATAR_SIZE, type Me, type NewWorkspace } from "@atoll/protocol";
import { ASSISTANT_FORBIDDEN, ASSISTANT_OFF } from "@atoll/protocol/assistant";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { NO_STORAGE } from "../src/files/uploads";
import { api, apiWith, cookieOf, freshDeploy, origin, recordedImage, shown, workspaceSql, type Session } from "./support";

// What @atoll's avatar routes refuse, the retired assistant having no account for a picture.

const files = (env as unknown as Env).FILES!;

const SETUP = { accountId: "0123456789abcdef0123456789abcdef", apiToken: "an-api-token-with-ai-gateway-run_0123456", model: "anthropic/claude-haiku-5.5" };
const PATH = "/api/account/assistant/avatar";

const as = (session?: Session | null): Record<string, string> => (session ? { Cookie: session.cookie } : {});

/** Sets Atoll up with Ada as its administrator, signed in. */
async function setUp(): Promise<Session> {
  const response = await api("/api/first_run", { method: "POST", body: JSON.stringify({ name: "Ada Lovelace", emailAddress: "ada@example.com", password: "analytical engine" }) });
  expect(response.status).toBe(201);
  return { user: shown(((await response.json()) as NewWorkspace).user), cookie: cookieOf(response) };
}

/** Grace joins with the join link, as a member, signed in. */
async function joinAsGrace(): Promise<Session> {
  const [{ join_code: joinCode }] = (await workspaceSql("SELECT join_code FROM accounts")) as [{ join_code: string }];
  const response = await api(`/api/join/${joinCode}`, { method: "POST", body: JSON.stringify({ name: "Grace Hopper", emailAddress: "grace@example.com", password: "compiler design" }) });
  expect(response.status, await response.clone().text()).toBe(201);
  return { user: shown(((await response.json()) as { user: Me }).user), cookie: cookieOf(response) };
}

/** Turns Atoll AI on as `administrator`, its model saying hello to the test question. */
async function turnOn(administrator: Session): Promise<void> {
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({ type: "message", role: "assistant", content: [{ type: "text", text: "Hello, team!" }], stop_reason: "end_turn" }),
  );
  const response = await api("/api/account/assistant", { method: "PUT", headers: as(administrator), body: JSON.stringify(SETUP) });
  expect(response.status, await response.clone().text()).toBe(200);
  fetch.mockRestore();
}

/** moon.jpg, a JPEG of 640×640, with the WebP of 512×512 the browser makes of it, as the app sends them. */
function moonForm(): FormData {
  const form = new FormData();
  form.append("avatar", new File([recordedImage("moon-thumb.jpg")], "moon.jpg", { type: "image/jpeg" }));
  form.append("variant", new File([recordedImage("moon-avatar.webp")], "blob", { type: "image/webp" }));
  return form;
}

/** `form` as a browser sends it, with its length. */
async function encoded(form: FormData): Promise<{ body: ArrayBuffer; headers: Record<string, string> }> {
  const request = new Request(origin, { method: "POST", body: form });
  const body = await request.arrayBuffer();
  return { body, headers: { "Content-Type": request.headers.get("Content-Type")!, "Content-Length": String(body.byteLength) } };
}

/** Uploads `form` as @atoll's avatar, as `session`, as a picture chosen on the Atoll AI card does. */
async function upload(session: Session | null, form = moonForm(), changes: Partial<Env> = {}): Promise<Response> {
  const { body, headers } = await encoded(form);
  return apiWith(changes, PATH, { method: "PUT", headers: { ...as(session), ...headers }, body });
}

/** Takes away @atoll's avatar, as `session`, as Use Atoll's flame does. */
const useTheFlame = (session: Session | null) => api(PATH, { method: "DELETE", headers: as(session) });

/** @atoll's avatar as the database keeps it. */
const storedAvatar = async () =>
  ((await workspaceSql("SELECT avatar_key, avatar_variant, updated_at FROM users WHERE id = ?", ASSISTANT_ID)) as Array<{ avatar_key: string | null; avatar_variant: string | null; updated_at: string }>)[0]!;

/** Everything R2 keeps of avatars. */
const storedAvatars = async () => (await files.list({ prefix: "avatars/" })).objects.map(({ key }) => key);

const pendingDeletions = () => workspaceSql("SELECT object_key FROM pending_picture_deletions ORDER BY object_key");

beforeEach(freshDeploy);
afterEach(() => vi.restoreAllMocks());

describe("@atoll's avatar", () => {
  it("can't be uploaded while Atoll AI is off, when there's no @atoll", async () => {
    const ada = await setUp();
    const refused = await upload(ada);
    expect([refused.status, await refused.json()]).toEqual([409, { error: ASSISTANT_OFF }]);
    expect((await useTheFlame(ada)).status).toBe(409);
    expect(await workspaceSql("SELECT id FROM users WHERE id = ?", ASSISTANT_ID)).toEqual([]);
  });

  it("is changed only by administrators, whose picture is read once that's known, into a bucket", async () => {
    const ada = await setUp();
    const grace = await joinAsGrace();
    await turnOn(ada);
    const unchanged = await storedAvatar();

    expect((await upload(null)).status).toBe(401);
    expect((await useTheFlame(null)).status).toBe(401);
    const forbidden = await upload(grace);
    expect([forbidden.status, await forbidden.json()]).toEqual([403, { error: ASSISTANT_FORBIDDEN }]);
    expect([(await useTheFlame(grace)).status]).toEqual([403]);
    const unbound = await upload(ada, moonForm(), { FILES: undefined });
    expect([unbound.status, await unbound.json()]).toEqual([503, { error: NO_STORAGE }]);
    expect(await storedAvatars()).toEqual([]);
    expect(await pendingDeletions()).toEqual([]);
    expect(await storedAvatar()).toEqual(unchanged);
  });

  it("refuses what isn't a picture with its variant, storing nothing", async () => {
    const ada = await setUp();
    await turnOn(ada);
    const unchanged = await storedAvatar();
    const refusal = async (form: FormData) => {
      const response = await upload(ada, form);
      return [response.status, ((await response.json()) as { error: string }).error];
    };
    const tooLarge = new FormData();
    tooLarge.append("avatar", new File([new Uint8Array(MAX_AVATAR_SIZE + 1)], "earth.png"));

    expect(await refusal(new FormData())).toEqual([400, "Choose a picture"]);
    expect(await refusal(tooLarge)).toEqual([413, AVATAR_TOO_LARGE]);
    expect(await storedAvatars()).toEqual([]);
    expect(await storedAvatar()).toEqual(unchanged);
  });
});
