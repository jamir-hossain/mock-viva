import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const model = () => ({ deleteMany: vi.fn(), find: vi.fn(), exists: vi.fn() });

  return {
    User: { findById: vi.fn(), deleteOne: vi.fn(), countDocuments: vi.fn() },
    Session: model(),
    Material: model(),
    Plan: model(),
    Report: model(),
    Dispute: model(),
    TopicProgress: model(),
    Turn: model(),
    Recording: model(),
    verifyPassword: vi.fn(),
    deleteRecordingFiles: vi.fn(),
    withTransaction: vi.fn(),
    requireUser: vi.fn(),
    deleteAccount: vi.fn(),
  };
});
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/material", () => ({ Material: m.Material }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/dispute", () => ({ Dispute: m.Dispute }));
vi.mock("@/models/topic-progress", () => ({ TopicProgress: m.TopicProgress }));
vi.mock("@/models/turn", () => ({ Turn: m.Turn }));
vi.mock("@/models/recording", () => ({ Recording: m.Recording }));
vi.mock("@/services/auth/password", () => ({
  verifyPassword: m.verifyPassword,
}));
vi.mock("@/services/recordings/delete-recording-files", () => ({
  deleteRecordingFiles: m.deleteRecordingFiles,
}));
vi.mock("@/lib/db", () => ({
  connectDb: vi.fn(),
  withTransaction: m.withTransaction,
}));

import { deleteAccount } from "@/services/users/delete-account";

const lean = (v: unknown) => ({
  select: () => ({ lean: () => Promise.resolve(v) }),
});

beforeEach(() => {
  vi.resetAllMocks();
  m.User.findById.mockReturnValue({
    select: () => Promise.resolve({ passwordHash: "hash" }),
  });
  m.verifyPassword.mockResolvedValue(true);
  m.Session.exists.mockResolvedValue(null);
  m.Session.find.mockReturnValue(lean([{ _id: "s1" }, { _id: "s2" }]));
  m.Recording.find.mockReturnValue(
    lean([{ storageKey: "recordings/u1/s1.webm" }]),
  );
  // Runs the callback like the real helper (a transaction object is passed to every write).
  m.withTransaction.mockImplementation((fn: (tx: unknown) => Promise<void>) =>
    fn("tx"),
  );
});

describe("deleteAccount", () => {
  it("removes every record of the user in one transaction, then the files", async () => {
    await deleteAccount("u1", { password: "pw" });

    expect(m.Turn.deleteMany).toHaveBeenCalledWith(
      { sessionId: { $in: ["s1", "s2"] } },
      { session: "tx" },
    );
    expect(m.Plan.deleteMany).toHaveBeenCalledWith(
      { sessionId: { $in: ["s1", "s2"] } },
      { session: "tx" },
    );
    for (const model of [
      m.Dispute,
      m.Report,
      m.Recording,
      m.Session,
      m.Material,
    ]) {
      expect(model.deleteMany).toHaveBeenCalledWith(
        { userId: "u1" },
        { session: "tx" },
      );
    }
    expect(m.User.deleteOne).toHaveBeenCalledWith(
      { _id: "u1" },
      { session: "tx" },
    );
    expect(m.deleteRecordingFiles).toHaveBeenCalledWith([
      "recordings/u1/s1.webm",
    ]);
  });

  it("404 when the user no longer exists", async () => {
    m.User.findById.mockReturnValue({ select: () => Promise.resolve(null) });
    await expect(deleteAccount("u1", { password: "pw" })).rejects.toMatchObject(
      { status: 404 },
    );
  });

  it("400 with a field error for a wrong password, and deletes nothing", async () => {
    m.verifyPassword.mockResolvedValue(false);
    await expect(
      deleteAccount("u1", { password: "bad" }),
    ).rejects.toMatchObject({
      status: 400,
      fields: { password: "Incorrect password" },
    });
    expect(m.withTransaction).not.toHaveBeenCalled();
    expect(m.deleteRecordingFiles).not.toHaveBeenCalled();
  });

  it("409 for the only owner, and deletes nothing", async () => {
    m.User.findById.mockReturnValue({
      select: () => Promise.resolve({ passwordHash: "hash", role: "owner" }),
    });
    m.User.countDocuments.mockResolvedValue(0);
    await expect(deleteAccount("u1", { password: "pw" })).rejects.toMatchObject(
      {
        status: 409,
        code: "INVALID_STATUS",
      },
    );
    expect(m.User.countDocuments).toHaveBeenCalledWith({
      role: "owner",
      _id: { $ne: "u1" },
      isDisabled: false,
    });
    expect(m.withTransaction).not.toHaveBeenCalled();
  });

  it("an owner may delete their account when another active owner exists", async () => {
    m.User.findById.mockReturnValue({
      select: () => Promise.resolve({ passwordHash: "hash", role: "owner" }),
    });
    m.User.countDocuments.mockResolvedValue(1);
    await deleteAccount("u1", { password: "pw" });
    expect(m.User.deleteOne).toHaveBeenCalled();
  });

  it("409 while a call or evaluation is in progress", async () => {
    m.Session.exists.mockResolvedValue({ _id: "s1" });
    await expect(deleteAccount("u1", { password: "pw" })).rejects.toMatchObject(
      { status: 409, code: "INVALID_STATUS" },
    );
    expect(m.withTransaction).not.toHaveBeenCalled();
  });

  it("an error in a later write aborts: the error propagates and no file is deleted", async () => {
    m.User.deleteOne.mockRejectedValue(new Error("write failed"));
    await expect(deleteAccount("u1", { password: "pw" })).rejects.toThrow(
      "write failed",
    );
    expect(m.deleteRecordingFiles).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/me", () => {
  beforeEach(() => {
    vi.doMock("@/lib/auth", () => ({ requireUser: m.requireUser }));
    vi.doMock("@/services/users/delete-account", () => ({
      deleteAccount: m.deleteAccount,
    }));
    vi.doMock("@/services/users/get-me", () => ({ getMe: vi.fn() }));
    vi.doMock("@/services/users/update-me", () => ({ updateMe: vi.fn() }));
    vi.resetModules();
  });
  const req = (b: unknown) =>
    new Request("http://localhost/api/me", {
      method: "DELETE",
      body: JSON.stringify(b),
    });

  it("401 without a session, before reading the body", async () => {
    // Same module instance as the route, so its `instanceof ApiError` check matches.
    const { ApiError } = await import("@/lib/errors");
    m.requireUser.mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Please log in"),
    );
    const { DELETE } = await import("@/app/api/me/route");
    expect((await DELETE(req({ password: "pw" }))).status).toBe(401);
    expect(m.deleteAccount).not.toHaveBeenCalled();
  });

  it("400 without a password", async () => {
    m.requireUser.mockResolvedValue({ id: "u1", role: "student" });
    const { DELETE } = await import("@/app/api/me/route");
    expect((await DELETE(req({}))).status).toBe(400);
  });

  it("204 on success, using the logged-in user's id", async () => {
    m.requireUser.mockResolvedValue({ id: "u1", role: "student" });
    m.deleteAccount.mockResolvedValue(undefined);
    const { DELETE } = await import("@/app/api/me/route");
    const res = await DELETE(req({ password: "pw" }));
    expect(res.status).toBe(204);
    expect(m.deleteAccount).toHaveBeenCalledWith("u1", { password: "pw" });
  });
});
