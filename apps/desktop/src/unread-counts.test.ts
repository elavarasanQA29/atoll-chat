import { describe, expect, it } from "vitest";
import { UnreadCounts } from "./unread-counts.ts";

describe("UnreadCounts", () => {
  it("adds up every site's count, each once however many of its pages say it", () => {
    const counts = new UnreadCounts<string>();
    expect(counts.total()).toBe(0);
    counts.set("fairview's window", "fairview", 2);
    counts.set("a room fairview's page opened", "fairview", 2);
    counts.set("birchwood's window", "birchwood", 3);
    expect(counts.total()).toBe(5);

    // A page that hasn't heard yet that a conversation was read counts it until it does.
    counts.set("fairview's window", "fairview", 1);
    expect(counts.total()).toBe(5);
    counts.set("a room fairview's page opened", "fairview", 1);
    expect(counts.total()).toBe(4);
  });

  it("forgets a page that leaves or closes", () => {
    const counts = new UnreadCounts<string>();
    counts.set("fairview's window", "fairview", 2);
    counts.set("birchwood's window", "birchwood", 3);
    counts.drop("birchwood's window");
    expect(counts.total()).toBe(2);
    counts.drop("birchwood's window");
    counts.drop("fairview's window");
    expect(counts.total()).toBe(0);
  });
});
