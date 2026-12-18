import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const m = vi.hoisted(() => ({
  User: { find: vi.fn(), findByIdAndUpdate: vi.fn() },
  Session: { aggregate: vi.fn() },
  Plan: { aggregate: vi.fn() },
  Report: { aggregate: vi.fn() },
  requireAdmin: vi.fn(),
  svc: { listUsers: vi.fn(), updateUser: vi.fn(), getUsage: vi.fn() },
}));
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: m.requireAdmin }));
vi.mock("@/services/admin/list-users", () => ({ listUsers: m.svc.listUsers }));
vi.mock("@/services/admin/update-user", () => ({
  updateUser: m.svc.updateUser,
}));
vi.mock("@/services/admin/get-usage", () => ({ getUsage: m.svc.getUsage }));

import { GET as USERS } from "@/app/api/admin/users/route";
import { PATCH } from "@/app/api/admin/users/[id]/route";
import { GET as USAGE } from "@/app/api/admin/usage/route";
import { toAdminUserDto } from "@/services/admin/admin-user-dto";

// The routes get the mocked services above; these are the real ones.
const { getUsage } = await vi.importActual<
  typeof import("@/services/admin/get-usage")
>("@/services/admin/get-usage");
const { listUsers } = await vi.importActual<
  typeof import("@/services/admin/list-users")
>("@/services/admin/list-users");
const { updateUser: realUpdateUser } = await vi.importActual<
  typeof import("@/services/admin/update-user")
>("@/services/admin/update-user");

const ADMIN = "507f1f77bcf86cd799439011";
const OTHER = "607f1f77bcf86cd799439012";
const NOW = new Date("2026-11-10T00:00:00Z");

const userDoc = (over = {}) => ({
  _id: { toString: () => OTHER },
  name: "Ann",
  email: "ann@x.com",
  role: "student" as const,
  isDisabled: false,
  monthlyMinuteAllowance: 60,
  secondsUsedThisPeriod: 61,
  periodStart: new Date("2026-11-01T00:00:00Z"),
  passwordHash: "secret",
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.requireAdmin.mockResolvedValue({ id: ADMIN, role: "owner" });
});

describe("toAdminUserDto", () => {
  it("never includes the password hash and rounds minutes up", () => {
    const dto = toAdminUserDto(userDoc() as never, NOW);
    expect(dto).toEqual({
      id: OTHER,
      name: "Ann",
      email: "ann@x.com",
      avatar: null,
      role: "student",
      isDisabled: false,
      minutesUsed: 2,
      allowance: 60,
    });
  });

  it("passes the avatar URL through when the user has one", () => {
    const withPicture = userDoc({ avatar: "https://example.com/ann.png" });
    expect(toAdminUserDto(withPicture as never, NOW).avatar).toBe(
      "https://example.com/ann.png",
    );
  });

  it("shows 0 minutes when the period has already rolled over", () => {
    const old = userDoc({ periodStart: new Date("2026-08-01T00:00:00Z") });
    expect(toAdminUserDto(old as never, NOW).minutesUsed).toBe(0);
  });
});

describe("listUsers", () => {
  const chain = (rows: unknown[]) => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.sort = () => c;
    c.limit = () => c;
    c.lean = () => Promise.resolve(rows);

    return c;
  };

  it("escapes the search text and returns a next cursor when there are more rows", async () => {
    m.User.find.mockReturnValue(chain([userDoc(), userDoc()]));
    const out = await listUsers({ q: "a.b(", limit: 1 });
    expect(m.User.find.mock.calls[0][0].$or[0].email.$regex).toBe("a\\.b\\(");
    expect(out.items).toHaveLength(1);
    expect(out.nextCursor).toBe(OTHER);
  });

  it("no cursor on the last page", async () => {
    m.User.find.mockReturnValue(chain([userDoc()]));
    expect((await listUsers({ limit: 5 })).nextCursor).toBeNull();
  });
});

