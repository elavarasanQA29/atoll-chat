import { type Me, type NewWorkspace, type WorkspaceSettings } from "@atoll/protocol";
import {
  ASSISTANT_FORBIDDEN,
  ASSISTANT_OFF,
  MAX_ASSISTANT_MODELS,
  MODEL_REFUSED,
  MODELS_FULL,
  THINKING_LEVELS,
  type AssistantModel,
  type AssistantSaved,
} from "@atoll/protocol/assistant";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SETUP_CHANGED } from "../src/assistant/settings";
import { addKeptModels, api, cookieOf, freshDeploy, shown, workspaceSql, type KeptModel, type Session } from "./support";

// Adding, removing and picking among the models Atoll AI keeps: what's refused, and who may ask. Only the
// retired @atoll answered with them.

const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const API_TOKEN = "an-api-token-with-ai-gateway-run_0123456";
const SETUP = { accountId: ACCOUNT_ID, apiToken: API_TOKEN, model: "anthropic/claude-sonnet-5.5" };
/** Where the account's default gateway passes requests on to OpenAI's own Responses, as Atoll asks GPT. */
const OPENAI_ENDPOINT = `https://gateway.ai.cloudflare.com/v1/${ACCOUNT_ID}/default/openai/responses`;
const HELLO = "Hello, team!";
/**
 * The models people can pick, as Atoll AI lists them once they've answered their test questions, which
 * they did at every level of thinking, through their providers' endpoints.
 */
const CLAUDE: AssistantModel = { id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5", format: "anthropic", thinkingLevels: [...THINKING_LEVELS] };
const HAIKU: AssistantModel = { id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", format: "anthropic", thinkingLevels: [...THINKING_LEVELS] };
const GPT: AssistantModel = { id: "openai/gpt-6.1-sol", name: "GPT-6.1 Sol", format: "openai", thinkingLevels: [...THINKING_LEVELS] };
/** A model Atoll no longer offers, kept from before, which Cloudflare's REST API took in Chat Completions. */
const DEEPSEEK: AssistantModel & KeptModel = { id: "deepseek/deepseek-v4-pro", name: "DeepSeek V4 Pro", format: "chat", thinkingLevels: [...THINKING_LEVELS] };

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

/** A request AI Gateway was sent: how, where, with which API token, and what it asked a model. */
interface Sent {
  method: string;
  url: string;
  authorization: string | null;
  body: Record<string, unknown> | null;
}

/** A model's answer saying `text`, in the format `sent` asked in. */
function answering(text: string): (sent: Sent) => Response {
  return ({ url }) => {
    if (url.endsWith("/messages")) return Response.json({ type: "message", role: "assistant", content: [{ type: "text", text }], stop_reason: "end_turn" });
    if (url.endsWith("/responses")) return Response.json({ object: "response", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }] });
    return Response.json({ object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] });
  };
}

/** Cloudflare's answer to a request it refuses with `status`, in its own shape. */
const refusing = (status: number, code: number, message: string) => () => Response.json({ success: false, errors: [{ code, message }], messages: [], result: null }, { status });

/**
 * Stands in for AI Gateway, whose models answer as `answer` says, saying hello unless it says otherwise.
 * Keeps the requests it's sent, in the order they came.
 */
function cloudflare({ answer = answering(HELLO) }: { answer?: (sent: Sent) => Response | Promise<Response> } = {}): Sent[] {
  const requests: Sent[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const body = request.method === "GET" ? null : ((await request.json()) as Record<string, unknown>);
    const sent = { method: request.method, url: request.url, authorization: request.headers.get("Authorization"), body };
    requests.push(sent);
    return answer(sent);
  });
  return requests;
}

/** Sets Atoll AI up as `administrator` with `setup`, as Set up Atoll AI does, which has to work. */
async function turnOn(administrator: Session, setup: unknown = SETUP): Promise<AssistantSaved> {
  const response = await setUpAs(administrator, setup);
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as AssistantSaved;
}

/** Sets Atoll AI up as `session` with `setup`, as Set up Atoll AI does. */
const setUpAs = (session: Session | null, setup: unknown) => api("/api/account/assistant", { method: "PUT", headers: as(session), body: JSON.stringify(setup) });

/** Adds a model to those people can pick, as `session`, as Add a model does. */
const addModel = (session: Session | null, model: unknown) => api("/api/account/assistant/models", { method: "POST", headers: as(session), body: JSON.stringify(model) });

/** Takes a model out of those people can pick, as `session`, as its Remove does. */
const removeModel = (session: Session | null, model: unknown) => api("/api/account/assistant/models", { method: "DELETE", headers: as(session), body: JSON.stringify({ model }) });

/** Changes Atoll AI as `session`, as the Atoll AI card does. */
const change = (session: Session | null, changes: unknown) => api("/api/account/assistant", { method: "PATCH", headers: as(session), body: JSON.stringify(changes) });

/** Changes what `session` picks of @atoll's answers, as their profile does. */
const pick = (session: Session | null, changes: unknown) => api("/api/users/me/assistant", { method: "PATCH", headers: as(session), body: JSON.stringify(changes) });

