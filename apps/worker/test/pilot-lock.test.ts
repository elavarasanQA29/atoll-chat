import type { Bootstrap, Invited, Me, NewWorkspace, WorkspaceSettings } from "@atoll/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { SERVER_METADATA_PATH } from "../src/outside/oauth";
import { PILOT_LOCKED } from "../src/pilot-lock";
import { huddlesOn } from "./huddle-support";
import { api, apiWith, builtPages, cookieOf, freshDeploy, origin, shown, withWorkspaceEnv, workspaceSql, type Session } from "./support";

// Atoll's pilot lock (src/pilot-lock.ts), with ATOLL_PILOT_LOCK "true" for the Worker and the
// Workspace both, as wrangler.pilot.jsonc deploys it, and without it, where nothing changes.

const PILOT: Partial<Env> = { ATOLL_PILOT_LOCK: "true" };

const ada = { name: "Ada Lovelace", emailAddress: "ada@example.com", password: "analytical engine" };
const hal = { name: "Hal", password: "heuristically" };
const grace = { name: "Grace Hopper", emailAddress: "grace@example.com", password: "compiler" };

const as = (session?: Session | null): Record<string, string> => (session ? { Cookie: session.cookie } : {});

/** What `apiWith` takes as its request, and a request sender that takes it. */
type ApiInit = NonNullable<Parameters<typeof apiWith>[2]>;
type Send = (path: string, init?: ApiInit) => Promise<Response>;

/** A request to the Worker under the pilot lock, with the built app's pages standing in. */
const pilot = (path: string, init: ApiInit = {}) => apiWith({ ...PILOT, ASSETS: builtPages }, path, { redirect: "manual", ...init });

/** Runs `run` with the Workspace under the pilot lock too. */
const locked = (run: () => Promise<void>) => withWorkspaceEnv(PILOT, run);

/** Sets the workspace up with Ada as its administrator, through `send`, answering her session. */
async function setUp(send: Send = api): Promise<Session> {
  const response = await send("/api/first_run", { method: "POST", body: JSON.stringify(ada) });
  expect(response.status, await response.clone().text()).toBe(201);
  return { user: shown(((await response.json()) as NewWorkspace).user), cookie: cookieOf(response) };
}

const joinCode = async () => ((await workspaceSql("SELECT join_code FROM accounts")) as [{ join_code: string }])[0].join_code;
const storedSettings = async () => JSON.parse(((await workspaceSql("SELECT settings FROM accounts")) as [{ settings: string | null }])[0].settings ?? "{}") as Record<string, unknown>;
const count = async (table: string) => ((await workspaceSql(`SELECT count(*) AS n FROM ${table}`)) as Array<{ n: number }>)[0]!.n;

/** Invites `emailAddress` as `administrator` under the lock, answering the link Atoll gave to copy. */
async function copiedInvitation(administrator: Session, emailAddress: string): Promise<string> {
  const response = await pilot("/api/invitations", { method: "POST", headers: as(administrator), body: JSON.stringify({ emailAddresses: [emailAddress] }) });
  expect(response.status, await response.clone().text()).toBe(200);
  const [outcome] = ((await response.json()) as Invited).outcomes;
  if (!outcome || "member" in outcome) throw new Error(`${emailAddress} wasn't invited`);
  expect(outcome.invitation.delivery).toBeNull();
  expect(outcome.link).toMatch(new RegExp(`^${origin}/join/invitation#token=[\\w-]{43}$`));
  return new URL(outcome.link!).hash.slice("#token=".length);
}

