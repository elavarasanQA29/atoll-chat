import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { drawnPicture, editorField, expect, shownPicture, signInAsAdministrator, test, useOwnAddress, variantType } from "../../fixtures";
import { AI_GATEWAY_ACCOUNT } from "../../projects/workspace-settings";
import { askAgent, asAdministrator, forgetGateway, makeAgent, setUpGateway, SONNET } from "./agents";
import { ANTHROPIC_PATH, FOUND, GEMMA, HELLO, NEWER, RECALL_QUESTION, RECALLED, SOURCE, startFakeGateway, type FakeGateway } from "./fake-gateway";

// The AI assistant tab's Cloudflare AI Gateway card and Set up Cloudflare AI Gateway, and custom agents
// answering through it, on the second test server, which asks models through the AI Gateway this spec
// fakes. Each test leaves the workspace as a new one is: no agents, and the gateway disconnected.

let gateway: FakeGateway;
test.beforeAll(async () => void (gateway = await startFakeGateway()));
test.afterAll(() => gateway.close());
test.afterEach(({ request }) => forgetGateway(request));

/** Opens the AI assistant tab as the administrator, answering its Cloudflare AI Gateway card. */
async function openGateway(page: Page) {
  await useOwnAddress(page);
  await page.goto("/account/edit#assistant-settings");
  await signInAsAdministrator(page);
  return page.getByRole("region", { name: "Cloudflare AI Gateway", exact: true });
}

/** Opens the page of the agent `agentId` as the administrator. */
async function openAgent(page: Page, agentId: string) {
  await useOwnAddress(page);
  await page.goto(`/account/agents/${agentId}/edit`);
  await signInAsAdministrator(page);
}

/** The AI assistant tab's Agents card. */
const agentsCard = (page: Page) => page.getByRole("region", { name: "Agents", exact: true });

/** The row of the agent called `name` in the Agents card. */
const rowOf = (page: Page, name: string) => agentsCard(page).getByRole("listitem").filter({ hasText: name });

/** The model New agent starts on, which is the one the gateway was set up with. Leaves the page on New agent. */
async function newAgentModel(page: Page) {
  await agentsCard(page).getByRole("link", { name: "New agent" }).click();
  return page.getByRole("combobox", { name: "Model" });
}

/** How many of a room's latest messages an agent reads with a question asked there, the question among them (apps/worker/src/assistant/answers.ts). */
const ROOM_MESSAGES_READ = 20;

/** The model Atoll suggests, which Set up Cloudflare AI Gateway starts on, and what Anthropic's endpoint calls it. */
const HAIKU = { id: "anthropic/claude-haiku-5.5", there: "claude-haiku-5-5" };

/** The models the models file lists, by their makers, as the menu shows them, with what each costs: those Atoll shipped with, and `NEWER`, which the file adds. */
const FILE_MODELS = [
  "Claude Fable 5.2 · $8 / $40",
  "Claude Opus 5.5 · $4 / $20",
  "Claude Sonnet 5.5 · $2 / $10",
  "Claude Haiku 5.5 · $0.10 / $0.50",
  "GPT-6 Astra · $10 / $50",
  "GPT-6.1 Sol · $2 / $10",
  "GPT-6.1 Terra · $1 / $5",
  "GPT-6 Luna · $0.10 / $0.50",
  `${NEWER.name} · $5 / $25`,
  "Grok 4.7 · $2 / $6",
];

/** The one of Workers AI's models the fake model search lists that takes tools, as the menu shows it. */
const GEMMA_OPTION = `${GEMMA.name} · $0.10 / $0.30`;

/** Where Cloudflare's REST API takes Chat Completions, as Atoll asks Workers AI's models, for the account the fake AI Gateway knows. */
const CHAT_PATH = `/accounts/${AI_GATEWAY_ACCOUNT.accountId}/ai/v1/chat/completions`;

/** Opens general on `page` as the administrator. */
async function openGeneral(page: Page) {
  await useOwnAddress(page);
  await page.goto("/");
  await signInAsAdministrator(page);
  await page.getByRole("complementary", { name: "Conversations" }).getByRole("link", { name: "general" }).click();
}

