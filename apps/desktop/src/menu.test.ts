import type { MenuItemConstructorOptions } from "electron";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const electron = vi.hoisted(() => ({ template: [] as MenuItemConstructorOptions[], opened: [] as string[] }));

vi.mock("electron", () => ({
  app: { name: "Atoll", isPackaged: false },
  shell: { openPath: async (file: string) => (electron.opened.push(file), "") },
  BrowserWindow: { getFocusedWindow: () => null },
  Menu: {
    buildFromTemplate: (template: MenuItemConstructorOptions[]) => {
      electron.template = template;
      return {};
    },
  },
  dialog: { showMessageBox: async () => ({ response: 0 }) },
}));

const PLATFORM = Object.getOwnPropertyDescriptor(process, "platform")!;
const UPDATES: MenuItemConstructorOptions = { label: "Check for Updates…" };

/** The menus the app has on `platform`, with `updates` where it updates itself. */
async function menusOn(platform: NodeJS.Platform, updates?: MenuItemConstructorOptions): Promise<MenuItemConstructorOptions[]> {
  Object.defineProperty(process, "platform", { ...PLATFORM, value: platform });
  vi.resetModules();
  const { applicationMenu } = await import("./menu.ts");
  applicationMenu([], undefined, { addSite: () => {}, showSite: () => {}, removeSite: () => {} }, updates);
  return electron.template;
}

/** What `menu` holds, each item by its role, its type where it has no role, or its label. */
function itemsOf(menu: MenuItemConstructorOptions | undefined): (string | undefined)[] {
  return (menu?.submenu as MenuItemConstructorOptions[]).map(({ role, type, label }) => role ?? (type === "separator" ? type : label));
}

afterEach(() => {
  Object.defineProperty(process, "platform", PLATFORM);
});

describe("applicationMenu", () => {
  it("puts the item for updates after About in a Mac's app menu", async () => {
    const [appMenu, ...rest] = await menusOn("darwin", UPDATES);
    expect(appMenu?.label).toBe("Atoll");
    expect(itemsOf(appMenu)).toEqual(["about", "separator", "Check for Updates…", "separator", "services", "separator", "hide", "hideOthers", "unhide", "separator", "quit"]);
    expect(itemsOf(rest.find(({ role }) => role === "help"))).toEqual(["Atoll Help", "Licenses"]);
  });

  it("keeps a Mac's app menu as Electron's own where the app doesn't update itself", async () => {
    const [appMenu] = await menusOn("darwin");
    expect(itemsOf(appMenu)).toEqual(["about", "separator", "services", "separator", "hide", "hideOthers", "unhide", "separator", "quit"]);
  });

  it.each(["win32", "linux"] as const)("puts the item for updates at the end of Help on %s", async (platform) => {
    const menus = await menusOn(platform, UPDATES);
    expect(menus[0]?.label).toBe("File");
    expect(itemsOf(menus.find(({ role }) => role === "help"))).toEqual(["Atoll Help", "Licenses", "separator", "Check for Updates…"]);
  });

  it("leaves Help as it is on Windows and Linux where the app doesn't update itself", async () => {
    const menus = await menusOn("linux");
    expect(itemsOf(menus.find(({ role }) => role === "help"))).toEqual(["Atoll Help", "Licenses"]);
  });

  it("opens the LICENSE from Help > Licenses", async () => {
    const menus = await menusOn("linux");
    const help = menus.find(({ role }) => role === "help")?.submenu as MenuItemConstructorOptions[];
    help.find(({ label }) => label === "Licenses")?.click?.(undefined as never, undefined, undefined as never);
    expect(electron.opened).toEqual([path.join(import.meta.dirname, "LICENSE.txt")]);
  });
});
