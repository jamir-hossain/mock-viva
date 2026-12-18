import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  User: { countDocuments: vi.fn(), find: vi.fn() },
  Session: { countDocuments: vi.fn(), find: vi.fn(), aggregate: vi.fn() },
  Dispute: { countDocuments: vi.fn(), find: vi.fn() },
  Report: { find: vi.fn() },
  Plan: { find: vi.fn() },
}));
vi.mock("@/models/user", () => m);
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/dispute", () => ({ Dispute: m.Dispute }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));

import { listCostsPage } from "@/services/admin/list-costs-page";
import { listDisputesPage } from "@/services/admin/list-disputes-page";
import { listUsersPage } from "@/services/admin/list-users-page";

const id = (s: string) => ({ toString: () => s });
const params = { search: "", page: 1, perPage: 10 };

// find(...).select().sort().skip().limit().lean()
const chain = (rows: unknown[]) => {
  const c: Record<string, unknown> = {};
  for (const k of ["select", "sort", "skip", "limit"]) c[k] = vi.fn(() => c);
  c.lean = async () => rows;

  return c;
};

beforeEach(() => vi.resetAllMocks());

describe("listUsersPage", () => {
  const user = {
    _id: id("u1"),
    name: "Ann",
    email: "ann@x.com",
    role: "student",
    isDisabled: false,
    periodStart: new Date(),
    secondsUsedThisPeriod: 0,
    monthlyMinuteAllowance: 60,
  };

  it("returns one page with totals and no password hash", async () => {
    m.User.countDocuments.mockResolvedValue(25);
    const c = chain([user]);
    m.User.find.mockReturnValue(c);
    const out = await listUsersPage({ ...params, page: 2 }, "/admin/users");
    expect(out.total).toBe(25);
    expect(out.current_page).toBe(2);
    expect(out.from).toBe(11);
    expect(out.data[0]).toMatchObject({ id: "u1", email: "ann@x.com" });
    expect(c.skip).toHaveBeenCalledWith(10);
    expect(c.select).toHaveBeenCalledWith("-passwordHash");
  });

  it("escapes the search text", async () => {
    m.User.countDocuments.mockResolvedValue(0);
    m.User.find.mockReturnValue(chain([]));
    await listUsersPage({ ...params, search: "a.b(" }, "/admin/users");
    const filter = m.User.countDocuments.mock.calls[0][0];
    expect(filter.$or[0].name.$regex).toBe("a\\.b\\(");
  });

  it("clamps a page past the end", async () => {
    m.User.countDocuments.mockResolvedValue(12);
    const c = chain([user]);
    m.User.find.mockReturnValue(c);
    const out = await listUsersPage({ ...params, page: 99 }, "/admin/users");
    expect(out.current_page).toBe(2);
    expect(c.skip).toHaveBeenCalledWith(10);
  });

  it("handles an empty list", async () => {
    m.User.countDocuments.mockResolvedValue(0);
    m.User.find.mockReturnValue(chain([]));
    const out = await listUsersPage(params, "/admin/users");
    expect(out.data).toEqual([]);
    expect(out.from).toBeNull();
    expect(out.last_page).toBe(1);
  });
});

