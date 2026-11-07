import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const requireUser = vi.hoisted(() => vi.fn());
const getReport = vi.hoisted(() => vi.fn());
const retryEvaluation = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/sessions/get-report", () => ({ getReport }));
vi.mock("@/services/sessions/retry-evaluation", () => ({ retryEvaluation }));

import { GET } from "@/app/api/sessions/[id]/report/route";
import { POST } from "@/app/api/sessions/[id]/evaluate/route";

const ctx = { params: Promise.resolve({ id: "s1" }) };
const unauth = () =>
  requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ id: "u1", role: "student" });
});

describe("GET /report", () => {
  it("401 without a session", async () => {
    unauth();
    expect((await GET(new Request("http://x"), ctx)).status).toBe(401);
    expect(getReport).not.toHaveBeenCalled();
  });

  it("200 with the report", async () => {
    getReport.mockResolvedValue({ ready: true, report: { overallScore: 80 } });
    const res = await GET(new Request("http://x"), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ overallScore: 80 });
    expect(getReport).toHaveBeenCalledWith("u1", "s1");
  });

  it("202 while evaluating", async () => {
    getReport.mockResolvedValue({ ready: false, status: "evaluating" });
    const res = await GET(new Request("http://x"), ctx);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: "evaluating" });
  });

  it("409 passes through with the session status so the client can offer a retry", async () => {
    getReport.mockRejectedValue(
      new ApiError(409, "INVALID_STATUS", "x", { status: "failed" }),
    );
    const res = await GET(new Request("http://x"), ctx);
    expect(res.status).toBe(409);
    expect((await res.json()).error.fields.status).toBe("failed");
  });

  it("404 passes through for someone else's session", async () => {
    getReport.mockRejectedValue(new ApiError(404, "NOT_FOUND", "x"));
    expect((await GET(new Request("http://x"), ctx)).status).toBe(404);
  });
});

describe("POST /evaluate", () => {
  const req = () => new Request("http://x", { method: "POST" });

  it("401 without a session", async () => {
    unauth();
    expect((await POST(req(), ctx)).status).toBe(401);
  });

  it("202 and passes the owner id", async () => {
    retryEvaluation.mockResolvedValue({ status: "evaluating" });
    const res = await POST(req(), ctx);
    expect(res.status).toBe(202);
    expect(retryEvaluation).toHaveBeenCalledWith("u1", "s1");
  });

  it("409 and 404 pass through", async () => {
    retryEvaluation.mockRejectedValue(new ApiError(409, "INVALID_STATUS", "x"));
    expect((await POST(req(), ctx)).status).toBe(409);
    retryEvaluation.mockRejectedValue(new ApiError(404, "NOT_FOUND", "x"));
    expect((await POST(req(), ctx)).status).toBe(404);
  });
});
