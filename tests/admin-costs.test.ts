import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const m = vi.hoisted(() => ({
  Session: { find: vi.fn(), aggregate: vi.fn() },
  User: { find: vi.fn() },
  requireAdmin: vi.fn(),
}));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: m.requireAdmin }));

import { GET } from "@/app/api/admin/costs/route";
import { listCosts } from "@/services/admin/list-costs";

const OWNER = "507f1f77bcf86cd799439011";
const U1 = "607f1f77bcf86cd799439012";
const id = (s: string) => ({ toString: () => s });

// Session.find(...).sort(...).limit(...).select(...).lean()
const chain = (rows: unknown[]) => {
  const c: Record<string, unknown> = {};
  c.sort = () => c;
  c.limit = () => c;
  c.select = () => c;
  c.lean = async () => rows;

  return c;
};
const select = (rows: unknown[]) => ({
  select: () => ({ lean: async () => rows }),
});

const session = (over = {}) => ({
  _id: id("a07f1f77bcf86cd799439021"),
  userId: id(U1),
  createdAt: new Date("2026-11-08"),
  mode: "viva",
  language: "bn",
  status: "completed",
  secondsUsed: 206,
  voiceProvider: "gemini",
  voiceModel: "gemini-3.8-live",
  cost: {
    planUsd: 0.002657,
    voiceUsd: 0.04,
    evaluationUsd: 0.001596,
    totalUsd: 0.044253,
    unpriced: [],
  },
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.requireAdmin.mockResolvedValue({ id: OWNER, role: "owner" });
  m.User.find.mockReturnValue(
    select([{ _id: id(U1), name: "Ann", email: "ann@x.com" }]),
  );
});

describe("listCosts", () => {
  it("lists each conversation with its stored parts, the student, and totals for the whole range", async () => {
    m.Session.find.mockReturnValue(chain([session()]));
    m.Session.aggregate.mockResolvedValue([
      {
        sessions: 4,
        totalUsd: 0.2,
        planUsd: 0.01,
        voiceUsd: 0.18,
        evaluationUsd: 0.01,
        unpricedSessions: 1,
        seconds: 600,
      },
    ]);
    const out = await listCosts({ limit: 20 });
    expect(out.totals).toEqual({
      sessions: 4,
      totalUsd: 0.2,
      planUsd: 0.01,
      voiceUsd: 0.18,
      evaluationUsd: 0.01,
      unpricedSessions: 1,
      minutes: 10,
    });
    expect(out.items).toEqual([
      {
        id: "a07f1f77bcf86cd799439021",
        createdAt: new Date("2026-11-08"),
        user: { name: "Ann", email: "ann@x.com" },
        mode: "viva",
        language: "bn",
        status: "completed",
        minutes: 3.4,
        voice: "gemini/gemini-3.8-live",
        planUsd: 0.002657,
        voiceUsd: 0.04,
        evaluationUsd: 0.001596,
        totalUsd: 0.044253,
        unpriced: [],
      },
    ]);
    expect(out.nextCursor).toBeNull();
  });

  it("only looks at sessions that have a stored cost, within the date range", async () => {
    m.Session.find.mockReturnValue(chain([]));
    m.Session.aggregate.mockResolvedValue([]);
    const from = new Date("2026-11-01");
    const to = new Date("2026-11-30");
    await listCosts({ limit: 20, from, to });
    expect(m.Session.find).toHaveBeenCalledWith({
      cost: { $exists: true },
      createdAt: { $gte: from, $lte: to },
    });
    // The totals use the same filter, without the page cursor
    expect(m.Session.aggregate.mock.calls[0][0][0]).toEqual({
      $match: { cost: { $exists: true }, createdAt: { $gte: from, $lte: to } },
    });
  });

  it("pages with a cursor, and shows a deleted student and an unpriced part clearly", async () => {
    const rows = [
      session({
        cost: {
          planUsd: 0.001,
          voiceUsd: null,
          totalUsd: 0.001,
          unpriced: ["voice"],
        },
      }),
      session({ _id: id("a07f1f77bcf86cd799439022") }),
    ];
    m.Session.find.mockReturnValue(chain(rows));
    m.Session.aggregate.mockResolvedValue([]);
    m.User.find.mockReturnValue(select([]));
    const out = await listCosts({
      limit: 1,
      cursor: "b07f1f77bcf86cd799439030",
    });
    expect(out.items).toHaveLength(1);
    expect(out.nextCursor).toBe("a07f1f77bcf86cd799439021");
    expect(out.items[0]).toMatchObject({
      user: null,
      voiceUsd: null,
      unpriced: ["voice"],
    });
    expect(m.Session.find.mock.calls[0][0]).toMatchObject({
      _id: { $lt: "b07f1f77bcf86cd799439030" },
    });
  });

  it("is empty for a platform with no conversations yet", async () => {
    m.Session.find.mockReturnValue(chain([]));
    m.Session.aggregate.mockResolvedValue([]);
    const out = await listCosts({ limit: 20 });
    expect(out.items).toEqual([]);
    expect(out.totals).toMatchObject({ sessions: 0, totalUsd: 0, minutes: 0 });
  });
});

describe("GET /api/admin/costs", () => {
  const get = (query = "") =>
    GET(new Request(`http://x/api/admin/costs${query}`));

  it("403 for anyone who is not an owner, before any work", async () => {
    m.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Admins only"),
    );
    expect((await get()).status).toBe(403);
    expect(m.Session.find).not.toHaveBeenCalled();
  });

  it("400 for a bad limit, a bad date, or from after to", async () => {
    expect((await get("?limit=500")).status).toBe(400);
    expect((await get("?from=not-a-date")).status).toBe(400);
    expect((await get("?from=2026-11-10&to=2026-11-01")).status).toBe(400);
  });

  it("200 with the list", async () => {
    m.Session.find.mockReturnValue(chain([session()]));
    m.Session.aggregate.mockResolvedValue([]);
    const res = await get("?limit=5");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.totals).toBeDefined();
  });
});
