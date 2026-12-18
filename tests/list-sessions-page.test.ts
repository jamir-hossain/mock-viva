import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  Session: { countDocuments: vi.fn(), find: vi.fn() },
  Material: { find: vi.fn() },
  Report: { find: vi.fn() },
  cleanupSessions: vi.fn(),
  scheduleEvaluation: vi.fn(),
}));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/material", () => ({ Material: m.Material }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/services/sessions/cleanup-sessions", () => ({
  cleanupSessions: m.cleanupSessions,
}));
vi.mock("@/services/evaluation/schedule-evaluation", () => ({
  scheduleEvaluation: m.scheduleEvaluation,
}));

import {
  listSessionsPage,
  parseHistoryMode,
} from "@/services/sessions/list-sessions-page";

const ME = "507f1f77bcf86cd799439011";
const id = (s: string) => ({ toString: () => s });
const params = { search: "", page: 1, perPage: 10 };

const row = (n: number, over = {}) => ({
  _id: id(`70000000000000000000000${n}`),
  mode: "viva",
  language: "en",
  durationSec: 300,
  status: "completed",
  secondsUsed: 240,
  materialIds: [id("m1")],
  createdAt: new Date("2026-01-02T10:00:00Z"),
  updatedAt: new Date("2026-01-02T10:05:00Z"),
  ...over,
});

function mockSessions(rows: unknown[]) {
  const q = {
    sort: vi.fn(),
    skip: vi.fn(),
    limit: vi.fn(),
    lean: vi.fn().mockResolvedValue(rows),
  };
  q.sort.mockReturnValue(q);
  q.skip.mockReturnValue(q);
  q.limit.mockReturnValue(q);
  m.Session.find.mockReturnValue(q);

  return q;
}
const selectLean = (data: unknown[]) => ({
  select: () => ({ lean: async () => data }),
});

beforeEach(() => {
  vi.clearAllMocks();
  m.cleanupSessions.mockResolvedValue([]);
  m.Report.find.mockReturnValue(selectLean([]));
  m.Material.find.mockReturnValue(selectLean([{ _id: id("m1"), title: "Biology" }]));
});

describe("listSessionsPage", () => {
  it("returns one page with scores, material titles and ISO dates, owned by the user", async () => {
    m.Session.countDocuments.mockResolvedValue(12);
    const q = mockSessions([row(0), row(1)]);
    m.Report.find.mockReturnValue(
      selectLean([{ sessionId: id("700000000000000000000000"), overallScore: 81 }]),
    );

    const out = await listSessionsPage(ME, { ...params, perPage: 2 }, "/history");

    expect(m.Session.countDocuments).toHaveBeenCalledWith({ userId: ME });
    expect(q.skip).toHaveBeenCalledWith(0);
    expect(q.limit).toHaveBeenCalledWith(2);
    expect(out.total).toBe(12);
    expect(out.last_page).toBe(6);
    expect([out.from, out.to]).toEqual([1, 2]);
    expect(out.data.map((d) => d.overallScore)).toEqual([81, null]);
    expect(out.data[0].materialTitles).toEqual(["Biology"]);
    expect(out.data[0].createdAt).toBe("2026-01-02T10:00:00.000Z");
    // Scores are only read for the owner's sessions.
    expect(m.Report.find.mock.calls[0][0]).toMatchObject({ userId: ME });
  });

  it("filters by mode", async () => {
    m.Session.countDocuments.mockResolvedValue(0);
    mockSessions([]);
    await listSessionsPage(ME, params, "/history", { mode: "interview" });
    expect(m.Session.countDocuments).toHaveBeenCalledWith({
      userId: ME,
      mode: "interview",
    });
  });

  it("searches by material title, within the user's own materials", async () => {
    m.Material.find.mockReturnValueOnce(selectLean([{ _id: id("m1") }]));
    m.Session.countDocuments.mockResolvedValue(1);
    mockSessions([row(0)]);

    await listSessionsPage(ME, { ...params, search: "bio.logy" }, "/history");

    expect(m.Material.find.mock.calls[0][0]).toEqual({
      userId: ME,
      title: { $regex: "bio\\.logy", $options: "i" },
    });
    const filter = m.Session.countDocuments.mock.calls[0][0];
    expect(filter.userId).toBe(ME);
    expect(filter.materialIds.$in).toHaveLength(1);
  });

  it("clamps a page past the end to the last page", async () => {
    m.Session.countDocuments.mockResolvedValue(25);
    const q = mockSessions([row(0)]);
    const out = await listSessionsPage(ME, { ...params, page: 99 }, "/history");
    expect(out.current_page).toBe(3);
    expect(q.skip).toHaveBeenCalledWith(20);
  });

  it("returns an empty page when there are no sessions", async () => {
    m.Session.countDocuments.mockResolvedValue(0);
    mockSessions([]);
    const out = await listSessionsPage(ME, params, "/history");
    expect(out).toMatchObject({ total: 0, data: [], from: null, to: null, current_page: 1 });
  });
});

describe("parseHistoryMode", () => {
  it("accepts known modes only", () => {
    expect(parseHistoryMode({ history_mode: "viva" })).toBe("viva");
    expect(parseHistoryMode({ history_mode: ["interview"] })).toBe("interview");
    expect(parseHistoryMode({ history_mode: "nope" })).toBeUndefined();
    expect(parseHistoryMode({})).toBeUndefined();
  });
});
