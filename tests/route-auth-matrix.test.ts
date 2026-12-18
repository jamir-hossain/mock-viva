import { beforeEach, describe, expect, it, vi } from "vitest";

// Every API route must refuse a visitor who is not logged in, and every admin route must refuse a
// student. The real requireUser()/requireAdmin() run here, with only the session and the user lookup
// faked, so a new route that forgets its check fails this test without anyone remembering to add one.
const User = vi.hoisted(() => ({ findById: vi.fn() }));
const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/models/user", () => ({ User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn(), withTransaction: vi.fn() }));
vi.mock("next-auth", () => ({
  default: () => ({
    handlers: { GET: vi.fn(), POST: vi.fn() },
    signIn: vi.fn(),
    signOut: vi.fn(),
    auth: async () => session.current,
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));

type Handler = (
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) => Promise<Response>;
const modules = import.meta.glob<Record<string, unknown>>(
  "../src/app/api/**/route.ts",
  {
    eager: true,
  },
);

// Public on purpose: sign-up has no login yet, and Auth.js handles its own routes.
const PUBLIC = new Set([
  "/api/auth/register",
  "/api/auth/[...nextauth]",
  "/api/health",
]);
const METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"];

const routes = Object.entries(modules)
  .map(([file, mod]) => ({
    path: file.replace("../src/app", "").replace("/route.ts", ""),
    handlers: METHODS.filter((m) => typeof mod[m] === "function").map((m) => ({
      method: m,
      fn: mod[m] as Handler,
    })),
  }))
  .filter((r) => !PUBLIC.has(r.path));

const cases = routes.flatMap((r) => r.handlers.map((h) => ({ ...r, ...h })));
const call = (fn: Handler, method: string) =>
  fn(
    new Request("http://localhost/x", {
      method,
      body: method === "GET" || method === "DELETE" ? undefined : "{}",
      headers: { "Content-Type": "application/json" },
    }),
    { params: Promise.resolve({ id: "607f1f77bcf86cd799439012" }) },
  );
const dbUser = (over = {}) => ({
  select: async () => ({
    _id: { toString: () => "u1" },
    role: "student",
    isDisabled: false,
    ...over,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  session.current = null;
});

describe("route inventory", () => {
  it("finds the routes (a broken glob would make every test below pass for nothing)", () => {
    expect(routes.length).toBeGreaterThanOrEqual(20);
    expect(cases.length).toBeGreaterThanOrEqual(25);
    expect(routes.map((r) => r.path)).toEqual(
      expect.arrayContaining([
        "/api/me",
        "/api/sessions",
        "/api/admin/users",
        "/api/progress",
      ]),
    );
  });
});

describe.each(cases)("$method $path", ({ fn, method, path }) => {
  it("401 when nobody is logged in", async () => {
    const res = await call(fn, method);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  });

  it("403 for an account that was disabled after login", async () => {
    session.current = { user: { id: "u1" } };
    User.findById.mockReturnValue(dbUser({ isDisabled: true }));
    const res = await call(fn, method);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("ACCOUNT_DISABLED");
  });

  if (path.startsWith("/api/admin/")) {
    it("403 FORBIDDEN for a student", async () => {
      session.current = { user: { id: "u1" } };
      User.findById.mockReturnValue(dbUser());
      const res = await call(fn, method);
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("FORBIDDEN");
    });
  }
});
