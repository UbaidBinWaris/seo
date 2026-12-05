import { describe, expect, it } from "vitest";
import { classifyIntent } from "./intent";

describe("classifyIntent", () => {
  it("treats questions as learning, even when they mention prices", () => {
    expect(classifyIntent("how much does a wedding cake cost")).toBe("informational");
    expect(classifyIntent("What is fondant?")).toBe("informational");
  });

  it("treats where-to-buy questions as buying", () => {
    expect(classifyIntent("where to buy wedding cake")).toBe("transactional");
  });

  it("spots buying words", () => {
    expect(classifyIntent("wedding cake price list")).toBe("transactional");
    expect(classifyIntent("cake delivery near me")).toBe("transactional");
  });

  it("spots comparing words before buying words", () => {
    expect(classifyIntent("best cheap wedding cake shop")).toBe("commercial");
    expect(classifyIntent("buttercream vs fondant")).toBe("commercial");
  });

  it("spots navigational searches and brand names", () => {
    expect(classifyIntent("acme bakery login")).toBe("navigational");
    expect(classifyIntent("acme bakery islamabad", ["Acme Bakery"])).toBe("navigational");
  });

  it("understands Roman Urdu/Hindi and Spanish questions", () => {
    expect(classifyIntent("portfolio website kya hai")).toBe("informational");
    expect(classifyIntent("website kaise banaye")).toBe("informational");
    expect(classifyIntent("qué es un portafolio")).toBe("informational");
    expect(classifyIntent("wedding cake qeemat")).toBe("transactional");
  });

  it("treats templates as getting and tool words as comparing, after buying words", () => {
    expect(classifyIntent("portfolio website templates")).toBe("transactional");
    expect(classifyIntent("portfolio website builder")).toBe("commercial");
    expect(classifyIntent("generator price")).toBe("transactional");
    expect(classifyIntent("website builder guide")).toBe("informational");
  });

  it("matches whole words only", () => {
    expect(classifyIntent("bestow gifts")).toBeNull();
    expect(classifyIntent("bookshelf")).toBeNull();
  });

  it("returns null without a clear signal", () => {
    expect(classifyIntent("wedding cake islamabad")).toBeNull();
    expect(classifyIntent("   ")).toBeNull();
  });
});
