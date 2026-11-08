import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const m = vi.hoisted(() => ({
  User: { exists: vi.fn(), create: vi.fn() },
  requireAdmin: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireAdmin: m.requireAdmin,
  requireUser: m.requireUser,
}));
vi.mock("@/services/rate-limit/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/rate-limit/rate-limit")
  >()),
  consumeRateLimit: vi.fn(),
}));

import { POST } from "@/app/api/admin/users/route";
import { POST as REGISTER } from "@/app/api/auth/register/route";
import { createExaminer } from "@/services/admin/create-examiner";
import { registerUser } from "@/services/auth/register-user";

const input = {
  name: "Dr Rahman",
  email: "rahman@example.com",
  password: "password123",
};
const post = (body: unknown) =>
  new Request("http://x/api/admin/users", {
    method: "POST",
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  m.requireAdmin.mockResolvedValue({ id: "o1", role: "owner" });
  m.User.exists.mockResolvedValue(null);
  m.User.create.mockImplementation(async (d) => ({
    _id: { toString: () => "u1" },
    ...d,
  }));
});

describe("registerUser roles", () => {
  it("makes a student unless the server says otherwise", async () => {
    await registerUser(input);
    expect(m.User.create.mock.calls[0][0].role).toBe("student");
  });
});

describe("createExaminer", () => {
  it("creates a user with the examiner role and a hashed password", async () => {
    const out = await createExaminer(input);
    expect(out).toEqual({
      id: "u1",
      name: "Dr Rahman",
      email: "rahman@example.com",
      role: "examiner",
    });
    const saved = m.User.create.mock.calls[0][0];
    expect(saved.role).toBe("examiner");
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(saved.passwordHash).not.toContain("password123");
  });

  it("409 when the email is taken", async () => {
    m.User.exists.mockResolvedValue({ _id: "x" });
    await expect(createExaminer(input)).rejects.toMatchObject({
      status: 409,
      code: "EMAIL_TAKEN",
    });
  });
});

describe("POST /api/admin/users", () => {
  it("201 with the new examiner, and never returns the password hash", async () => {
    const res = await POST(post(input));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      role: "examiner",
      email: "rahman@example.com",
    });
    expect(JSON.stringify(body)).not.toMatch(/hash|\$2/);
  });

  it("ignores a role sent in the body: it is always an examiner", async () => {
    await POST(post({ ...input, role: "owner" }));
    expect(m.User.create.mock.calls[0][0].role).toBe("examiner");
  });

  it("403 for a student or an examiner, before any account is made", async () => {
    m.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Admins only"),
    );
    expect((await POST(post(input))).status).toBe(403);
    expect(m.User.create).not.toHaveBeenCalled();
  });

  it("400 for a short password or a bad email, and 409 for a taken one", async () => {
    expect((await POST(post({ ...input, password: "short" }))).status).toBe(
      400,
    );
    expect((await POST(post({ ...input, email: "nope" }))).status).toBe(400);
    m.User.exists.mockResolvedValue({ _id: "x" });
    expect((await POST(post(input))).status).toBe(409);
  });
});

describe("the public sign-up can never choose a role", () => {
  it("a student is created even if the body asks for owner or examiner", async () => {
    for (const role of ["owner", "examiner"]) {
      m.User.create.mockClear();
      const res = await REGISTER(
        new Request("http://x/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ ...input, role }),
        }),
      );
      expect(res.status).toBe(201);
      expect(m.User.create.mock.calls[0][0].role).toBe("student");
    }
  });
});