/** Mentions the agent called `name` in general, which `page` goes to, and waits for its answer, which `gateway` then holds what it asked for. */
async function askInGeneral(page: Page, name: string, question: string) {
  await page.goto("/");
  await page.getByRole("complementary", { name: "Conversations" }).getByRole("link", { name: "general" }).click();
  const answering = gateway.hold();
  await askAgent(page, name, `${question} ${crypto.randomUUID().slice(0, 8)}`);
  await expect(page.locator(".spinner")).toHaveText(name);
  answering();
  await expect(page.locator(".spinner")).toHaveText("");
}

/** Saves an agent's page, which goes back to the AI assistant tab once it's saved. */
async function saveAgent(page: Page) {
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(agentsCard(page)).toBeVisible();
}

/** Chooses `level` on `dial`, a group of radio buttons, by its name, as someone clicks it. */
async function choose(dial: Locator, level: string) {
  await dial.getByText(level, { exact: true }).click();
  await expect(dial.getByRole("radio", { name: level })).toBeChecked();
}

/** Makes an open room of the test's own, which everyone is in. */
async function roomOfItsOwn(request: APIRequestContext, name: string) {
  const created = await request.post("/api/rooms", { data: { kind: "open", name: `${name} ${crypto.randomUUID().slice(0, 8)}` }, headers: await asAdministrator(request) });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { room: { id: string; name: string } }).room;
}

