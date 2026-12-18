import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const Material = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findOne: vi.fn(),
  deleteOne: vi.fn(),
}));
vi.mock("@/models/material", () => ({ Material }));
const TopicProgress = vi.hoisted(() => ({ deleteMany: vi.fn() }));
vi.mock("@/models/topic-progress", () => ({ TopicProgress }));
// Runs the transaction callback directly; an error thrown inside it aborts, as in MongoDB.
vi.mock("@/lib/db", () => ({
  connectDb: vi.fn(),
  withTransaction: async (fn: (s: unknown) => Promise<void>) =>
    fn({ tx: true }),
}));
const consumeRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/services/rate-limit/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/rate-limit/rate-limit")
  >()),
  consumeRateLimit,
}));

import { createMaterial } from "@/services/materials/create-material";
import { deleteMaterial } from "@/services/materials/delete-material";
import { getMaterial } from "@/services/materials/get-material";
import { listMaterials } from "@/services/materials/list-materials";
import { updateMaterial } from "@/services/materials/update-material";

const ME = "507f1f77bcf86cd799439011";
const ID = "607f1f77bcf86cd799439012";
const id = (s: string) => ({ toString: () => s });

const doc = (over = {}) => ({
  _id: id(ID),
  title: "Notes",
  kind: "notes",
  charCount: 5,
  text: "hello",
  sections: [{ heading: "", text: "hello" }],
  save: vi.fn(),
  set: vi.fn(function (this: { sections: unknown }, k: string, v: unknown) {
    (this as Record<string, unknown>)[k] = v;
  }),
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  Material.create.mockImplementation(async (d) => ({ _id: id(ID), ...d }));
});