describe("listCostsPage", () => {
  const session = {
    _id: id("s1"),
    userId: id("u1"),
    createdAt: new Date("2026-11-08"),
    mode: "viva",
    language: "en",
    status: "completed",
    secondsUsed: 120,
    voiceProvider: "gemini",
    voiceModel: "live",
    cost: { planUsd: 0.01, voiceUsd: 0.02, evaluationUsd: 0.01, totalUsd: 0.04, unpriced: [] },
  };

  it("returns rows with ISO dates, the student and totals", async () => {
    m.Session.countDocuments.mockResolvedValue(1);
    m.Session.find.mockReturnValue(chain([session]));
    m.Session.aggregate.mockResolvedValue([
      { totalUsd: 0.04, planUsd: 0.01, voiceUsd: 0.02, evaluationUsd: 0.01, unpricedSessions: 0, seconds: 120 },
    ]);
    m.User.find.mockReturnValue(chain([{ _id: id("u1"), name: "Ann", email: "ann@x.com" }]));
    const { list, totals } = await listCostsPage(params, "/admin/costs");
    expect(list.data[0]).toMatchObject({
      createdAt: "2026-11-08T00:00:00.000Z",
      user: { name: "Ann", email: "ann@x.com" },
      voice: "gemini/live",
      totalUsd: 0.04,
    });
    expect(totals).toMatchObject({ sessions: 1, totalUsd: 0.04, minutes: 2 });
  });

  it("searches by student and clamps the page", async () => {
    m.User.find
      .mockReturnValueOnce(chain([{ _id: id("u1") }]))
      .mockReturnValue(chain([]));
    m.Session.countDocuments.mockResolvedValue(0);
    m.Session.find.mockReturnValue(chain([]));
    m.Session.aggregate.mockResolvedValue([]);
    const { list } = await listCostsPage({ ...params, search: "ann", page: 5 }, "/admin/costs");
    expect(m.Session.countDocuments.mock.calls[0][0].userId.$in).toHaveLength(1);
    expect(list.current_page).toBe(1);
  });

  it("is empty with zero totals", async () => {
    m.Session.countDocuments.mockResolvedValue(0);
    m.Session.find.mockReturnValue(chain([]));
    m.Session.aggregate.mockResolvedValue([]);
    const { list, totals } = await listCostsPage(params, "/admin/costs");
    expect(list.data).toEqual([]);
    expect(totals.totalUsd).toBe(0);
  });
});

describe("listDisputesPage", () => {
  const dispute = {
    _id: id("d1"),
    status: "open",
    createdAt: new Date("2026-11-08"),
    sessionId: id("s1"),
    reportId: id("r1"),
    userId: id("u1"),
    questionId: "q1",
    comment: "Too harsh",
  };

  function mockRelated() {
    m.Report.find.mockReturnValue(chain([
      { _id: id("r1"), questionResults: [{ questionId: "q1", score: 4, feedback: "thin" }] },
    ]));
    m.Plan.find.mockReturnValue(chain([
      { sessionId: id("s1"), questions: [{ id: "q1", topic: "Norms", question: "What is a norm?" }] },
    ]));
    m.User.find.mockReturnValue(chain([{ _id: id("u1"), name: "Ann", email: "ann@x.com" }]));
  }

  it("joins question, score and student; filters by status", async () => {
    m.Dispute.countDocuments.mockResolvedValue(1);
    m.Dispute.find.mockReturnValue(chain([dispute]));
    mockRelated();
    const out = await listDisputesPage(params, "/admin/disputes", { status: "open" });
    expect(m.Dispute.countDocuments).toHaveBeenCalledWith({ status: "open" });
    expect(out.data[0]).toMatchObject({
      id: "d1",
      question: "What is a norm?",
      score: 4,
      user: { name: "Ann", email: "ann@x.com" },
    });
  });

  it("searches comment or student, and clamps the page", async () => {
    m.User.find.mockReturnValueOnce(chain([{ _id: id("u1") }]));
    m.Dispute.countDocuments.mockResolvedValue(0);
    m.Dispute.find.mockReturnValue(chain([]));
    const out = await listDisputesPage({ ...params, search: "ann", page: 3 }, "/admin/disputes");
    expect(m.Dispute.countDocuments.mock.calls[0][0].$or).toHaveLength(2);
    expect(out.current_page).toBe(1);
  });

  it("is empty without loading related data", async () => {
    m.Dispute.countDocuments.mockResolvedValue(0);
    m.Dispute.find.mockReturnValue(chain([]));
    const out = await listDisputesPage(params, "/admin/disputes");
    expect(out.data).toEqual([]);
    expect(m.Report.find).not.toHaveBeenCalled();
  });
});
