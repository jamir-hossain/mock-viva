import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const m = vi.hoisted(() => ({
  Report: { find: vi.fn() },
  TopicProgress: { find: vi.fn() },
  Material: { find: vi.fn() },
  requireUser: vi.fn(),
}));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/topic-progress", () => ({ TopicProgress: m.TopicProgress }));
vi.mock("@/models/material", () => ({ Material: m.Material }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: m.requireUser }));

import { GET } from "@/app/api/progress/route";
import { getProgress } from "@/services/progress/get-progress";

const ME = "507f1f77bcf86cd799439011";
const id = (s: string) => ({ toString: () => s });
// find(...).sort(...).limit(...).select(...).lean()
const chain = (rows: unknown[]) => {
  const c: Record<string, unknown> = {};
  c.sort = () => c;
  c.limit = () => c;
  c.select = () => c;
  c.lean = async () => rows;

  return c;
};

beforeEach(() => {
  vi.resetAllMocks();
  m.requireUser.mockResolvedValue({ id: ME, role: "student" });
});

describe("getProgress", () => {
  it("returns score history oldest first, the pace, and topics weakest first with material titles", async () => {
    // The database returns newest first.
    m.Report.find.mockReturnValue(
      chain([
        {
          sessionId: id("s2"),
          overallScore: 80,
          createdAt: new Date("2026-11-09"),
          speakingMetrics: { wordsPerMinute: 130 },
        },
        {
          sessionId: id("s1"),
          overallScore: 60,
          createdAt: new Date("2026-11-02"),
        },
      ]),
    );
    m.TopicProgress.find.mockReturnValue(
      chain([
        {
          materialId: id("m1"),
          topic: "ACID",
          rollingScore: 3.456,
          lastPracticedAt: new Date("2026-11-09"),
        },
        {
          materialId: id("m9"),
          topic: "Joins",
          rollingScore: 8,
          lastPracticedAt: new Date("2026-11-01"),
        },
      ]),
    );
    m.Material.find.mockReturnValue(
      chain([{ _id: id("m1"), title: "DB notes" }]),
    );

    const out = await getProgress(ME);
    expect(
      out.scoreHistory.map((s) => [
        s.sessionId,
        s.overallScore,
        s.wordsPerMinute,
      ]),
    ).toEqual([
      ["s1", 60, null],
      ["s2", 80, 130],
    ]);
    expect(out.topics).toEqual([
      {
        topic: "ACID",
        materialTitle: "DB notes",
        rollingScore: 3.5,
        lastPracticedAt: new Date("2026-11-09"),
      },
      {
        topic: "Joins",
        materialTitle: null,
        rollingScore: 8,
        lastPracticedAt: new Date("2026-11-01"),
      },
    ]);
  });

  it("reads only the user's own data and leaves out calls with no answers", async () => {
    m.Report.find.mockReturnValue(chain([]));
    m.TopicProgress.find.mockReturnValue(chain([]));
    m.Material.find.mockReturnValue(chain([]));
    await getProgress(ME);
    expect(m.Report.find).toHaveBeenCalledWith({
      userId: ME,
      model: { $ne: "none" },
    });
    expect(m.TopicProgress.find).toHaveBeenCalledWith({ userId: ME });
    expect(m.Material.find).toHaveBeenCalledWith(
      expect.objectContaining({ userId: ME }),
    );
  });

  it("is empty for a new user", async () => {
    m.Report.find.mockReturnValue(chain([]));
    m.TopicProgress.find.mockReturnValue(chain([]));
    m.Material.find.mockReturnValue(chain([]));
    expect(await getProgress(ME)).toEqual({ scoreHistory: [], topics: [] });
  });
});

describe("GET /api/progress", () => {
  it("401 without a login", async () => {
    m.requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    expect((await GET()).status).toBe(401);
    expect(m.Report.find).not.toHaveBeenCalled();
  });

  it("200 with the data", async () => {
    m.Report.find.mockReturnValue(chain([]));
    m.TopicProgress.find.mockReturnValue(chain([]));
    m.Material.find.mockReturnValue(chain([]));
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ scoreHistory: [], topics: [] });
  });
});
