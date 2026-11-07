import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const requireUser = vi.hoisted(() => vi.fn());
const svc = vi.hoisted(() => ({
  startSession: vi.fn(),
  saveTurns: vi.fn(),
  endSession: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/sessions/start-session", () => ({
  startSession: svc.startSession,
}));
vi.mock("@/services/sessions/save-turns", () => ({ saveTurns: svc.saveTurns }));
vi.mock("@/services/sessions/end-session", () => ({
  endSession: svc.endSession,
}));

import { POST as START } from "@/app/api/sessions/[id]/start/route";
import { POST as TURNS } from "@/app/api/sessions/[id]/turns/route";
import { POST as END } from "@/app/api/sessions/[id]/end/route";

const ctx = (id = "s1") => ({ params: Promise.resolve({ id }) });
const post = (body?: unknown) =>
  new Request("http://localhost/x", {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const turn = (seq: number, over = {}) => ({
  seq,
  speaker: "student",
  text: "hi",
  startedAtMs: 0,
  endedAtMs: 10,
  ...over,
});
const unauth = () =>
  requireUser.mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Please log in"),
  );

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ id: "u1", role: "student" });
});

describe("POST /start", () => {
  it("401 without a session", async () => {
    unauth();
    expect((await START(post(), ctx())).status).toBe(401);
    expect(svc.startSession).not.toHaveBeenCalled();
  });

  it("returns the token data for the owner", async () => {
    svc.startSession.mockResolvedValue({ provider: "gemini", token: "t" });
    const res = await START(post(), ctx("s1"));
    expect(res.status).toBe(200);
    expect(svc.startSession).toHaveBeenCalledWith("u1", "s1");
  });

  it.each([
    [409, "INVALID_STATUS"],
    [402, "NO_MINUTES_LEFT"],
    [404, "NOT_FOUND"],
    [502, "AI_PROVIDER_ERROR"],
  ] as const)("passes through %s %s", async (status, code) => {
    svc.startSession.mockRejectedValue(new ApiError(status, code, "x"));
    expect((await START(post(), ctx())).status).toBe(status);
  });
});

describe("POST /turns", () => {
  it("401 first", async () => {
    unauth();
    expect((await TURNS(post({ turns: [turn(0)] }), ctx())).status).toBe(401);
  });

  it("saves a valid batch", async () => {
    svc.saveTurns.mockResolvedValue({ saved: 1 });
    const res = await TURNS(post({ turns: [turn(0)] }), ctx("s1"));
    expect(await res.json()).toEqual({ saved: 1 });
    expect(svc.saveTurns).toHaveBeenCalledWith("u1", "s1", {
      turns: [turn(0)],
    });
  });

  it.each([
    ["an empty batch", { turns: [] }],
    [
      "more than 50 turns",
      { turns: Array.from({ length: 51 }, (_, i) => turn(i)) },
    ],
    ["a bad speaker", { turns: [turn(0, { speaker: "robot" })] }],
    ["empty text", { turns: [turn(0, { text: "" })] }],
    [
      "text over 4,000 characters",
      { turns: [turn(0, { text: "x".repeat(4001) })] },
    ],
    ["a negative seq", { turns: [turn(-1)] }],
    [
      "an end before the start",
      { turns: [turn(0, { startedAtMs: 100, endedAtMs: 50 })] },
    ],
    ["no body fields", {}],
  ])("400 for %s", async (_n, body) => {
    const res = await TURNS(post(body), ctx());
    expect(res.status).toBe(400);
    expect(svc.saveTurns).not.toHaveBeenCalled();
  });

  it("400 for malformed JSON and 409 passes through", async () => {
    expect(
      (
        await TURNS(
          new Request("http://x", { method: "POST", body: "{" }),
          ctx(),
        )
      ).status,
    ).toBe(400);
    svc.saveTurns.mockRejectedValue(new ApiError(409, "INVALID_STATUS", "x"));
    expect((await TURNS(post({ turns: [turn(0)] }), ctx())).status).toBe(409);
  });
});

describe("POST /end", () => {
  it("401 first", async () => {
    unauth();
    expect((await END(post({ reason: "time_up" }), ctx())).status).toBe(401);
  });

  it("returns 202 with the status", async () => {
    svc.endSession.mockResolvedValue({ status: "evaluating" });
    const res = await END(post({ reason: "student_ended" }), ctx("s1"));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: "evaluating" });
    expect(svc.endSession).toHaveBeenCalledWith("u1", "s1", {
      reason: "student_ended",
    });
  });

  it("400 for a missing or unknown reason, 409 passes through", async () => {
    expect((await END(post({}), ctx())).status).toBe(400);
    expect((await END(post({ reason: "error" }), ctx())).status).toBe(400);
    svc.endSession.mockRejectedValue(new ApiError(409, "INVALID_STATUS", "x"));
    expect((await END(post({ reason: "time_up" }), ctx())).status).toBe(409);
  });
});
