import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const m = vi.hoisted(() => ({
  Report: { findOne: vi.fn(), find: vi.fn() },
  Dispute: { create: vi.fn(), find: vi.fn(), findByIdAndUpdate: vi.fn() },
  Plan: { find: vi.fn() },
  User: { find: vi.fn() },
  requireUser: vi.fn(),
  requireAdmin: vi.fn(),
}));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/dispute", () => ({ Dispute: m.Dispute }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireUser: m.requireUser,
  requireAdmin: m.requireAdmin,
}));

import { POST as CREATE } from "@/app/api/reports/[id]/disputes/route";
import { GET as LIST } from "@/app/api/admin/disputes/route";
import { PATCH as UPDATE } from "@/app/api/admin/disputes/[id]/route";
import { createDispute } from "@/services/disputes/create-dispute";
import { listDisputes } from "@/services/admin/list-disputes";
import { updateDispute } from "@/services/admin/update-dispute";

const ME = "507f1f77bcf86cd799439011";
const RID = "607f1f77bcf86cd799439012";
const SID = "707f1f77bcf86cd799439013";
const DID = "807f1f77bcf86cd799439014";
const id = (s: string) => ({ toString: () => s });
const select = (v: unknown) => ({ select: () => Promise.resolve(v) });
const lean = (v: unknown) => ({
  select: () => ({ lean: () => Promise.resolve(v) }),
});

const report = {
  _id: id(RID),
  sessionId: id(SID),
  questionResults: [
    { questionId: "q1", asked: true },
    { questionId: "q2", asked: false },
  ],
};
const input = { questionId: "q1", comment: "I covered both points" };

beforeEach(() => {
  vi.resetAllMocks();
  m.requireUser.mockResolvedValue({ id: ME, role: "student" });
  m.requireAdmin.mockResolvedValue({ id: "a1", role: "owner" });
});

