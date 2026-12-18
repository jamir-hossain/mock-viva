import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  TopicProgress: { countDocuments: vi.fn(), find: vi.fn() },
  Material: { find: vi.fn() },
}));
vi.mock("@/models/topic-progress", () => ({ TopicProgress: m.TopicProgress }));
vi.mock("@/models/material", () => ({ Material: m.Material }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));

import {
  countWeakTopics,
  listTopicsPage,
  parseTopicLevel,
} from "@/services/progress/list-topics-page";

const ME = "507f1f77bcf86cd799439011";
const id = (s: string) => ({ toString: () => s });
const params = { search: "", page: 1, perPage: 10 };

const row = (n: number, over = {}) => ({
  _id: id(`80000000000000000000000${n}`),
  materialId: id("m1"),
  topic: `Topic ${n}`,
  rollingScore: 4.449,
  lastPracticedAt: new Date("2026-01-03T10:00:00Z"),
  createdAt: new Date("2026-01-01T10:00:00Z"),
  updatedAt: new Date("2026-01-03T10:00:00Z"),
  ...over,
});

function mockTopics(rows: unknown[]) {
  const q = {
    sort: vi.fn(),
    skip: vi.fn(),
    limit: vi.fn(),
    lean: vi.fn().mockResolvedValue(rows),
  };
  q.sort.mockReturnValue(q);
  q.skip.mockReturnValue(q);
  q.limit.mockReturnValue(q);
  m.TopicProgress.find.mockReturnValue(q);

  return q;
}
const selectLean = (data: unknown[]) => ({
  select: () => ({ lean: async () => data }),
});

beforeEach(() => {
  vi.clearAllMocks();
  m.Material.find.mockReturnValue(selectLean([{ _id: id("m1"), title: "Biology" }]));
});

describe("listTopicsPage", () => {
  it("returns one page, weakest first, with material titles and rounded scores, owned by the user", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(25);
    const q = mockTopics([row(0), row(1, { materialId: id("gone") })]);

    const out = await listTopicsPage(ME, { ...params, perPage: 2 }, "/progress");

    expect(m.TopicProgress.countDocuments).toHaveBeenCalledWith({ userId: ME });
    expect(q.sort).toHaveBeenCalledWith({ rollingScore: 1, lastPracticedAt: 1, _id: 1 });
    expect(q.limit).toHaveBeenCalledWith(2);
    expect(out.total).toBe(25);
    expect(out.last_page).toBe(13);
    expect(out.data[0]).toMatchObject({
      topic: "Topic 0",
      materialTitle: "Biology",
      rollingScore: 4.4,
      lastPracticedAt: "2026-01-03T10:00:00.000Z",
    });
    expect(out.data[1].materialTitle).toBeNull();
  });

  it("copes with old topic records that have no timestamps", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(1);
    mockTopics([row(0, { createdAt: undefined, updatedAt: undefined })]);
    const out = await listTopicsPage(ME, params, "/progress");
    expect(out.data[0].createdAt).toBe("2026-01-03T10:00:00.000Z");
    expect(out.data[0].updatedAt).toBe("2026-01-03T10:00:00.000Z");
  });

  it("keeps only weak or only strong topics", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(0);
    mockTopics([]);
    await listTopicsPage(ME, params, "/progress", { level: "weak" });
    expect(m.TopicProgress.countDocuments).toHaveBeenLastCalledWith({
      userId: ME,
      rollingScore: { $lt: 6 },
    });
    await listTopicsPage(ME, params, "/progress", { level: "strong" });
    expect(m.TopicProgress.countDocuments).toHaveBeenLastCalledWith({
      userId: ME,
      rollingScore: { $gte: 6 },
    });
  });

  it("searches topic text and the titles of the student's own materials, escaped", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(0);
    mockTopics([]);
    await listTopicsPage(ME, { ...params, search: "a.b" }, "/progress");
    expect(m.Material.find.mock.calls[0][0]).toMatchObject({ userId: ME });
    const filter = m.TopicProgress.countDocuments.mock.calls[0][0];
    expect(filter.userId).toBe(ME);
    expect(filter.$or[0].topic.$regex).toBe("a\\.b");
  });

  it("clamps a page past the end and handles an empty list", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(0);
    const q = mockTopics([]);
    const out = await listTopicsPage(ME, { ...params, page: 9 }, "/progress");
    expect(q.skip).toHaveBeenCalledWith(0);
    expect(out).toMatchObject({ current_page: 1, last_page: 1, data: [], from: null });
  });
});

describe("countWeakTopics and parseTopicLevel", () => {
  it("counts the owner's weak topics", async () => {
    m.TopicProgress.countDocuments.mockResolvedValue(4);
    expect(await countWeakTopics(ME)).toBe(4);
    expect(m.TopicProgress.countDocuments).toHaveBeenCalledWith({
      userId: ME,
      rollingScore: { $lt: 6 },
    });
  });

  it("reads topics_level and ignores anything else", () => {
    expect(parseTopicLevel({ topics_level: "weak" })).toBe("weak");
    expect(parseTopicLevel({ topics_level: ["strong"] })).toBe("strong");
    expect(parseTopicLevel({ topics_level: "x" })).toBeUndefined();
    expect(parseTopicLevel({})).toBeUndefined();
  });
});
