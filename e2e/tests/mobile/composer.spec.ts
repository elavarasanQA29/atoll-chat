import { cookieHeader, editorField, openRoom, signInAs } from "../../fixtures";
import { expect, openKeyboard, test } from "./fixtures";

test.beforeEach(async ({ page, session }) => {
  await signInAs(page, session);
});

test("Enter starts a new line on a phone, and Send posts", async ({ page, room }) => {
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  await composer.tap();
  // Phone keyboards have no Shift+Enter, so Enter has to start the new paragraph.
  await page.keyboard.type("First line");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second line");
  await expect(composer.locator("p")).toHaveText(["First line", "Second line"]);
  await expect(page.getByRole("article")).toHaveCount(0);

  await page.getByRole("button", { name: "Send Message" }).tap();
  await expect(page.getByRole("article").filter({ hasText: "First line" })).toContainText("Second line");
  await expect(composer).toHaveText("");
});

test("sending keeps the keyboard up", async ({ page, room }) => {
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  await composer.tap();
  await page.keyboard.type("Hello");
  // A blur would drop the keyboard and, with resizes-content, resize the whole page twice.
  await composer.evaluate((field) => field.addEventListener("blur", () => field.setAttribute("data-blurred", "")));
  await page.getByRole("button", { name: "Send Message" }).tap();
  await expect(page.getByRole("article").filter({ hasText: "Hello" })).toBeVisible();
  await expect(composer).toBeFocused();
  await expect(composer).not.toHaveAttribute("data-blurred");
});

test("the composer keeps its size as its editor loads, so the timeline doesn't move under a tap", async ({ page, room }) => {
  // The editor's code loads once the room has shown its messages. Holding it shows the composer without it.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/rich-text-editor-[^/]+\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  const timeline = page.getByRole("log", { name: `Messages in ${room.name}` });
  await expect(composer).toHaveCount(0);
  const before = await timeline.boundingBox();

  release();
  await expect(composer).toBeVisible();
  expect(await timeline.boundingBox()).toEqual(before);
});

test("tapping anywhere in the text area of the composer focuses it", async ({ page, room }) => {
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  const box = (await composer.boundingBox())!;
  await expect(composer).not.toBeFocused();
  await page.touchscreen.tap(box.x + 4, box.y + 4);
  await expect(composer).toBeFocused();
});

test("the composer and the newest message stay in view when the keyboard opens", async ({ page, room, participant, screenIsFine }) => {
  const ada = await participant("Ada");
  for (let i = 1; i <= 30; i++) await ada.say(`Message ${i}`);
  await openRoom(page, room);
  const newest = page.getByText("Message 30", { exact: true });
  await expect(newest).toBeInViewport();

  const composer = editorField(page, "Write a message");
  await composer.tap();
  await openKeyboard(page);

  await expect(composer).toBeFocused();
  await expect(composer).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Send Message" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("navigation", { name: "Page" })).toBeInViewport({ ratio: 1 });
  const { width, height } = page.viewportSize()!;
  // In landscape the keyboard leaves room for little more than the header and the composer.
  if (height > width) await expect(newest).toBeInViewport({ ratio: 1 });

  await page.keyboard.type("Sent with the keyboard up");
  await page.getByRole("button", { name: "Send Message" }).tap();
  const sent = page.getByRole("article").filter({ hasText: "Sent with the keyboard up" });
  if (height > width) await expect(sent).toBeInViewport({ ratio: 1 });
  await expect(composer).toBeFocused();
  await screenIsFine();
});

test("the people @ lists show above the text, fit the phone, each big enough to tap, and a tap mentions one", async ({ page, request, room, participant, screenIsFine }) => {
  // A word only this test's people have in their names, as everyone is in the room.
  const tag = crypto.randomUUID().slice(0, 8);
  const bea = await participant(`Bea ${tag}`);
  // With a username nearly as long as one can be, which the list shows after her name.
  const username = `beatrice_${tag}_hq`;
  const changed = await request.patch("/api/users/me/profile", { data: { username }, headers: { Cookie: cookieHeader(bea.session) } });
  expect(changed.status(), await changed.text()).toBe(200);
  await participant(`Cy ${tag}`);
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  await composer.tap();
  await page.keyboard.type(`Hi @${tag}`);
  const people = page.getByRole("listbox").getByRole("option");
  await expect(people).toHaveText([`Bea ${tag} @${username}`, `Cy ${tag}`]);
  // Above the line being written: two would fit under it, where the keyboard and the home indicator cover them.
  const line = (await composer.locator("p").first().boundingBox())!;
  const list = (await page.getByRole("listbox").boundingBox())!;
  expect(list.y + list.height).toBeLessThan(line.y + line.height);
  await screenIsFine();

  await people.filter({ hasText: "Cy" }).tap();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(composer.getByText(`Cy ${tag}`, { exact: true })).toBeVisible();
  await expect(composer).toBeFocused();

  // Sent, the mention's avatar links to Cy's page, as small as the line it sits in, as a link in a sentence is.
  await page.getByRole("button", { name: "Send Message" }).tap();
  const mention = page.getByRole("article").getByRole("link", { name: `Cy ${tag}` });
  await expect(mention).toBeVisible();
  await screenIsFine();
});