describe("createMaterial", () => {
  it("429 when the user has added too many materials this hour, before reading anything", async () => {
    const { ApiError } = await import("@/lib/errors");
    consumeRateLimit.mockRejectedValue(
      new ApiError(429, "RATE_LIMITED", "Too many attempts"),
    );
    await expect(
      createMaterial(ME, { title: "T", kind: "notes", text: "hello" }),
    ).rejects.toMatchObject({ status: 429 });
    expect(consumeRateLimit).toHaveBeenCalledWith({
      key: `upload:${ME}`,
      max: 20,
      windowSec: 3600,
    });
    expect(Material.create).not.toHaveBeenCalled();
  });

  it("stores pasted text with cleaned text, sections and charCount", async () => {
    const out = await createMaterial(ME, {
      title: "T",
      kind: "notes",
      text: "1. A\n\nbody\n\n2. B\n\nmore  text",
    });
    const saved = Material.create.mock.calls[0][0];
    expect(saved).toMatchObject({
      userId: ME,
      sourceType: "text",
      charCount: saved.text.length,
    });
    expect(saved.text).toContain("more text");
    expect(out.sections.map((s: { heading: string }) => s.heading)).toEqual([
      "1. A",
      "2. B",
    ]);
    expect(out).not.toHaveProperty("text");
  });

  it("extracts a DOCX upload and keeps only the file name", async () => {
    const file = new File(
      [readFileSync("tests/fixtures/sample.docx")],
      "cv.docx",
    );
    await createMaterial(ME, { title: "CV", kind: "cv", file });
    expect(Material.create.mock.calls[0][0]).toMatchObject({
      sourceType: "docx",
      originalFileName: "cv.docx",
      kind: "cv",
    });
  });

  it("returns EMPTY_TEXT for a scanned PDF and saves nothing", async () => {
    const file = new File(
      [readFileSync("tests/fixtures/scanned.pdf")],
      "scan.pdf",
    );
    await expect(
      createMaterial(ME, { title: "S", kind: "notes", file }),
    ).rejects.toMatchObject({ code: "EMPTY_TEXT" });
    expect(Material.create).not.toHaveBeenCalled();
  });

  it("rejects text over 200,000 characters instead of cutting it", async () => {
    const text = "word ".repeat(50_000);
    await expect(
      createMaterial(ME, { title: "Big", kind: "notes", text }),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(Material.create).not.toHaveBeenCalled();
  });
});

describe("ownership in the query", () => {
  it("getMaterial queries by id AND userId and 404s when not found", async () => {
    Material.findOne.mockResolvedValue(null);
    await expect(getMaterial(ME, ID)).rejects.toMatchObject({ status: 404 });
    expect(Material.findOne).toHaveBeenCalledWith({ _id: ID, userId: ME });
  });

  it("a malformed id is also a 404, without touching the database", async () => {
    await expect(getMaterial(ME, "not-an-id")).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      updateMaterial(ME, "123", { title: "x" }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(deleteMaterial(ME, "zzz")).rejects.toMatchObject({
      status: 404,
    });
    expect(Material.findOne).not.toHaveBeenCalled();
  });

  it("updateMaterial and deleteMaterial 404 for someone else's material", async () => {
    Material.findOne.mockResolvedValue(null);
    await expect(updateMaterial(ME, ID, { title: "x" })).rejects.toMatchObject({
      status: 404,
    });
    Material.deleteOne.mockResolvedValue({ deletedCount: 0 });
    await expect(deleteMaterial(ME, ID)).rejects.toMatchObject({ status: 404 });
    expect(Material.deleteOne).toHaveBeenCalledWith(
      { _id: ID, userId: ME },
      { session: { tx: true } },
    );
    // Nothing else is deleted for a material that is not yours.
    expect(TopicProgress.deleteMany).not.toHaveBeenCalled();
  });
});

describe("getMaterial / updateMaterial / deleteMaterial", () => {
  it("returns text and sections for the owner", async () => {
    Material.findOne.mockResolvedValue(doc());
    expect(await getMaterial(ME, ID)).toMatchObject({ id: ID, text: "hello" });
  });

  it("recalculates sections and charCount when the text changes", async () => {
    const d = doc();
    Material.findOne.mockResolvedValue(d);
    const out = await updateMaterial(ME, ID, {
      text: "# One\n\naaa\n\n# Two\n\nbbbb",
    });
    expect(d.save).toHaveBeenCalled();
    expect(out.sections.map((s) => s.heading)).toEqual(["One", "Two"]);
    expect(out.charCount).toBe("# One\n\naaa\n\n# Two\n\nbbbb".length);
  });

  it("renames without touching the text", async () => {
    const d = doc();
    Material.findOne.mockResolvedValue(d);
    const out = await updateMaterial(ME, ID, { title: "New" });
    expect(out.title).toBe("New");
    expect(d.set).not.toHaveBeenCalled();
  });

  it("deletes the owner's material", async () => {
    Material.deleteOne.mockResolvedValue({ deletedCount: 1 });
    await expect(deleteMaterial(ME, ID)).resolves.toBeUndefined();
    // The material's topic scores go in the same transaction.
    expect(TopicProgress.deleteMany).toHaveBeenCalledWith(
      { userId: ME, materialId: ID },
      { session: { tx: true } },
    );
  });
});

describe("listMaterials", () => {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      _id: id(`70000000000000000000000${i}`),
      title: `m${i}`,
      kind: "notes",
      charCount: 1,
      createdAt: new Date(),
    }));
  const chain = (data: unknown[]) => {
    const q = {
      select: vi.fn(),
      sort: vi.fn(),
      limit: vi.fn(),
      lean: vi.fn().mockResolvedValue(data),
    };
    q.select.mockReturnValue(q);
    q.sort.mockReturnValue(q);
    q.limit.mockReturnValue(q);

    return q;
  };

  it("filters by owner, asks for one extra row, and returns a cursor when more exist", async () => {
    const q = chain(rows(3));
    Material.find.mockReturnValue(q);
    const out = await listMaterials(ME, { limit: 2 });
    expect(Material.find).toHaveBeenCalledWith({ userId: ME });
    expect(q.limit).toHaveBeenCalledWith(3);
    expect(out.items).toHaveLength(2);
    expect(out.nextCursor).toBe("700000000000000000000001");
    expect(out.items[0]).not.toHaveProperty("text");
  });

  it("has no cursor on the last page and applies the cursor to the query", async () => {
    Material.find.mockReturnValue(chain(rows(1)));
    const out = await listMaterials(ME, { limit: 2, cursor: ID });
    expect(Material.find).toHaveBeenCalledWith({
      userId: ME,
      _id: { $lt: ID },
    });
    expect(out.nextCursor).toBeNull();
  });
});
