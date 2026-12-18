import { deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";

const pdf = vi.hoisted(() => ({
  getDocumentProxy: vi.fn(),
  extractText: vi.fn(),
}));
vi.mock("unpdf", () => pdf);

import { extractTextFromFile } from "@/services/materials/extract-text";
import { assertSafeZip } from "@/services/materials/zip-limits";

// Builds a real ZIP (deflate) so the central directory is exactly what a bomb would have.
function makeZip(entries: { name: string; size: number }[]): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, size } of entries) {
    const data = deflateRawSync(Buffer.alloc(size)); // zeros: compresses ~1000x
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, data);

    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(8, 10);
    head.writeUInt32LE(data.length, 20);
    head.writeUInt32LE(size, 24);
    head.writeUInt16LE(nameBuf.length, 28);
    head.writeUInt32LE(offset, 42);
    central.push(head, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...parts, directory, end]));
}

const MB = 1024 * 1024;

describe("assertSafeZip", () => {
  it("accepts a normal document", () => {
    expect(() =>
      assertSafeZip(makeZip([{ name: "word/document.xml", size: 2 * MB }])),
    ).not.toThrow();
  });

  it("rejects one entry that expands too far", () => {
    const zip = makeZip([{ name: "word/document.xml", size: 41 * MB }]);
    expect(zip.length).toBeLessThan(1 * MB); // small on disk, large when opened
    expect(() => assertSafeZip(zip)).toThrow(/too much data/);
  });

  it("rejects many entries that add up to too much", () => {
    const zip = makeZip(
      Array.from({ length: 3 }, (_, i) => ({ name: `f${i}`, size: 35 * MB })),
    );
    expect(() => assertSafeZip(zip)).toThrow(/too much data/);
  });

  it("rejects too many entries", () => {
    const zip = makeZip(
      Array.from({ length: 2001 }, (_, i) => ({ name: `f${i}`, size: 1 })),
    );
    expect(() => assertSafeZip(zip)).toThrow(/too much data/);
  });

  it("rejects ZIP64 markers and damaged archives", () => {
    const zip = makeZip([{ name: "a", size: 10 }]);
    const view = new DataView(zip.buffer, zip.byteOffset);
    view.setUint16(zip.length - 22 + 10, 0xffff, true);
    expect(() => assertSafeZip(zip)).toThrow(/too much data/);

    expect(() => assertSafeZip(new Uint8Array(100))).toThrow(/damaged/);
    const cut = makeZip([{ name: "a", size: 10 }]);
    const v = new DataView(cut.buffer, cut.byteOffset);
    v.setUint32(cut.length - 22 + 16, cut.length - 5, true); // directory offset points past the end
    expect(() => assertSafeZip(cut)).toThrow(/damaged/);
  });
});

describe("extractTextFromFile limits", () => {
  afterEach(() => vi.useRealTimers());

  it("rejects a DOCX bomb with 400 FILE_TOO_LARGE before decompressing it", async () => {
    const zip = makeZip([{ name: "word/document.xml", size: 60 * MB }]);
    const file = new File([zip as BlobPart], "bomb.docx");
    await expect(extractTextFromFile(file)).rejects.toMatchObject({
      status: 400,
      code: "FILE_TOO_LARGE",
    });
  });

  const pdfFile = () =>
    new File(["%PDF-1.7 fake"], "big.pdf", { type: "application/pdf" });
  const destroy = vi.fn();

  it("rejects a PDF with too many pages without reading the text", async () => {
    pdf.getDocumentProxy.mockResolvedValue({
      numPages: 301,
      loadingTask: { destroy },
    });
    await expect(extractTextFromFile(pdfFile())).rejects.toMatchObject({
      status: 400,
      code: "FILE_TOO_LARGE",
    });
    expect(pdf.extractText).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalled();
  });

  it("gives up on a file that takes too long to read", async () => {
    vi.useFakeTimers();
    pdf.getDocumentProxy.mockReturnValue(new Promise(() => {})); // never finishes
    const result = extractTextFromFile(pdfFile());
    const assertion = expect(result).rejects.toMatchObject({
      status: 400,
      code: "UNSUPPORTED_FILE",
      message: expect.stringMatching(/too long/),
    });
    await vi.advanceTimersByTimeAsync(31_000);
    await assertion;
  });
});