/** Atoll AI as the AI assistant tab shows it to `administrator`. */
const settingsShown = async (administrator: Session) => ((await (await api("/api/account", { headers: as(administrator) })).json()) as WorkspaceSettings).assistant;

/** What a refusal says. */
const refusalOf = async (response: Response) => [response.status, ((await response.json()) as { error: string }).error];

beforeEach(freshDeploy);
afterEach(() => vi.restoreAllMocks());

describe("The models people can pick", () => {
  it("start as none Atoll doesn't offer, which is refused on the model's field before AI Gateway is asked anything", async () => {
    const ada = await setUp();
    const requests = cloudflare();

    for (const model of ["openai/gpt-5.5", DEEPSEEK.id, "gpt", 7]) {
      const response = await setUpAs(ada, { ...SETUP, model });
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: MODEL_REFUSED, field: "model" });
    }
    expect(requests).toEqual([]);
    expect(await settingsShown(ada)).toBeNull();
  });

  it("add no model Atoll doesn't offer, before AI Gateway is asked anything, nor one AI Gateway doesn't take, saying why on the model's field", async () => {
    const ada = await setUp();
    cloudflare();
    await turnOn(ada);
    vi.restoreAllMocks();
    const requests = cloudflare({ answer: refusing(400, 2001, "No such model.") });

    for (const model of ["openai/gpt-0", DEEPSEEK.id, "gpt-0", 7]) {
      const response = await addModel(ada, { model });
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: MODEL_REFUSED, field: "model" });
    }
    expect(requests).toEqual([]);
    const response = await addModel(ada, { model: GPT.id });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: expect.stringContaining("AI Gateway didn't take that model.") as unknown, field: "model" });
    expect((await settingsShown(ada))?.models).toEqual([CLAUDE]);
  });

  it("add no model that answered through Atoll AI as it was before it was set up again", async () => {
    const ada = await setUp();
    cloudflare();
    await turnOn(ada);
    vi.restoreAllMocks();
    cloudflare({
      // While GPT answers its test question, Atoll AI is turned off and set up again with another API token.
      answer: async (sent) => {
        if (sent.url === OPENAI_ENDPOINT) {
          expect((await api("/api/account/assistant", { method: "DELETE", headers: as(ada) })).status).toBe(200);
          await turnOn(ada, { ...SETUP, apiToken: `${API_TOKEN}-2`, model: HAIKU.id });
        }
        return answering(HELLO)(sent);
      },
    });

    expect(await refusalOf(await addModel(ada, { model: GPT.id }))).toEqual([409, SETUP_CHANGED]);
    expect((await settingsShown(ada))?.models).toEqual([HAIKU]);
  });

  it(`hold at most ${MAX_ASSISTANT_MODELS}, counting those kept before Atoll stopped offering them`, async () => {
    const ada = await setUp();
    cloudflare();
    await turnOn(ada);
    await addKeptModels(...Array.from({ length: MAX_ASSISTANT_MODELS - 1 }, (_, n): KeptModel => ({ id: `openai/gpt-${n + 1}`, name: `GPT-${n + 1}`, format: "responses", thinkingLevels: [] })));

    const response = await addModel(ada, { model: GPT.id });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: MODELS_FULL, field: "model" });
    expect((await settingsShown(ada))?.models).toHaveLength(MAX_ASSISTANT_MODELS);
  });

  it("are the administrators' to change, while Atoll AI is on", async () => {
    const ada = await setUp();
    const grace = await joinAsGrace();
    const requests = cloudflare();
    for (const response of [await addModel(ada, { model: GPT.id }), await removeModel(ada, GPT.id), await change(ada, { model: GPT.id })]) {
      expect(await refusalOf(response)).toEqual([409, ASSISTANT_OFF]);
    }
    expect(requests).toEqual([]);
    await turnOn(ada);
    requests.length = 0;

    for (const response of [await addModel(null, { model: GPT.id }), await removeModel(null, CLAUDE.id), await change(null, { model: GPT.id })]) expect(response.status).toBe(401);
    for (const response of [await addModel(grace, { model: GPT.id }), await removeModel(grace, CLAUDE.id), await change(grace, { model: GPT.id })]) {
      expect(await refusalOf(response)).toEqual([403, ASSISTANT_FORBIDDEN]);
    }
    expect(requests).toEqual([]);
    expect((await settingsShown(ada))?.models).toEqual([CLAUDE]);
  });
});

describe("Your model", () => {
  it("is kept only while Atoll AI is on, when there are models to pick", async () => {
    const ada = await setUp();
    expect(await (await pick(ada, { model: GPT.id, thinking: "off" })).json()).toEqual({ assistant: null });
    expect(await workspaceSql("SELECT assistant_thinking, assistant_model FROM users WHERE id = ?", ada.user.id)).toEqual([{ assistant_thinking: "off", assistant_model: null }]);
    expect((await pick(null, { model: GPT.id })).status).toBe(401);
  });
});

