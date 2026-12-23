import type { APIRequestContext, Page } from "@playwright/test";
import { editorField, expect, signInAsAdministrator, test, useOwnAddress, type TestRoom } from "../../fixtures";
import { asAdministrator, forgetGateway, makeAgent, setUpGateway } from "./agents";
import { ANTHROPIC_PATH, JOIN_IN_QUESTION, JOINED_IN, startFakeGateway, takesTurn, type FakeGateway } from "./fake-gateway";

// AI in the conversation, on a room's settings: the AI agent an administrator picks there,
// reads every message people write in the room, and once the conversation goes quiet, joins in when it
// can help, without anyone mentioning it, on the second test server, through the AI Gateway this spec
// fakes. Each test starts with AI Gateway set up on Claude Sonnet 5.5, and leaves no agents, and it disconnected.

/** Long enough for a room's conversation to go quiet, which takes three seconds, and for the agent to take its turn there. */
const TURN_TAKEN = { timeout: 20_000 };

let gateway: FakeGateway;
test.beforeAll(async () => void (gateway = await startFakeGateway()));
test.afterAll(() => gateway.close());
test.beforeEach(({ request }) => setUpGateway(request));
test.afterEach(({ request }) => forgetGateway(request));

/** An open room of the test's own, which an agent in every room is in, as everyone active is in an open room. */
async function roomOfItsOwn(request: APIRequestContext): Promise<TestRoom> {
  const created = await request.post("/api/rooms", { data: { kind: "open", name: `Beta ${crypto.randomUUID().slice(0, 8)}` }, headers: await asAdministrator(request) });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { room: TestRoom }).room;
}

/** The turns agents have taken in rooms' conversations, as AI Gateway was asked them, in order. */
const turnsTaken = () => gateway.asked.filter(({ body }) => takesTurn(body));

/** AI in the conversation, on the room's settings `page` shows, which is a menu for an administrator. */
const listenerField = (page: Page) => page.getByRole("button", { name: "AI in the conversation" });

/** Picks `name` in AI in the conversation, on the room's settings `page` shows. */
async function pickListener(page: Page, name: string): Promise<void> {
  await listenerField(page).click();
  await page.getByRole("menu").getByRole("menuitemradio", { name }).click();
}

/** Writes `text` in the room `page` shows, and sends it. */
async function write(page: Page, text: string): Promise<void> {
  const composer = editorField(page, "Write a message");
  await composer.pressSequentially(text);
  await composer.press("Enter");
}

test.describe("AI in the conversation", () => {
  test("an administrator makes an agent part of a room's conversation in its settings, where it reads every message, and once the room goes quiet joins in when it can help and says nothing otherwise, until they pick nobody", async ({ page, request }) => {
    await makeAgent(request, "Recap");
    const room = await roomOfItsOwn(request);
    await useOwnAddress(page);
    await page.goto(`/rooms/opens/${room.id}/edit`);
    await signInAsAdministrator(page);

    // Nobody's in the room's conversation, and Ada, an administrator, can pick nobody or Recap, the one AI agent in the room.
    const field = listenerField(page);
    await expect(field).toHaveText("Nobody");
    await expect(field).toHaveAccessibleDescription("Pick an AI agent to read every message in this room and join in when it can help.");
    await field.click();
    await expect(page.getByRole("menu").getByRole("menuitemradio")).toHaveText(["Nobody", "Recap"]);
    await page.getByRole("menu").getByRole("menuitemradio", { name: "Recap" }).click();
    await expect(field).toHaveText("Recap");
    await expect(field).toHaveAccessibleDescription("Recap reads every message in this room and joins in when it can help.");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    // Saved, the room's header says Recap joins in.
    await expect(page.getByRole("heading", { level: 1, name: room.name })).toBeVisible();
    const joinsIn = page.getByRole("navigation", { name: "Page" }).getByText("Recap joins in");
    await expect(joinsIn).toBeVisible();

    // Ada says good morning, which Recap reads once the room has gone quiet, and has nothing to add to.
    await write(page, "Morning, everyone!");
    await expect.poll(() => turnsTaken().length, TURN_TAKEN).toBe(1);

    // She asks something it can help with, which it answers once the room's quiet again, though nobody mentioned it.
    await write(page, JOIN_IN_QUESTION);
    const answer = page.getByRole("article").last();
    await expect(answer).toContainText(JOINED_IN, TURN_TAKEN);
    await expect(answer.getByRole("heading", { level: 3 })).toHaveText(/^Recap/);
    // It said nothing to her good morning, so the room has her two messages and its answer.
    await expect(page.getByRole("article")).toHaveCount(3);
    const turn = turnsTaken().at(-1)!;
    expect(turn).toMatchObject({ path: ANTHROPIC_PATH, body: { model: "claude-sonnet-5-5" } });
    expect(turn.body.system).toContain(`You're part of the conversation in the room "${room.name}"`);
    expect((turn.body.messages as Array<{ role: string; content: string }>).at(-1)).toEqual({ role: "user", content: `Ada Lovelace: Morning, everyone!\n\nAda Lovelace: ${JOIN_IN_QUESTION}` });

    // Ada picks nobody, and the header no longer says Recap joins in.
    await page.goto(`/rooms/opens/${room.id}/edit`);
    await expect(field).toHaveText("Recap");
    await pickListener(page, "Nobody");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: room.name })).toBeVisible();
    await expect(joinsIn).toHaveCount(0);
  });
});
