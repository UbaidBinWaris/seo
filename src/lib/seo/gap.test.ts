import { describe, expect, it } from "vitest";
import { findKeywordGaps, keywordTokens } from "./gap";

describe("keywordTokens", () => {
  it("drops filler words and folds plurals", () => {
    expect(keywordTokens("Best Wedding Cakes in Lahore!")).toEqual(["wedding", "cake", "lahore"]);
    expect(keywordTokens("cake bakeries vs glass")).toEqual(["cake", "bakery", "glass"]);
  });
});

describe("findKeywordGaps", () => {
  const theirs = [
    { keyword: "wedding cakes lahore" },
    { keyword: "chocolate fudge cake recipe" },
    { keyword: "birthday cake delivery" },
    { keyword: "the best" },
  ];

  it("keeps keywords none of your phrases cover", () => {
    const gaps = findKeywordGaps(theirs, ["Custom Wedding Cake in Lahore | Acme", "chocolate cake recipe"]);
    expect(gaps.map((g) => g.keyword)).toEqual(["birthday cake delivery"]);
  });

  it("needs most of the words in one phrase, not spread across several", () => {
    const gaps = findKeywordGaps([{ keyword: "birthday cake delivery" }], ["birthday party ideas", "cake delivery prices"]);
    expect(gaps).toHaveLength(1);
  });

  it("treats everything as a gap when you have nothing yet", () => {
    expect(findKeywordGaps(theirs, [])).toHaveLength(3);
  });
});
