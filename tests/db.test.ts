import { beforeEach, describe, expect, it, vi } from "vitest";

const connect = vi.fn();
vi.mock("mongoose", () => ({ default: { connect } }));

describe("connectDb", () => {
  beforeEach(() => {
    vi.resetModules();
    connect.mockReset();
    delete (globalThis as { mongooseCache?: unknown }).mongooseCache;
    process.env.MONGODB_URI = "mongodb://localhost/test";
  });

  it("connects once and reuses the cached connection", async () => {
    connect.mockResolvedValue({ ok: true });
    const { connectDb } = await import("@/lib/db");
    await connectDb();
    await connectDb();
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("throws when MONGODB_URI is missing", async () => {
    delete process.env.MONGODB_URI;
    const { connectDb } = await import("@/lib/db");
    await expect(connectDb()).rejects.toThrow("MONGODB_URI");
  });

  it("retries after a failed connection", async () => {
    connect
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ ok: true });
    const { connectDb } = await import("@/lib/db");
    await expect(connectDb()).rejects.toThrow("boom");
    await expect(connectDb()).resolves.toEqual({ ok: true });
  });
});