test("Manage drafts is beside Send where the row has room for it, and in + on narrow phones, the buttons keeping to one line", async ({ page, room, screenIsFine }) => {
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  await composer.tap();
  await page.keyboard.type("A thought");
  const button = (name: string) => page.locator("form.composer").getByRole("button", { name, exact: true, includeHidden: true });
  // A phone 360px wide or less has a card narrower than seven fingertip-sized buttons, 320px, so room for six.
  const inRow = page.viewportSize()!.width > 360;
  await expect(button("Manage drafts")).toBeVisible({ visible: inRow });
  for (const name of ["Attach", "Run shortcut", ...(inRow ? ["Manage drafts"] : []), "Send Message"]) {
    expect((await button(name).boundingBox())!.y, name).toBe((await button("Show formatting").boundingBox())!.y);
  }
  await screenIsFine();

  await button(inRow ? "Manage drafts" : "Attach").tap();
  await expect(page.getByRole("group", { name: "Drafts in this room" }).getByRole("menuitemradio")).toHaveText(["A thought"]);
  await screenIsFine();
  await page.getByRole("menuitem", { name: "Save as draft" }).tap();
  await expect(composer).toHaveText("");
  await expect(page.getByRole("button", { name: "Send Message" })).toHaveAttribute("data-empty");
});

test("Manage drafts keeps its place beside Send in a card as narrow as fingers' seven buttons, as their row has no lines", async ({ page, room }) => {
  await openRoom(page, room);
  await editorField(page, "Write a message").tap();
  await page.keyboard.type("A thought");
  const button = (name: string) => page.locator("form.composer").getByRole("button", { name, exact: true, includeHidden: true });
  // A card 323px across inside has room for seven fingertip-sized buttons, 320px, though a mouse's row, with lines
  // between its nine, gives Manage drafts way under 326px.
  await page.locator("form.composer").evaluate((form) => {
    const card = getComputedStyle(form.querySelector(".\\@container")!);
    const sides = [card.paddingLeft, card.paddingRight, card.borderLeftWidth, card.borderRightWidth].reduce((sum, side) => sum + parseFloat(side), 0);
    form.style.inlineSize = `${323 + sides}px`;
  });
  await expect(button("Manage drafts")).toBeVisible();
  for (const name of ["Attach", "Run shortcut", "Manage drafts", "Send Message"]) {
    expect((await button(name).boundingBox())!.y, name).toBe((await button("Show formatting").boundingBox())!.y);
  }
});

test("the emoji picker's search isn't focused on a phone until tapped, then searching picks where the cursor is", async ({ page, room }) => {
  await openRoom(page, room);
  const composer = editorField(page, "Write a message");
  await composer.tap();
  await page.keyboard.type("Party ");
  await page.locator("form.composer").getByRole("button", { name: "Emoji", exact: true }).tap();
  const picker = page.getByRole("dialog", { name: "Emoji" });
  // Loaded, as its emoji showing says: browsable at once, with no keyboard raised over them.
  await expect(picker.getByRole("gridcell", { name: "Grinning face", exact: true })).toBeVisible();
  await expect(picker.getByLabel("Search all emoji")).not.toBeFocused();
  await picker.getByLabel("Search all emoji").tap();
  await expect(picker.getByLabel("Search all emoji")).toBeFocused();
  await picker.getByLabel("Search all emoji").fill("party popper");
  await picker.getByRole("gridcell", { name: "Party popper", exact: true }).tap();
  await expect(picker).toBeHidden();
  await expect(composer).toHaveText("Party 🎉");
  await expect(composer).toBeFocused();
});

test("the formatting row scrolls on one line on a phone, its last button reachable, without the page scrolling sideways", async ({ page, room, screenIsFine }) => {
  await openRoom(page, room);
  await editorField(page, "Write a message").tap();
  const toolbar = page.locator("form.composer").getByRole("toolbar", { name: "Formatting" });
  // Hidden to begin with on a touch screen, as its keyboard leaves the composer little room.
  await page.locator("form.composer").getByRole("button", { name: "Show formatting", exact: true }).tap();
  await expect(toolbar).toBeVisible();
  const toolbarWrapper = toolbar.locator("..");
  const [leftCue, rightCue] = [toolbarWrapper.locator("[data-scroll-cue='left']"), toolbarWrapper.locator("[data-scroll-cue='right']")];
  const { width, height } = page.viewportSize()!;
  if (height > width) {
    // Upright, the fingertip-sized buttons are wider than the card: one scrolling line, not wrapped lines.
    expect(await toolbar.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
    // More buttons offscreen to the right, cued there; none yet to the left.
    await expect(rightCue).toBeVisible();
    await expect(leftCue).toBeHidden();
    const [row, cue] = [(await toolbar.boundingBox())!, (await rightCue.boundingBox())!];
    expect(Math.abs(cue.y - row.y), "right cue top").toBeLessThanOrEqual(1);
    expect(Math.abs(cue.y + cue.height - (row.y + row.height)), "right cue bottom").toBeLessThanOrEqual(1);
    expect(Math.abs(cue.x + cue.width - (row.x + row.width)), "right cue right").toBeLessThanOrEqual(1);
  }
  const divider = toolbar.getByRole("button", { name: "Divider", exact: true });
  await divider.scrollIntoViewIfNeeded();
  await expect(divider).toBeInViewport();
  if (height > width) {
    await expect(leftCue).toBeVisible();
    await toolbar.evaluate((row) => row.scrollTo({ left: row.scrollWidth }));
    await expect(rightCue).toBeHidden();
  }
  const bold = (await toolbar.getByRole("button", { name: "Bold", exact: true }).boundingBox())!;
  expect((await divider.boundingBox())!.y).toBe(bold.y);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await screenIsFine();
});
