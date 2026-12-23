import type { Me, NewWorkspace, WorkspaceSettings } from "@atoll/protocol";
import {
  ASSISTANT_FORBIDDEN,
  ASSISTANT_OFF,
  LEVELS_REFUSED,
  TOP_LEVELS,
} from "@atoll/protocol/assistant";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, cookieOf, freshDeploy, shown, workspaceSql, type Session } from "./support";

// The most of each of the dials for thinking and answer length, which administrators set on the Atoll AI
// card while it's on, and which is kept with its settings.

const SETUP = { accountId: "0123456789abcdef0123456789abcdef", apiToken: "an-api-token-with-ai-gateway-run_0123456", model: "anthropic/claude-haiku-5.5" };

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

/** Turns Atoll AI off as `administrator`. */
async function turnOff(administrator: Session): Promise<void> {
  expect((await api("/api/account/assistant", { method: "DELETE", headers: as(administrator) })).status).toBe(200);
}

/** Changes the most @atoll thinks and writes for anyone, as `session`, as the Atoll AI card's dials do. */
const limit = (session: Session | null, changes: unknown) => api("/api/account/assistant", { method: "PATCH", headers: as(session), body: JSON.stringify(changes) });

/** The most as the AI assistant tab shows it to `administrator`, or undefined while Atoll AI is off. */
const mostShown = async (administrator: Session) => ((await (await api("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings).assistant?.most;

/** What a refusal says. */
const refusalOf = async (response: Response) => [response.status, ((await response.json()) as { error: string }).error];

beforeEach(freshDeploy);
afterEach(() => vi.restoreAllMocks());

describe("The most @atoll thinks and writes", () => {
  it("stays as it was set when Atoll AI is turned off and on again", async () => {
    const ada = await setUp();
    await turnOn(ada);
    await limit(ada, { thinking: "off", length: "short" });
    await turnOff(ada);
    await turnOn(ada);
    expect(await mostShown(ada)).toEqual({ thinking: "off", length: "short" });
  });

  it("is the administrators' to change, to a level a dial has, while Atoll AI is on", async () => {
    const ada = await setUp();
    const grace = await joinAsGrace();
    expect((await limit(null, { thinking: "low" })).status).toBe(401);
    expect(await refusalOf(await limit(ada, { thinking: "low" }))).toEqual([409, ASSISTANT_OFF]);
    await turnOn(ada);
    // A member hears so before anything they sent is read.
    expect(await refusalOf(await limit(grace, { thinking: "most" }))).toEqual([403, ASSISTANT_FORBIDDEN]);
    for (const changes of [{}, { thinking: "most" }, { length: 3 }, { thinking: "low", length: "longest" }, null]) {
      expect(await refusalOf(await limit(ada, changes))).toEqual([422, LEVELS_REFUSED]);
    }
    expect(await mostShown(ada)).toEqual(TOP_LEVELS);
  });
});