describe("updateUser", () => {
  it("changes only the given fields", async () => {
    m.User.findByIdAndUpdate.mockReturnValue({
      select: () => Promise.resolve(userDoc({ monthlyMinuteAllowance: 120 })),
    });
    const out = await realUpdateUser(ADMIN, OTHER, {
      monthlyMinuteAllowance: 120,
    });
    expect(m.User.findByIdAndUpdate).toHaveBeenCalledWith(
      OTHER,
      { $set: { monthlyMinuteAllowance: 120 } },
      { returnDocument: "after" },
    );
    expect(out.allowance).toBe(120);
  });

  it("400 when an owner disables themselves or gives up their own owner role", async () => {
    await expect(
      realUpdateUser(ADMIN, ADMIN, { isDisabled: true }),
    ).rejects.toMatchObject({ status: 400 });
    for (const role of ["student", "examiner"] as const) {
      await expect(
        realUpdateUser(ADMIN, ADMIN, { role }),
      ).rejects.toMatchObject({ status: 400 });
    }
    expect(m.User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("an owner may change another user's role to any of the three roles", async () => {
    m.User.findByIdAndUpdate.mockReturnValue({
      select: () => Promise.resolve(userDoc({ role: "examiner" })),
    });
    const out = await realUpdateUser(ADMIN, OTHER, { role: "examiner" });
    expect(m.User.findByIdAndUpdate).toHaveBeenCalledWith(
      OTHER,
      { $set: { role: "examiner" } },
      { returnDocument: "after" },
    );
    expect(out.role).toBe("examiner");
  });

  it("an owner may change their own allowance", async () => {
    m.User.findByIdAndUpdate.mockReturnValue({
      select: () => Promise.resolve(userDoc()),
    });
    await realUpdateUser(ADMIN, ADMIN, { monthlyMinuteAllowance: 5 });
    expect(m.User.findByIdAndUpdate).toHaveBeenCalled();
  });

  it("404 for an unknown user", async () => {
    m.User.findByIdAndUpdate.mockReturnValue({
      select: () => Promise.resolve(null),
    });
    await expect(
      realUpdateUser(ADMIN, OTHER, { isDisabled: true }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("getUsage", () => {
  it("combines totals, days and languages", async () => {
    m.Session.aggregate
      .mockResolvedValueOnce([
        {
          _id: null,
          totalSessions: 3,
          totalSeconds: 630,
          failedSessions: 1,
          aiCostUsd: 0.1102,
          sessionsWithCost: 3,
        },
      ])
      .mockResolvedValueOnce([
        { _id: "2026-11-09", sessions: 3, minutes: 10.5 },
      ])
      .mockResolvedValueOnce([
        { _id: "en", sessions: 2 },
        { _id: "bn", sessions: 1 },
      ])
      .mockResolvedValueOnce([
        {
          _id: { provider: "gemini", model: "live-1" },
          sessions: 3,
          seconds: 630,
        },
      ]);
    m.Plan.aggregate.mockResolvedValue([
      { _id: "text-1", inputTokens: 1000, outputTokens: 200 },
    ]);
    m.Report.aggregate.mockResolvedValue([
      { _id: "text-1", inputTokens: 3000, outputTokens: 400 },
    ]);
    const out = await getUsage({}, NOW);
    expect(out).toMatchObject({
      totalSessions: 3,
      totalMinutes: 10.5,
      failedSessions: 1,
      sessionsByDay: [{ date: "2026-11-09", sessions: 3, minutes: 10.5 }],
      byLanguage: { en: 2, bn: 1 },
      voice: [
        { provider: "gemini", model: "live-1", sessions: 3, minutes: 10.5 },
      ],
      llm: {
        plan: [{ model: "text-1", inputTokens: 1000, outputTokens: 200 }],
        evaluation: [{ model: "text-1", inputTokens: 3000, outputTokens: 400 }],
        inputTokens: 4000,
        outputTokens: 600,
      },
      // added up from what each session stored, not worked out again from prices
      aiCostUsd: 0.1102,
      sessionsWithCost: 3,
    });
    // Default range is the last 30 days.
    expect(out.from).toEqual(new Date("2026-10-11T00:00:00Z"));
  });

  it("returns zeros when there are no sessions", async () => {
    m.Session.aggregate.mockResolvedValue([]);
    m.Plan.aggregate.mockResolvedValue([]);
    m.Report.aggregate.mockResolvedValue([]);
    const out = await getUsage({}, NOW);
    expect(out).toMatchObject({
      totalSessions: 0,
      totalMinutes: 0,
      sessionsByDay: [],
      byLanguage: {},
      voice: [],
      llm: { plan: [], evaluation: [], inputTokens: 0, outputTokens: 0 },
    });
  });
});

describe("admin routes", () => {
  const req = (url: string, init?: RequestInit) => new Request(url, init);
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  it("401 and 403 are returned before any work", async () => {
    m.requireAdmin.mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Please log in"),
    );
    expect((await USERS(req("http://x/api/admin/users"))).status).toBe(401);
    m.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Admins only"),
    );
    expect((await USAGE(req("http://x/api/admin/usage"))).status).toBe(403);
    const patch = req("http://x", { method: "PATCH", body: "{}" });
    expect((await PATCH(patch, ctx(OTHER))).status).toBe(403);
    expect(m.svc.listUsers).not.toHaveBeenCalled();
    expect(m.svc.updateUser).not.toHaveBeenCalled();
    expect(m.svc.getUsage).not.toHaveBeenCalled();
  });

  it("GET users passes the parsed query", async () => {
    m.svc.listUsers.mockResolvedValue({ items: [], nextCursor: null });
    const res = await USERS(req("http://x/api/admin/users?q=ann&limit=5"));
    expect(res.status).toBe(200);
    expect(m.svc.listUsers).toHaveBeenCalledWith({ q: "ann", limit: 5 });
  });

  it("GET users 400 for a bad limit", async () => {
    expect(
      (await USERS(req("http://x/api/admin/users?limit=999"))).status,
    ).toBe(400);
  });

  it("PATCH 400 for an empty body, a bad id, or a bad role", async () => {
    const patch = (body: unknown) =>
      req("http://x", { method: "PATCH", body: JSON.stringify(body) });
    expect((await PATCH(patch({}), ctx(OTHER))).status).toBe(400);
    expect((await PATCH(patch({ role: "root" }), ctx(OTHER))).status).toBe(400);
    expect((await PATCH(patch({ isDisabled: true }), ctx("nope"))).status).toBe(
      400,
    );
  });

  it("PATCH calls the service with the admin's id", async () => {
    m.svc.updateUser.mockResolvedValue({ id: OTHER });
    const res = await PATCH(
      req("http://x", {
        method: "PATCH",
        body: JSON.stringify({ isDisabled: true }),
      }),
      ctx(OTHER),
    );
    expect(res.status).toBe(200);
    expect(m.svc.updateUser).toHaveBeenCalledWith(ADMIN, OTHER, {
      isDisabled: true,
    });
  });

  it("GET usage 400 when from is after to", async () => {
    const res = await USAGE(
      req("http://x/api/admin/usage?from=2026-11-10&to=2026-11-01"),
    );
    expect(res.status).toBe(400);
  });

  it("GET usage 200", async () => {
    m.svc.getUsage.mockResolvedValue({ totalSessions: 0 });
    expect((await USAGE(req("http://x/api/admin/usage"))).status).toBe(200);
  });
});
