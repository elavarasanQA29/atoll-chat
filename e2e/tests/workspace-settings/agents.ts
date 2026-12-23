import type { AgentAnswer, Agents, NewAgent } from "@atoll/protocol/agents";
import type { APIRequestContext, Page } from "@playwright/test";
import { administratorSession, cookieHeader, editorField, expect, SAME_ORIGIN } from "../../fixtures";
import { AI_GATEWAY_ACCOUNT } from "../../projects/workspace-settings";

// What the specs of custom agents share: setting up Cloudflare AI Gateway, making agents and asking them.

/** The model the tests set the gateway up with, and make agents on, unless they say otherwise. */
export const SONNET = "anthropic/claude-sonnet-5.5";

/** The administrator's session's headers, for the API. */
export const asAdministrator = async (request: APIRequestContext) => ({ Cookie: cookieHeader(await administratorSession(request)), ...SAME_ORIGIN });

/** Sets AI Gateway up with `model`, as Set up Cloudflare AI Gateway does, through the account the fake one knows. */
export async function setUpGateway(request: APIRequestContext, model = SONNET) {
  const saved = await request.put("/api/account/assistant", { data: { ...AI_GATEWAY_ACCOUNT, model }, headers: await asAdministrator(request) });
  expect(saved.status(), await saved.text()).toBe(200);
}

/** Deletes every agent, then disconnects AI Gateway, which leaves the workspace as a new one is. */
export async function forgetGateway(request: APIRequestContext) {
  const headers = await asAdministrator(request);
  // Agents are deleted while the gateway is connected, which keeps them while it isn't, when they aren't listed.
  const listed = await request.get("/api/account/agents", { headers });
  expect([200, 409], await listed.text()).toContain(listed.status());
  for (const { id } of listed.ok() ? ((await listed.json()) as Agents).agents : []) {
    const deleted = await request.delete(`/api/account/agents/${id}`, { headers });
    expect(deleted.status(), await deleted.text()).toBe(204);
  }
  const forgotten = await request.delete("/api/account/assistant", { headers });
  expect(forgotten.status(), await forgotten.text()).toBe(200);
}

/** Makes the agent called `name` through the API, as New agent would, on Claude Sonnet 5.5, off the web, in every open room, but for `given`. */
export async function makeAgent(request: APIRequestContext, name: string, given: Partial<NewAgent> = {}) {
  const agent: NewAgent = {
    name,
    description: "Sums up threads into decisions and to-dos.",
    instructions: "Sum up the conversation so far as decisions and to-dos.",
    model: SONNET,
    thinking: "low",
    length: "medium",
    webSearch: false,
    rooms: null,
    ...given,
  };
  const made = await request.post("/api/account/agents", { data: agent, headers: await asAdministrator(request) });
  expect(made.status(), await made.text()).toBe(201);
  return ((await made.json()) as AgentAnswer).agent;
}

/** Mentions the agent called `name` in the room the page shows, picked from the @ prompt, asking `question`. */
export async function askAgent(page: Page, name: string, question: string) {
  const composer = editorField(page, "Write a message");
  await composer.pressSequentially(`@${name.slice(0, 4)}`);
  await expect(page.getByRole("listbox").getByRole("option")).toHaveText([new RegExp(`^${name}\\s*Agent$`)]);
  await composer.press("Tab");
  await composer.pressSequentially(question);
  await composer.press("Enter");
}