describe("createDispute", () => {
  it("flags an asked question of the user's own report", async () => {
    m.Report.findOne.mockReturnValue(select(report));
    m.Dispute.create.mockResolvedValue({ _id: id(DID), status: "open" });
    expect(await createDispute(ME, RID, input)).toEqual({
      id: DID,
      status: "open",
    });
    // Ownership is in the query.
    expect(m.Report.findOne).toHaveBeenCalledWith({ _id: RID, userId: ME });
    expect(m.Dispute.create).toHaveBeenCalledWith({
      reportId: report._id,
      sessionId: report.sessionId,
      userId: ME,
      questionId: "q1",
      comment: "I covered both points",
    });
  });

  it("404 for someone else's report or a malformed id", async () => {
    m.Report.findOne.mockReturnValue(select(null));
    await expect(createDispute(ME, RID, input)).rejects.toMatchObject({
      status: 404,
    });
    await expect(createDispute(ME, "nope", input)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("400 for a question that was not asked or does not exist", async () => {
    m.Report.findOne.mockReturnValue(select(report));
    for (const questionId of ["q2", "q99"]) {
      await expect(
        createDispute(ME, RID, { ...input, questionId }),
      ).rejects.toMatchObject({
        status: 400,
        fields: { questionId: expect.any(String) },
      });
    }
    expect(m.Dispute.create).not.toHaveBeenCalled();
  });

  it("409 when the question was flagged already (also for two simultaneous requests)", async () => {
    m.Report.findOne.mockReturnValue(select(report));
    m.Dispute.create.mockRejectedValue(
      Object.assign(new Error("dup"), { code: 11000 }),
    );
    await expect(createDispute(ME, RID, input)).rejects.toMatchObject({
      status: 409,
    });
  });

  it("lets other errors through", async () => {
    m.Report.findOne.mockReturnValue(select(report));
    m.Dispute.create.mockRejectedValue(new Error("db down"));
    await expect(createDispute(ME, RID, input)).rejects.toThrow("db down");
  });
});

describe("POST /api/reports/{id}/disputes", () => {
  const ctx = { params: Promise.resolve({ id: RID }) };
  const post = (body: unknown) =>
    new Request("http://x", { method: "POST", body: JSON.stringify(body) });

  it("401 without a login, before reading the body", async () => {
    m.requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    expect((await CREATE(post(input), ctx)).status).toBe(401);
    expect(m.Report.findOne).not.toHaveBeenCalled();
  });

  it("400 for an empty or too long comment and a missing question", async () => {
    expect((await CREATE(post({ ...input, comment: "  " }), ctx)).status).toBe(
      400,
    );
    expect(
      (await CREATE(post({ ...input, comment: "x".repeat(501) }), ctx)).status,
    ).toBe(400);
    expect((await CREATE(post({ comment: "hi" }), ctx)).status).toBe(400);
  });

  it("201 on success, with the logged-in user's id", async () => {
    m.Report.findOne.mockReturnValue(select(report));
    m.Dispute.create.mockResolvedValue({ _id: id(DID), status: "open" });
    const res = await CREATE(post(input), ctx);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: DID, status: "open" });
    expect(m.Report.findOne).toHaveBeenCalledWith({ _id: RID, userId: ME });
  });
});

describe("listDisputes", () => {
  const chain = (rows: unknown[]) => {
    const c: Record<string, unknown> = {};
    c.sort = () => c;
    c.limit = () => c;
    c.lean = () => Promise.resolve(rows);

    return c;
  };
  const dispute = {
    _id: id(DID),
    reportId: id(RID),
    sessionId: id(SID),
    userId: id(ME),
    questionId: "q1",
    comment: "unfair",
    status: "open",
    createdAt: new Date("2026-11-10"),
  };

  it("joins the question, the score and the student, and never reads expected points", async () => {
    m.Dispute.find.mockReturnValue(chain([dispute]));
    m.Report.find.mockReturnValue(
      lean([
        {
          _id: id(RID),
          questionResults: [{ questionId: "q1", score: 3, feedback: "weak" }],
        },
      ]),
    );
    m.Plan.find.mockReturnValue(
      lean([
        {
          sessionId: id(SID),
          questions: [{ id: "q1", topic: "ACID", question: "What is ACID?" }],
        },
      ]),
    );
    m.User.find.mockReturnValue(
      lean([{ _id: id(ME), name: "Ann", email: "a@x.com" }]),
    );

    const out = await listDisputes({ limit: 20, status: "open" });
    expect(out.items).toEqual([
      {
        id: DID,
        status: "open",
        createdAt: dispute.createdAt,
        sessionId: SID,
        questionId: "q1",
        question: "What is ACID?",
        topic: "ACID",
        score: 3,
        feedback: "weak",
        comment: "unfair",
        user: { name: "Ann", email: "a@x.com" },
      },
    ]);
    expect(m.Dispute.find).toHaveBeenCalledWith({ status: "open" });
    expect(JSON.stringify(m.Plan.find.mock.results)).not.toMatch(
      /expectedPoints/,
    );
  });

  it("pages with a cursor and shows missing joins as null", async () => {
    m.Dispute.find.mockReturnValue(
      chain([dispute, { ...dispute, _id: id("907f1f77bcf86cd799439015") }]),
    );
    m.Report.find.mockReturnValue(lean([]));
    m.Plan.find.mockReturnValue(lean([]));
    m.User.find.mockReturnValue(lean([]));
    const out = await listDisputes({ limit: 1, cursor: DID });
    expect(out.items).toHaveLength(1);
    expect(out.nextCursor).toBe(DID);
    expect(out.items[0]).toMatchObject({
      question: null,
      score: null,
      user: null,
    });
    expect(m.Dispute.find).toHaveBeenCalledWith({ _id: { $lt: DID } });
  });
});

describe("updateDispute", () => {
  it("sets the status, and 404s for an unknown dispute", async () => {
    m.Dispute.findByIdAndUpdate.mockResolvedValue({
      _id: id(DID),
      status: "reviewed",
    });
    expect(await updateDispute(DID, { status: "reviewed" })).toEqual({
      id: DID,
      status: "reviewed",
    });
    m.Dispute.findByIdAndUpdate.mockResolvedValue(null);
    await expect(updateDispute(DID, { status: "open" })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("admin dispute routes", () => {
  const forbid = () =>
    m.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Admins only"),
    );
  const patch = (body: unknown) =>
    new Request("http://x", { method: "PATCH", body: JSON.stringify(body) });
  const ctx = (i = DID) => ({ params: Promise.resolve({ id: i }) });

  it("403 for a student, before any work", async () => {
    forbid();
    expect(
      (await LIST(new Request("http://x/api/admin/disputes"))).status,
    ).toBe(403);
    expect((await UPDATE(patch({ status: "reviewed" }), ctx())).status).toBe(
      403,
    );
    expect(m.Dispute.find).not.toHaveBeenCalled();
    expect(m.Dispute.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("GET 400 for a bad status, 200 otherwise", async () => {
    expect(
      (await LIST(new Request("http://x/api/admin/disputes?status=nope")))
        .status,
    ).toBe(400);
    m.Dispute.find.mockReturnValue({
      sort: () => ({ limit: () => ({ lean: async () => [] }) }),
    });
    m.Report.find.mockReturnValue(lean([]));
    m.Plan.find.mockReturnValue(lean([]));
    m.User.find.mockReturnValue(lean([]));
    expect(
      (await LIST(new Request("http://x/api/admin/disputes?status=open")))
        .status,
    ).toBe(200);
  });

  it("PATCH 400 for a bad id or status, 200 otherwise", async () => {
    expect(
      (await UPDATE(patch({ status: "reviewed" }), ctx("nope"))).status,
    ).toBe(400);
    expect((await UPDATE(patch({ status: "closed" }), ctx())).status).toBe(400);
    m.Dispute.findByIdAndUpdate.mockResolvedValue({
      _id: id(DID),
      status: "reviewed",
    });
    expect((await UPDATE(patch({ status: "reviewed" }), ctx())).status).toBe(
      200,
    );
  });
});
