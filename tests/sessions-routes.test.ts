import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import { PERSONA_KEYS } from "@/lib/personas";

const requireUser = vi.hoisted(() => vi.fn());
const svc = vi.hoisted(() => ({
  createSession: vi.fn(),
  listSessions: vi.fn(),
  getSession: vi.fn(),
  deleteSession: vi.fn(),
  cancelSession: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/sessions/create-session", () => ({
  createSession: svc.createSession,
}));
vi.mock("@/services/sessions/list-sessions", () => ({
  listSessions: svc.listSessions,
}));
vi.mock("@/services/sessions/get-session", () => ({
  getSession: svc.getSession,
}));
vi.mock("@/services/sessions/delete-session", () => ({
  deleteSession: svc.deleteSession,
}));
vi.mock("@/services/sessions/cancel-session", () => ({
  cancelSession: svc.cancelSession,
}));

import { GET, POST } from "@/app/api/sessions/route";
import { DELETE, GET as GET_ONE } from "@/app/api/sessions/[id]/route";
import { POST as CANCEL } from "@/app/api/sessions/[id]/cancel/route";

const MAT = "707f1f77bcf86cd799439013";
const body = {
  materialIds: [MAT],
  mode: "viva",
  language: "bn",
  durationSec: 600,
};
const post = (b: unknown) =>
  new Request("http://localhost/api/sessions", {
    method: "POST",
    body: JSON.stringify(b),
  });
const ctx = (id = "abc") => ({ params: Promise.resolve({ id }) });
const unauth = () =>
  requireUser.mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Please log in"),
  );

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ id: "u1", role: "student" });
});

describe("POST /api/sessions", () => {
  it("401 without a session, before reading the body", async () => {
    unauth();
    expect((await POST(post(body))).status).toBe(401);
    expect(svc.createSession).not.toHaveBeenCalled();
  });

  it("201 and applies defaults (no recording, friendly examiner)", async () => {
    svc.createSession.mockResolvedValue({
      id: "s1",
      status: "ready",
      questionCount: 9,
    });
    const res = await POST(post(body));
    expect(res.status).toBe(201);
    expect(svc.createSession).toHaveBeenCalledWith("u1", {
      ...body,
      recordingConsent: false,
      persona: "friendly_examiner",
    });
  });

  it("dedupes repeated material ids", async () => {
    svc.createSession.mockResolvedValue({});
    await POST(post({ ...body, materialIds: [MAT, MAT.toUpperCase()] }));
    expect(svc.createSession.mock.calls[0][1].materialIds).toEqual([MAT]);
  });

  it.each([
    ["no materials", { ...body, materialIds: [] }],
    ["a bad material id", { ...body, materialIds: ["x"] }],
    [
      "too many materials",
      {
        ...body,
        materialIds: Array.from(
          { length: 6 },
          (_, i) => `70000000000000000000000${i}`,
        ),
      },
    ],
    ["an unsupported duration", { ...body, durationSec: 450 }],
    ["an unknown mode", { ...body, mode: "quiz" }],
    ["an unknown language", { ...body, language: "fr" }],
    ["a bad persona", { ...body, persona: "Evil Persona!" }],
  ])("400 for %s", async (_name, payload) => {
    const res = await POST(post(payload));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(svc.createSession).not.toHaveBeenCalled();
  });

  it("accepts every persona in the catalog", async () => {
    svc.createSession.mockResolvedValue({ id: "s1" });
    for (const persona of PERSONA_KEYS) {
      const res = await POST(post({ ...body, persona }));
      expect(res.status).toBe(201);
      expect(svc.createSession).toHaveBeenLastCalledWith(
        "u1",
        expect.objectContaining({ persona }),
      );
    }
  });

  it.each([
    [402, "NO_MINUTES_LEFT"],
    [429, "RATE_LIMITED"],
    [404, "NOT_FOUND"],
    [502, "AI_PROVIDER_ERROR"],
  ] as const)("passes through %s %s", async (status, code) => {
    svc.createSession.mockRejectedValue(new ApiError(status, code, "x"));
    const res = await POST(post(body));
    expect(res.status).toBe(status);
    expect((await res.json()).error.code).toBe(code);
  });
});

describe("GET /api/sessions", () => {
  it("401, defaults, and query validation", async () => {
    unauth();
    expect(
      (await GET(new Request("http://localhost/api/sessions"))).status,
    ).toBe(401);
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    svc.listSessions.mockResolvedValue({ items: [], nextCursor: null });
    await GET(new Request("http://localhost/api/sessions?status=completed"));
    expect(svc.listSessions).toHaveBeenCalledWith("u1", {
      status: "completed",
      limit: 20,
    });
    expect(
      (await GET(new Request("http://localhost/api/sessions?status=bogus")))
        .status,
    ).toBe(400);
    expect(
      (await GET(new Request("http://localhost/api/sessions?limit=0"))).status,
    ).toBe(400);
  });
});

describe("/api/sessions/[id]", () => {
  it("401 on every method without a session", async () => {
    unauth();
    expect((await GET_ONE(new Request("http://x"), ctx())).status).toBe(401);
    expect((await DELETE(new Request("http://x"), ctx())).status).toBe(401);
    expect(
      (await CANCEL(new Request("http://x", { method: "POST" }), ctx())).status,
    ).toBe(401);
  });

  it("404 passes through for another user's session", async () => {
    svc.getSession.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Session not found"),
    );
    expect((await GET_ONE(new Request("http://x"), ctx())).status).toBe(404);
  });

  it("DELETE and cancel return 204; 409 passes through", async () => {
    svc.deleteSession.mockResolvedValue(undefined);
    expect((await DELETE(new Request("http://x"), ctx("s1"))).status).toBe(204);
    svc.cancelSession.mockResolvedValue(undefined);
    expect(
      (await CANCEL(new Request("http://x", { method: "POST" }), ctx("s1")))
        .status,
    ).toBe(204);
    svc.cancelSession.mockRejectedValue(
      new ApiError(409, "INVALID_STATUS", "x"),
    );
    expect(
      (await CANCEL(new Request("http://x", { method: "POST" }), ctx("s1")))
        .status,
    ).toBe(409);
  });
});