const joinWith = (token: string, person: Record<string, unknown> = hal) =>
  pilot("/api/join/invitation", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.30" }, body: JSON.stringify({ ...person, token }) });

const patchAccount = (send: Send, session: Session, body: unknown) => send("/api/account", { method: "PATCH", headers: as(session), body: JSON.stringify(body) });

/** A stand-in for Cloudflare Email Service's binding, which counts what it's asked to send. */
function countingBinding() {
  const sent: unknown[] = [];
  const binding = { send: async (message: unknown) => void sent.push(message) } as unknown as SendEmail;
  return { binding, sent };
}

beforeEach(freshDeploy);
afterEach(() => vi.restoreAllMocks());

describe("Without the pilot lock", () => {
  it("leaves every way in as Atoll has it, whatever else ATOLL_PILOT_LOCK says", async () => {
    const send = (path: string, init: ApiInit = {}) => apiWith({ ATOLL_PILOT_LOCK: "false" }, path, init);
    const administrator = await setUp(send);
    expect((await storedSettings()).join_link).not.toBe(false);
    expect((await send("/api/session", { method: "POST", body: JSON.stringify({ name: "Linus" }) })).status).toBe(201);
    expect((await patchAccount(send, administrator, { settings: { openSignUp: true } })).status).toBe(200);
    expect((await send(`/api/join/${await joinCode()}`, { method: "POST", body: JSON.stringify(grace) })).status).toBe(201);
    expect((await send("/api/account/outside_ai", { method: "PUT", headers: as(administrator), body: JSON.stringify({ on: true }) })).status).toBe(200);
    expect((await send(SERVER_METADATA_PATH)).status).toBe(200);
  });
});

describe("Under the pilot lock", () => {
  it("sets up with the join link off, stored, and offers no way in but an invitation", () =>
    locked(async () => {
      await setUp(pilot);
      expect((await storedSettings()).join_link).toBe(false);
      const bootstrap = (await (await pilot("/api/bootstrap")).json()) as Bootstrap;
      expect(bootstrap).toMatchObject({ guestSignIn: false, signInWithMemberful: false, memberfulCodes: false, signInWithSso: null, passwordResetCodes: false });
      expect(bootstrap.account).toMatchObject({ joinLink: false, openSignUp: false, memberfulJoin: false, memberfulSignIn: false, ssoJoin: false, ssoSignIn: false, emailDomainSignUp: false, huddles: false });
    }));

  it("lets a copied, single-use invitation join, and the person chat, without emailing anyone", () =>
    locked(async () => {
      const administrator = await setUp(pilot);
      // A From address and a bound email service would email the link without the lock.
      expect((await patchAccount(pilot, administrator, { emailFrom: "chat@example.com" })).status).toBe(200);
      const { binding, sent } = countingBinding();
      await withWorkspaceEnv({ ...PILOT, EMAIL: binding }, async () => {
        const token = await copiedInvitation(administrator, "hal@example.com");
        expect(sent).toEqual([]);
        expect((await pilot("/join/invitation")).status).toBe(200);
        expect((await pilot("/api/email_links/lookup", { method: "POST", body: JSON.stringify({ token }) })).status).toBe(200);

        const joined = await joinWith(token);
        expect(joined.status, await joined.clone().text()).toBe(201);
        const { user } = (await joined.json()) as { user: Me };
        expect(user).toMatchObject({ name: "Hal", administrator: false });
        expect((await pilot("/api/sidebar", { headers: { Cookie: cookieOf(joined) } })).status).toBe(200);

        // Spent: the link joins nobody else.
        expect((await joinWith(token, { name: "Someone else", password: "another password" })).status).toBe(404);
        expect(await count("users")).toBe(2);
      });
    }));

  it("keeps a revoked invitation from joining, and gives a resent one a new link to copy", () =>
    locked(async () => {
      const administrator = await setUp(pilot);
      const first = await copiedInvitation(administrator, "hal@example.com");
      const { invitations } = (await (await pilot("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings;
      const resent = await pilot(`/api/invitations/${invitations[0]!.id}/resend`, { method: "POST", headers: as(administrator) });
      expect(resent.status).toBe(200);
      expect(((await resent.json()) as { link: string | null }).link).toMatch(/#token=[\w-]{43}$/);
      expect((await joinWith(first)).status).toBe(404);

      const second = await copiedInvitation(administrator, "grace@example.com");
      const listed = ((await (await pilot("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings).invitations;
      const revoking = listed.find(({ emailAddress }) => emailAddress === "grace@example.com")!;
      expect((await pilot(`/api/invitations/${revoking.id}`, { method: "DELETE", headers: as(administrator) })).status).toBe(204);
      expect((await joinWith(second)).status).toBe(404);
    }));

  it("refuses every other way in, even where the account stored it on before the lock", async () => {
    const administrator = await setUp();
    expect((await patchAccount(api, administrator, { settings: { openSignUp: true } })).status).toBe(200);
    const code = await joinCode();
    await locked(async () => {
      expect((await pilot("/api/session", { method: "POST", body: JSON.stringify({ name: "Linus" }) })).status).toBe(403);
      for (const [path, body] of [
        ["/api/join", grace],
        [`/api/join/${code}`, grace],
        ["/api/join/email", { ...hal, token: "x".repeat(43) }],
        ["/api/email_links", { emailAddress: "grace@example.com" }],
        ["/api/memberful_codes", { emailAddress: "grace@example.com" }],
      ] as const) {
        const response = await pilot(path, { method: "POST", body: JSON.stringify(body) });
        expect(response.status, path).toBe(403);
        expect(await response.json(), path).toEqual({ error: PILOT_LOCKED });
      }
      for (const path of ["/join", `/join/${code}`, "/join/email", "/auth/memberful", "/auth/memberful/callback", "/auth/sso", "/auth/sso/callback", "/webhooks/memberful"]) {
        expect((await pilot(path)).status, path).toBe(404);
      }
      const { account } = (await (await pilot("/api/bootstrap")).json()) as Bootstrap;
      expect(account).toMatchObject({ joinLink: false, openSignUp: false });
      expect(await count("users")).toBe(1);
    });
  });

  it("refuses turning on what could cost money or let people in, but takes benign settings and turning things off", () =>
    locked(async () => {
      const administrator = await setUp(pilot);
      for (const setting of ["joinLink", "openSignUp", "memberfulJoin", "memberfulSignIn", "ssoJoin", "ssoSignIn", "emailDomainSignUp"]) {
        const response = await patchAccount(pilot, administrator, { settings: { [setting]: true } });
        expect(response.status, setting).toBe(403);
        expect(await response.json()).toEqual({ error: PILOT_LOCKED });
      }
      for (const [method, path, body] of [
        ["PUT", "/api/account/resend_api_key", { apiKey: "re_test_only_not_a_key" }],
        ["PUT", "/api/account/huddles", { appId: "a".repeat(32), appSecret: "b".repeat(64) }],
        ["PUT", "/api/account/huddles/relay", { keyId: "c".repeat(32), apiToken: "d".repeat(64) }],
        ["PUT", "/api/account/assistant", { accountId: "e".repeat(32), apiToken: "token", model: "@cf/model" }],
        ["POST", "/api/account/assistant/offered", {}],
        ["PUT", "/api/account/memberful_keys", {}],
        ["PUT", "/api/account/sso", {}],
        ["PUT", "/api/account/outside_ai", { on: true }],
      ] as const) {
        const response = await pilot(path, { method, headers: as(administrator), body: JSON.stringify(body) });
        expect(response.status, path).toBe(403);
      }

      const benign = await patchAccount(pilot, administrator, {
        name: "Atoll Pilot",
        settings: { restrictRoomCreation: true, warnBeforeNotifying: true, huddleCameras: false, joinLink: false, openSignUp: false },
      });
      expect(benign.status, await benign.clone().text()).toBe(200);
      expect(((await benign.json()) as { account: { name: string } }).account.name).toBe("Atoll Pilot");
      expect((await pilot("/api/account/join_code", { method: "POST", headers: as(administrator) })).status).toBe(200);
      for (const path of ["/api/account/huddles", "/api/account/assistant", "/api/account/resend_api_key"]) {
        expect((await pilot(path, { method: "DELETE", headers: as(administrator) })).status, path).toBe(200);
      }
      expect((await pilot("/api/account/outside_ai", { method: "PUT", headers: as(administrator), body: JSON.stringify({ on: false }) })).status).toBe(200);
    }));

  it("keeps huddles and AI apps an administrator turned on before the lock off, and lets them be turned off", async () => {
    const { ada: administrator } = await huddlesOn();
    expect((await api("/api/account/outside_ai", { method: "PUT", headers: as(administrator), body: JSON.stringify({ on: true }) })).status).toBe(200);
    await locked(async () => {
      const settings = (await (await pilot("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings;
      expect(settings.account.huddles).toBe(false);
      expect(settings.huddles).toBeNull();
      expect((await pilot(SERVER_METADATA_PATH)).status).toBe(404);
      expect((await pilot("/api/account/huddles", { method: "DELETE", headers: as(administrator) })).status).toBe(200);
      expect((await pilot("/api/account/outside_ai", { method: "PUT", headers: as(administrator), body: JSON.stringify({ on: false }) })).status).toBe(200);
    });
    // Turned off for good: lifting the lock brings neither back.
    const after = (await (await api("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings;
    expect(after.account.huddles).toBe(false);
    expect(after.outsideAi).toBe(false);
  });

  it("answers uploads as if no bucket were bound", () =>
    locked(async () => {
      const administrator = await setUp(pilot);
      const { rooms } = (await (await pilot("/api/sidebar", { headers: as(administrator) })).json()) as { rooms: Array<{ id: string }> };
      const response = await pilot(`/api/rooms/${rooms[0]!.id}/uploads`, {
        method: "POST",
        headers: as(administrator),
        body: JSON.stringify({ filename: "notes.txt", contentType: "text/plain", byteSize: 5 }),
      });
      expect(response.status).toBe(503);
    }));
});