test.describe("Cloudflare AI Gateway", () => {
  test("the administrator gives Atoll an account and API token, and a model that says hello through AI Gateway", async ({ page }) => {
    const card = await openGateway(page);
    await expect(card).toContainText("Connect your Cloudflare account to create custom agents and choose a model for each one.");
    await expect(agentsCard(page)).toBeHidden();
    await card.getByRole("switch", { name: "Cloudflare AI Gateway" }).click();

    const setup = page.getByRole("dialog");
    await expect(setup).toHaveAccessibleName("Set up Cloudflare AI Gateway");
    // It fills in the account the server was deployed to, as the deploy said, opening its pages in the dashboard.
    const accountId = setup.getByRole("textbox", { name: "Account ID" });
    await expect(accountId).toHaveValue(AI_GATEWAY_ACCOUNT.accountId);
    await expect(accountId).toHaveAccessibleDescription("Atoll is deployed to this account. To ask through another, paste that account's ID.");
    await expect(setup.getByRole("link", { name: "Open Account API tokens in the Cloudflare dashboard" })).toHaveAttribute(
      "href",
      `https://dash.cloudflare.com/${AI_GATEWAY_ACCOUNT.accountId}/api-tokens`,
    );
    await setup.getByRole("textbox", { name: "API token" }).fill("e2e-only-not-the-accounts-token");
    await setup.getByRole("button", { name: "Continue" }).click();
    await expect(setup).toHaveAccessibleName("Choose a model");
    // The models Atoll offers, by their makers, with what each costs, starting at the one it suggests: those
    // the models file lists, one of them added after Atoll shipped, but none of Workers AI's, as Cloudflare
    // didn't let the token list them.
    const menu = setup.getByRole("combobox", { name: "Model" });
    await expect(menu.getByRole("option")).toHaveText(FILE_MODELS);
    await expect(setup).toContainText(
      "Workers AI's models aren't listed, as Cloudflare didn't let the API token list them. Add the Workers AI Read permission to it in the Cloudflare dashboard.",
    );
    await expect(menu).toHaveValue(HAIKU.id);
    await setup.getByRole("button", { name: "Save" }).click();

    // AI Gateway's Anthropic endpoint refuses a token without AI Gateway Run, which comes back to its field.
    await expect(setup).toHaveAccessibleName("Set up Cloudflare AI Gateway");
    await expect(setup.getByRole("alert")).toContainText("Add the AI Gateway Run permission to the token in the Cloudflare dashboard, then try again.");
    await setup.getByRole("textbox", { name: "API token" }).fill(AI_GATEWAY_ACCOUNT.apiToken);
    await setup.getByRole("button", { name: "Continue" }).click();
    // With the account's own token, Workers AI's models that take tools follow, which Cloudflare runs.
    await expect(menu.getByRole("option")).toHaveText([...FILE_MODELS, GEMMA_OPTION]);
    await expect(menu.locator("optgroup").last()).toHaveAttribute("label", "Workers AI");
    await expect(setup).not.toContainText("Workers AI's models aren't listed");
    await setup.getByRole("button", { name: "Save" }).click();
    await expect(setup).toHaveAccessibleName("Cloudflare AI Gateway is connected");
    await expect(setup).toContainText(HELLO);
    // Through AI Gateway's Anthropic endpoint, which takes the API token in AI Gateway's own header.
    expect(gateway.asked.at(-1)).toMatchObject({
      path: ANTHROPIC_PATH,
      authorization: undefined,
      aigAuthorization: `Bearer ${AI_GATEWAY_ACCOUNT.apiToken}`,
      body: { model: HAIKU.there, max_tokens: expect.any(Number) as unknown },
    });
    await setup.getByRole("button", { name: "Done" }).click();
    await expect(setup).toBeHidden();
    await expect(card).toContainText("Your custom agents use Cloudflare AI Gateway.");
    await expect(card.getByRole("switch", { name: "Cloudflare AI Gateway" })).toBeChecked();
    // No agent comes with it.
    await expect(agentsCard(page)).toHaveAttribute("aria-busy", "false");
    await expect(agentsCard(page).getByRole("listitem")).toHaveCount(0);

    // Atoll keeps it, and new agents start on the model chosen.
    await page.reload();
    await expect(card.getByRole("switch", { name: "Cloudflare AI Gateway" })).toBeChecked();
    await expect(await newAgentModel(page)).toHaveValue(HAIKU.id);
  });

  test("the administrator changes the model, keeping the API token, which Atoll asks through its provider's endpoint", async ({ page, request }) => {
    await setUpGateway(request, "openai/gpt-6.1-sol");
    const card = await openGateway(page);
    await card.getByRole("button", { name: "Change" }).click();

    const setup = page.getByRole("dialog");
    await expect(setup.getByRole("textbox", { name: "Account ID" })).toHaveValue(AI_GATEWAY_ACCOUNT.accountId);
    await expect(setup.getByRole("textbox", { name: "API token" })).toHaveValue("");
    await setup.getByRole("button", { name: "Continue" }).click();
    const menu = setup.getByRole("combobox", { name: "Model" });
    await expect(menu).toHaveValue("openai/gpt-6.1-sol");
    await menu.selectOption(SONNET);
    await setup.getByRole("button", { name: "Save" }).click();
    await expect(setup).toHaveAccessibleName("Cloudflare AI Gateway is connected");
    // Through AI Gateway's Anthropic endpoint, which takes the API token in AI Gateway's own header.
    expect(gateway.asked.at(-1)).toMatchObject({
      path: ANTHROPIC_PATH,
      authorization: undefined,
      aigAuthorization: `Bearer ${AI_GATEWAY_ACCOUNT.apiToken}`,
      body: { model: "claude-sonnet-5-5", max_tokens: expect.any(Number) as unknown },
    });
    await setup.getByRole("button", { name: "Done" }).click();
    await expect(await newAgentModel(page)).toHaveValue(SONNET);
  });

  test("the administrator chooses one of Workers AI's models, which Cloudflare runs, and Atoll asks it through Cloudflare's REST API", async ({ page, request }) => {
    await setUpGateway(request, HAIKU.id);
    const card = await openGateway(page);
    await card.getByRole("button", { name: "Change" }).click();

    const setup = page.getByRole("dialog");
    await setup.getByRole("button", { name: "Continue" }).click();
    const menu = setup.getByRole("combobox", { name: "Model" });
    await menu.selectOption(GEMMA.id);
    await expect(menu).toHaveAccessibleDescription(
      "Cloudflare runs this model on Workers AI, free for the account's first 10,000 Neurons each day, and beyond that on Workers Paid, at $0.10 for each million tokens it reads, and $0.30 for each million it writes. AI Gateway's credits pay for its searches of the web, and for the model too once the default gateway's Workers AI Billing is Unified billing. Open Workers AI in the Cloudflare dashboard",
    );
    await expect(setup.getByRole("link", { name: "Open Workers AI in the Cloudflare dashboard" })).toHaveAttribute(
      "href",
      `https://dash.cloudflare.com/${AI_GATEWAY_ACCOUNT.accountId}/ai/workers-ai`,
    );
    await setup.getByRole("button", { name: "Save" }).click();
    await expect(setup).toHaveAccessibleName("Cloudflare AI Gateway is connected");
    await expect(setup).toContainText(HELLO);
    // Through Cloudflare's REST API, which takes the API token as Cloudflare's API does, and the default gateway.
    expect(gateway.asked.at(-1)).toMatchObject({
      path: CHAT_PATH,
      authorization: `Bearer ${AI_GATEWAY_ACCOUNT.apiToken}`,
      gateway: "default",
      body: { model: GEMMA.id },
    });
    await setup.getByRole("button", { name: "Done" }).click();
    await expect(await newAgentModel(page)).toHaveValue(GEMMA.id);
  });

  test("the administrator disconnects AI Gateway, once they're sure", async ({ page, request }) => {
    await setUpGateway(request);
    const card = await openGateway(page);
    const gatewaySwitch = card.getByRole("switch", { name: "Cloudflare AI Gateway" });
    await expect(gatewaySwitch).toBeChecked();
    page.once("dialog", (dialog) => void dialog.accept());
    await gatewaySwitch.click();
    await expect(gatewaySwitch).not.toBeChecked();
    await expect(card).toContainText("Connect your Cloudflare account");
    await expect(agentsCard(page)).toBeHidden();

    // Disconnected, Atoll forgot the API token, so setting it up again needs one.
    await gatewaySwitch.click();
    const setup = page.getByRole("dialog");
    await expect(setup.getByRole("textbox", { name: "Account ID" })).toHaveValue(AI_GATEWAY_ACCOUNT.accountId);
    await expect(setup.getByRole("button", { name: "Continue" })).toBeDisabled();
  });
});

