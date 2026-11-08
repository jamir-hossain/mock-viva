import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  cleanText,
  removeRepeatedEdgeLines,
} from "@/services/materials/clean-text";
import { extractTextFromFile } from "@/services/materials/extract-text";
import { splitIntoSections } from "@/services/materials/split-sections";

const fixture = (name: string, type = "application/octet-stream") =>
  new File([readFileSync(`tests/fixtures/${name}`)], name, { type });

describe("cleanText", () => {
  it("normalizes whitespace, line breaks and invisible characters", () => {
    expect(cleanText("a \t b\r\n\r\n\r\n\r\nc d​")).toBe("a b\n\nc d");
  });

  it("drops standalone page numbers but keeps numbers inside sentences", () => {
    expect(cleanText("Intro\nPage 3 of 10\n4\nHas 4 items")).toBe(
      "Intro\nHas 4 items",
    );
  });
});

describe("removeRepeatedEdgeLines", () => {
  const pages = [1, 2, 3, 4].map(
    (n) => `ACME Lecture Notes\nBody ${"x".repeat(n)}\nConfidential page ${n}`,
  );

  it("removes headers and footers that repeat across pages", () => {
    const out = removeRepeatedEdgeLines(pages).join("|");
    expect(out).not.toMatch(/ACME|Confidential/);
    expect(out).toMatch(/Body x/);
  });

  it("leaves short documents alone", () => {
    expect(removeRepeatedEdgeLines(pages.slice(0, 2))).toEqual(
      pages.slice(0, 2),
    );
  });
});

describe("splitIntoSections", () => {
  it("splits on numbered headings", () => {
    const sections = splitIntoSections(
      "1. Intro\n\nSome text here.\n\n1.1 Details\n\nMore text without a title.",
    );
    expect(sections.map((s) => s.heading)).toEqual(["1. Intro", "1.1 Details"]);
    expect(sections[1].text).toBe("More text without a title.");
  });

  it("splits on markdown headings and strips the hashes", () => {
    const sections = splitIntoSections("# One\n\naaa\n\n## Two\n\nbbb");
    expect(sections.map((s) => s.heading)).toEqual(["One", "Two"]);
  });

  it("finds numbered headings in PDF-style text that has no blank lines", () => {
    const pdfText = [
      "1. Database Normalization",
      "Normalization organizes tables to reduce redundancy.",
      "It is done through normal forms such as 1NF and 3NF.",
      "2. Transactions",
      "A transaction is a unit of work that follows ACID.",
    ].join("\n");
    expect(splitIntoSections(pdfText).map((s) => s.heading)).toEqual([
      "1. Database Normalization",
      "2. Transactions",
    ]);
  });

  it("does not make a heading out of a numbered line in the middle of a sentence", () => {
    const text =
      "Intro text here\n2. not after a sentence end\nmore text without ending\n1. Real Title\nBody.";
    // "2. not..." follows a line with no sentence ending, so it stays body text.
    expect(splitIntoSections(text)).toHaveLength(1);
  });

  it("does not treat a sentence as a heading", () => {
    const sections = splitIntoSections(
      "1. Intro\n\nbody\n\nThis is a long sentence that ends.\n\nmore",
    );
    expect(sections).toHaveLength(1);
  });

  it("chunks heading-less text at about 3,000 characters on paragraph boundaries", () => {
    const paragraph = "word ".repeat(100).trim(); // 499 characters
    const sections = splitIntoSections(Array(20).fill(paragraph).join("\n\n"));
    expect(sections.length).toBeGreaterThan(2);
    for (const s of sections) {
      expect(s.heading).toBe("");
      expect(s.text.length).toBeLessThanOrEqual(3000);
    }
  });

  it("cuts one huge paragraph instead of keeping it whole", () => {
    const sections = splitIntoSections("word ".repeat(2000).trim());
    expect(sections.length).toBeGreaterThan(2);
  });
});

describe("extractTextFromFile", () => {
  it("reads a text PDF and keeps the headings", async () => {
    const { text, sourceType } = await extractTextFromFile(
      fixture("sample-text.pdf"),
    );
    expect(sourceType).toBe("pdf");
    expect(text).toMatch(/Normalization/);
    expect(text).toMatch(/ACID/);
  });

  it("reads a DOCX", async () => {
    const { text, sourceType } = await extractTextFromFile(
      fixture("sample.docx"),
    );
    expect(sourceType).toBe("docx");
    expect(text).toMatch(/TypeScript/);
  });

  it("returns EMPTY_TEXT for a scanned PDF with no text layer", async () => {
    await expect(
      extractTextFromFile(fixture("scanned.pdf")),
    ).rejects.toMatchObject({
      status: 400,
      code: "EMPTY_TEXT",
    });
  });

  it("rejects a file whose content does not match its name", async () => {
    const fake = new File(["just some text"], "notes.pdf", {
      type: "application/pdf",
    });
    await expect(extractTextFromFile(fake)).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE",
    });
    const renamed = new File(
      [readFileSync("tests/fixtures/sample.docx")],
      "x.pdf",
    );
    await expect(extractTextFromFile(renamed)).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE",
    });
  });

  it("rejects a damaged PDF", async () => {
    const broken = new File(["%PDF-1.4 garbage"], "broken.pdf");
    await expect(extractTextFromFile(broken)).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE",
    });
  });

  it("rejects a file over the size limit", async () => {
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.pdf");
    await expect(extractTextFromFile(big)).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });
  });
});
