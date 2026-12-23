import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_ID, PRODUCT_NAME, THEME_COLOR, THEME_COLOR_DARK } from "./brand.ts";

const desktop = path.join(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(desktop, file), "utf8");
/** A top-level `key: value` of electron-builder.yml. */
const builder = (key: string) => read("electron-builder.yml").match(new RegExp(`^${key}: (.+)$`, "m"))?.[1];

describe("the brand", () => {
  it("is what package.json and electron-builder.yml name the app", () => {
    const pkg = JSON.parse(read("package.json")) as { productName: string; desktopName: string };
    expect(pkg.productName).toBe(PRODUCT_NAME);
    expect(pkg.desktopName).toBe("atoll-chat.desktop");
    expect(builder("productName")).toBe(PRODUCT_NAME);
    expect(builder("appId")).toBe(APP_ID);
    expect(builder("copyright")).toBe("Released under the MIT License");
  });

  it("is what the app's own pages show", () => {
    expect(read("src/pages/add-site.html")).toContain(`<h1>Add an ${PRODUCT_NAME} site</h1>`);
    expect(read("src/pages/page.css")).toContain(`--primary: ${THEME_COLOR};`);
    expect(read("src/pages/page.css")).toContain(`--primary: ${THEME_COLOR_DARK};`);
  });

  it("packages the root LICENSE, which Help > Licenses opens", () => {
    expect(fs.existsSync(path.join(desktop, "../../LICENSE"))).toBe(true);
    expect(read("electron-builder.yml")).toMatch(/^extraResources:\r?\n\s+- from: \.\.\/\.\.\/LICENSE\r?\n\s+to: LICENSE\.txt$/m);
  });
});