test.describe("Agents through AI Gateway", () => {
  test("the administrator lets an agent on one of Workers AI's models search the web, with Atoll's own tool on Cloudflare's Web Search API", async ({ page, request }) => {
    await setUpGateway(request, GEMMA.id);
    const scout = await makeAgent(request, "Scout", { model: GEMMA.id });
    await openAgent(page, scout.id);
    const webSearch = page.getByRole("switch", { name: "Search the web" });
    await expect(webSearch).not.toBeChecked();
    await expect(webSearch).toHaveAccessibleDescription(/^Scout answers from what its model learned in training\./);
    await webSearch.click();
    await saveAgent(page);
    await expect(rowOf(page, "Scout")).toContainText(`${GEMMA.name} · Searches the web · Every room`);
    // The model called Atoll's tool, which searched through the default gateway, and was told what it found, numbered.
    const searched = gateway.asked.findLast(({ path }) => path === `/accounts/${AI_GATEWAY_ACCOUNT.accountId}/ai/websearch/`);
    expect(searched).toMatchObject({
      authorization: `Bearer ${AI_GATEWAY_ACCOUNT.apiToken}`,
      body: { query: "Cloudflare AI Gateway", limit: 5, options: { gateway: { id: "default" } } },
    });
    const told = gateway.asked.findLast(({ path, body }) => path === CHAT_PATH && Array.isArray(body.tools))!;
    expect(told).toMatchObject({ body: { model: GEMMA.id, tools: [{ type: "function", function: { name: "web_search" } }] } });
    expect((told.body.messages as Array<{ role: string; content: string }>).at(-1)).toEqual(
      expect.objectContaining({ role: "tool", content: expect.stringContaining(`[1] ${SOURCE.title}\n${SOURCE.url}\n${FOUND}`) as unknown }),
    );
  });

  test("the administrator uploads a picture as an agent's avatar, which an open room shows at once, and removes it again", async ({ page, request }) => {
    await setUpGateway(request);
    const recap = await makeAgent(request, "Recap");
    await openAgent(page, recap.id);
    // The agent's answer in general, open in another tab.
    const room = await page.context().newPage();
    await useOwnAddress(room);
    await askInGeneral(room, "Recap", "Who's this?");
    const answersAvatar = room.getByRole("article").last().locator(`img[src^="/users/${recap.id}."]`);
    const before = (await answersAvatar.getAttribute("src"))!;

    await page.getByLabel("Upload the agent's avatar").setInputFiles(await drawnPicture(page, "robot.png", 640, 640));
    await saveAgent(page);
    // The room shows it without loading again, as the variant the administrator's browser made of it, 512×512.
    await expect(answersAvatar).not.toHaveAttribute("src", before);
    const variant = { type: await variantType(page), width: 512, height: 512 };
    await expect.poll(() => shownPicture(answersAvatar)).toEqual(variant);
    const uploaded = (await answersAvatar.getAttribute("src"))!;

    await rowOf(page, "Recap").getByRole("link", { name: "Edit Recap" }).click();
    await page.getByRole("button", { name: "Remove avatar" }).click();
    await saveAgent(page);
    await expect(answersAvatar).not.toHaveAttribute("src", uploaded);
    await expect.poll(async () => (await shownPicture(answersAvatar)).type).toMatch(/^image\/svg\+xml/);
    await room.close();
  });

  test("the administrator changes an agent's instructions and what Atoll adds around them, which the agent follows when it's mentioned", async ({ page, request }) => {
    await setUpGateway(request);
    const recap = await makeAgent(request, "Recap");
    await openAgent(page, recap.id);
    await page.getByRole("textbox", { name: "Instructions", exact: true }).fill("Answer in British English.");
    await saveAgent(page);
    // Between who the agent is and how the chat shows its answer.
    await askInGeneral(page, "Recap", "Colour or color?");
    expect(gateway.asked.at(-1)!.body.system).toMatch(/^You are Recap, [^\n]+\n\nAnswer in British English\.\n\nWrite in Markdown\.[\s\S]+\n\nYou're asked in the room "general"\./);

    await page.goto(`/account/agents/${recap.id}/edit`);
    await page.getByText("What Atoll adds around them").click();
    await page.getByRole("region", { name: "Modify with caution" }).getByRole("button", { name: "Modify" }).click();
    await page
      .getByRole("textbox", { name: "What Atoll adds around them" })
      .fill("You are {{name}}, the scribe of {{community}}.\n\n{{instructions}}\n\nYou're asked in {{where}}. Answer {{asker}} in at most {{words}} words.");
    await saveAgent(page);
    await askInGeneral(page, "Recap", "Colour or color?");
    expect(gateway.asked.at(-1)!.body.system).toMatch(
      /^You are Recap, the scribe of [^\n]+\.\n\nAnswer in British English\.\n\nYou're asked in the room "general"\. Answer "Ada Lovelace" in at most [\d,]+ words\.$/,
    );
  });

  test("the administrator sets how much an agent thinks and writes, which it asks its model so", async ({ page, request }) => {
    await setUpGateway(request, HAIKU.id);
    const recap = await makeAgent(request, "Recap", { model: HAIKU.id });
    await openAgent(page, recap.id);
    await choose(page.getByRole("group", { name: "Thinking" }), "Medium");
    await choose(page.getByRole("group", { name: "Answer length" }), "Short");
    await saveAgent(page);
    // Atoll keeps them.
    await page.goto(`/account/agents/${recap.id}/edit`);
    await expect(page.getByRole("group", { name: "Thinking" }).getByRole("radio", { name: "Medium" })).toBeChecked();
    await expect(page.getByRole("group", { name: "Answer length" }).getByRole("radio", { name: "Short" })).toBeChecked();

    await askInGeneral(page, "Recap", "How long is a fortnight?");
    const { body } = gateway.asked.at(-1)!;
    expect(body).toMatchObject({ model: HAIKU.there, thinking: { type: "adaptive" }, output_config: { effort: "medium" } });
    expect(body.system).toEqual(expect.stringContaining("in at most about 150 words."));
  });

  test("someone asks an agent something it searches the web for, and reads the pages its answer came from under it", async ({ page, request }) => {
    await setUpGateway(request);
    await makeAgent(request, "Scout", { webSearch: true });
    await openGeneral(page);
    await askAgent(page, "Scout", `What's AI Gateway? ${crypto.randomUUID().slice(0, 8)}`);

    // Its answer is what it said once it had searched, then the page it cites, linked.
    const answer = page.getByRole("article").filter({ hasText: FOUND });
    await expect(answer).toContainText(`${FOUND}Sources: ${SOURCE.title}`);
    await expect(answer).not.toContainText("I'll look that up.");
    await expect(answer.getByRole("link", { name: SOURCE.title })).toHaveAttribute("href", SOURCE.url);
    expect(gateway.asked.at(-1)!.body.system).toEqual(expect.stringContaining("You can search the web"));
  });

  test("someone asks an agent about something written in the room before, which it searches the room for, and answers with what it found", async ({ page, request }) => {
    await setUpGateway(request);
    await makeAgent(request, "Recap");
    // In a room of the test's own: the messages it writes would move general's first ones off its page.
    const room = await roomOfItsOwn(request, "Offsite");
    const headers = await asAdministrator(request);
    await useOwnAddress(page);
    await page.goto(`/rooms/${room.id}`);
    await signInAsAdministrator(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(room.name);

    const word = `lisbon${crypto.randomUUID().slice(0, 8)}`;
    const composer = editorField(page, "Write a message");
    await composer.pressSequentially(`The offsite is in ${word}`);
    await composer.press("Enter");
    await expect(page.getByRole("article").filter({ hasText: word })).toBeVisible();
    // The search index takes a message a moment after its room does.
    await expect.poll(async () => ((await (await request.get(`/api/searches?q=${word}`, { headers })).json()) as { matches: unknown[] }).matches.length).toBe(1);
    // The room moves on until that's no longer among the messages the agent reads with a question, which its search leaves out.
    for (let n = 1; n < ROOM_MESSAGES_READ; n++) {
      await composer.pressSequentially(`Onwards ${n}`);
      await composer.press("Enter");
    }
    await expect(page.getByRole("article").filter({ hasText: `Onwards ${ROOM_MESSAGES_READ - 1}` })).toBeVisible();

    await askAgent(page, "Recap", `${RECALL_QUESTION} ${word}`);

    // Its answer is what its model said once Atoll had run the search it called for.
    const answer = page.getByRole("article").filter({ hasText: RECALLED });
    await expect(answer).toContainText(`Ada Lovelace: The offsite is in ${word}`);
    await expect(answer).not.toContainText("I'll look.");
    await expect(answer.getByRole("heading", { level: 3 })).toHaveText(/^Recap Agent/);
    // Its model was asked twice: with the room's tools, and again with its call of the search and what it found.
    const [called, answered] = gateway.asked.slice(-2).map(({ body }) => body as { tools: Array<{ name: string }>; messages: Array<{ role: string; content: unknown }> });
    expect(called!.tools.map(({ name }) => name)).toEqual(["search_messages", "read_room", "read_thread"]);
    expect(answered!.messages.slice(called!.messages.length)).toEqual([
      { role: "assistant", content: [{ type: "text", text: "I'll look." }, { type: "tool_use", id: "toolu_e2e", name: "search_messages", input: { words: word } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_e2e", content: expect.stringContaining(`Ada Lovelace: The offsite is in ${word}`) }] },
    ]);
  });
});
