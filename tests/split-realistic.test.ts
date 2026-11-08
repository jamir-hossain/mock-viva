import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanText } from "@/services/materials/clean-text";
import { splitIntoSections } from "@/services/materials/split-sections";

const load = (name: string) =>
  cleanText(readFileSync(`tests/fixtures/materials/${name}.txt`, "utf8"));
const headings = (text: string) =>
  splitIntoSections(text).map((s) => s.heading);

describe("realistic study materials", () => {
  it("splits lecture notes at their plain Title Case headings", () => {
    expect(headings(load("lecture-notes"))).toEqual([
      "",
      "Memory Management",
      "Paging",
      "Segmentation",
      "Virtual Memory",
      "Page Replacement Algorithms",
      "Summary",
    ]);
  });

  it("splits a CV at Summary, Education, Experience, Projects and Skills", () => {
    expect(headings(load("cv"))).toEqual([
      "Jamir Hossain",
      "Summary",
      "Education",
      "Experience",
      "Projects",
      "Skills",
    ]);
  });

  it("splits a job description at its headings and its colon headings", () => {
    expect(headings(load("job-description"))).toEqual([
      "",
      "About the Role",
      "Responsibilities:",
      "Requirements:",
      "Nice to Have",
      "What We Offer",
    ]);
  });

  it("keeps each section's own text, so a question can be traced to it", () => {
    const sections = splitIntoSections(load("cv"));
    const education = sections.find((s) => s.heading === "Education")!;
    expect(education.text).toContain("Example University");
    expect(education.text).not.toContain("Acme Ltd");
    const experience = sections.find((s) => s.heading === "Experience")!;
    expect(experience.text).toContain("Acme Ltd");
    expect(experience.text).toContain("- Built REST APIs");
  });

  it("falls back to length chunks for an essay without headings", () => {
    const sections = splitIntoSections(load("essay-no-headings"));
    expect(sections.every((s) => s.heading === "")).toBe(true);
    expect(sections.map((s) => s.text).join("\n\n")).toContain("steam engine");
  });
});

describe("what must NOT become a heading", () => {
  const filler =
    "This sentence is long enough to count as body text for the section.";

  it("a Title Case line in the middle of a paragraph", () => {
    const text = `Intro text that explains the topic in a full sentence.\nAnother Short Line\n${filler}`;
    expect(splitIntoSections(text)).toHaveLength(1);
  });

  it("a contact line, a sentence, and a bullet", () => {
    const text = [
      "Dhaka | a@b.com",
      "",
      `Short Name Line\n${filler}`,
      "",
      "- Built Something Great",
      filler,
      "",
      "This Is A Sentence That Ends With A Full Stop.",
      filler,
    ].join("\n");
    // Only "Short Name Line" qualifies, and one heading is not enough to split by headings.
    expect(headings(text)).toEqual([""]);
  });

  it("a list of short items, because the next line is not body text", () => {
    const text = "Apples\nOranges\nBananas\n\nPears\nGrapes\nPlums";
    expect(headings(text)).toEqual([""]);
  });

  it("a long line, however it is capitalised", () => {
    const long =
      "The Introduction To The Whole Field Of Operating Systems And Their Many Parts";
    expect(headings(`${long}\n${filler}\n\n${long}\n${filler}`)).toEqual([""]);
  });

  it("a colon line that is not a heading: a sentence or a long phrase", () => {
    const text = `Note that this matters:\n${filler}\n\nThe following long explanation introduces something big:\n${filler}`;
    expect(headings(text)).toEqual([""]);
  });
});
