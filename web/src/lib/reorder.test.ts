import { describe, expect, it } from "vitest";
import { applyMove, moveCard, moveSection } from "./reorder";

const make = (...ids: string[]) => ids.map((_id, i) => ({ _id, group: _id[0], order: i + 1 }));
const apps = make("a1", "a2", "a3", "b1", "b2");

describe("moveCard", () => {
  it("takes the other card's place within a section, both ways", () => {
    expect(moveCard(apps, "a1", "a3", false)).toEqual({ ids: ["a2", "a3", "a1", "b1", "b2"] });
    expect(moveCard(apps, "a3", "a1", true)).toEqual({ ids: ["a3", "a1", "a2", "b1", "b2"] });
  });
  it("goes before or after a card in another section and changes section", () => {
    expect(moveCard(apps, "a1", "b1", false)).toEqual({ ids: ["a2", "a3", "a1", "b1", "b2"], moved: { id: "a1", group: "b" } });
    expect(moveCard(apps, "a1", "b2", true)).toEqual({ ids: ["a2", "a3", "b1", "b2", "a1"], moved: { id: "a1", group: "b" } });
  });
  it("keeps the section order when sections are interleaved", () => {
    expect(moveCard(make("a1", "b1", "a2", "b2"), "a1", "a2", false)?.ids).toEqual(["a2", "a1", "b1", "b2"]);
  });
  it("can empty a section", () => {
    const list = make("a1", "b1");
    expect(applyMove(list, moveCard(list, "a1", "b1", true)!).map((a) => a._id + a.group)).toEqual(["b1b", "a1b"]);
  });
  it("ignores drops on itself or unknown cards", () => {
    expect(moveCard(apps, "a1", "a1", false)).toBeNull();
    expect(moveCard(apps, "a1", "zz", false)).toBeNull();
  });
});

describe("moveSection", () => {
  it("moves all of a section's cards", () => {
    expect(moveSection(apps, "b", "a")).toEqual({ ids: ["b1", "b2", "a1", "a2", "a3"] });
    expect(moveSection(apps, "a", "a")).toBeNull();
  });
});

describe("applyMove", () => {
  it("renumbers and sorts without changing the original", () => {
    const out = applyMove(apps, moveCard(apps, "a1", "b1", false)!);
    expect(out.map((a) => [a._id, a.group, a.order])).toEqual([["a2", "a", 1], ["a3", "a", 2], ["a1", "b", 3], ["b1", "b", 4], ["b2", "b", 5]]);
    expect(apps[0]).toEqual({ _id: "a1", group: "a", order: 1 });
  });
});
