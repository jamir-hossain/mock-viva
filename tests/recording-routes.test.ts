import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const requireUser = vi.hoisted(() => vi.fn());
const svc = vi.hoisted(() => ({
  createRecordingUpload: vi.fn(),
  completeRecording: vi.fn(),
  getRecording: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/recordings/create-recording-upload", () => ({
  createRecordingUpload: svc.createRecordingUpload,
}));
vi.mock("@/services/recordings/complete-recording", () => ({
  completeRecording: svc.completeRecording,
}));
vi.mock("@/services/recordings/get-recording", () => ({
  getRecording: svc.getRecording,
}));

import { GET } from "@/app/api/sessions/[id]/recording/route";
import { POST as COMPLETE } from "@/app/api/sessions/[id]/recording/complete/route";
import { POST as UPLOAD } from "@/app/api/sessions/[id]/recording/upload-url/route";

const ctx = { params: Promise.resolve({ id: "s1" }) };
const post = (body: unknown) =>
  new Request("http://x", { method: "POST", body: JSON.stringify(body) });
const unauth = () =>
  requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ id: "u1", role: "student" });
});

describe("POST /recording/upload-url", () => {
  it("401 without a session, before reading the body", async () => {
    unauth();
    expect((await UPLOAD(post({}), ctx)).status).toBe(401);
    expect(svc.createRecordingUpload).not.toHaveBeenCalled();
  });

  it("returns the link for a valid request", async () => {
    svc.createRecordingUpload.mockResolvedValue({
      uploadUrl: "https://r2/put",
    });
    const res = await UPLOAD(
      post({ mimeType: "audio/webm", sizeBytes: 1000 }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(svc.createRecordingUpload).toHaveBeenCalledWith("u1", "s1", {
      mimeType: "audio/webm",
      sizeBytes: 1000,
    });
  });

  it.each([
    ["an unsupported type", { mimeType: "audio/mpeg", sizeBytes: 10 }],
    [
      "a type with codecs",
      { mimeType: "audio/webm;codecs=opus", sizeBytes: 10 },
    ],
    ["zero bytes", { mimeType: "audio/webm", sizeBytes: 0 }],
    ["a non-integer size", { mimeType: "audio/webm", sizeBytes: 1.5 }],
    ["a missing size", { mimeType: "audio/webm" }],
  ])("400 for %s", async (_n, body) => {
    expect((await UPLOAD(post(body), ctx)).status).toBe(400);
    expect(svc.createRecordingUpload).not.toHaveBeenCalled();
  });

  it.each([
    [409, "INVALID_STATUS"],
    [400, "FILE_TOO_LARGE"],
    [503, "STORAGE_UNAVAILABLE"],
    [404, "NOT_FOUND"],
  ] as const)("passes through %s %s", async (status, code) => {
    svc.createRecordingUpload.mockRejectedValue(
      new ApiError(status, code, "x"),
    );
    const res = await UPLOAD(
      post({ mimeType: "audio/mp4", sizeBytes: 10 }),
      ctx,
    );
    expect(res.status).toBe(status);
    expect((await res.json()).error.code).toBe(code);
  });
});

describe("POST /recording/complete", () => {
  it("401, 400 and the success case", async () => {
    unauth();
    expect((await COMPLETE(post({ durationSec: 10 }), ctx)).status).toBe(401);
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    expect((await COMPLETE(post({}), ctx)).status).toBe(400);
    expect((await COMPLETE(post({ durationSec: -1 }), ctx)).status).toBe(400);
    svc.completeRecording.mockResolvedValue({ status: "available" });
    const res = await COMPLETE(post({ durationSec: 42.5 }), ctx);
    expect(await res.json()).toEqual({ status: "available" });
    expect(svc.completeRecording).toHaveBeenCalledWith("u1", "s1", {
      durationSec: 42.5,
    });
  });

  it("409 passes through", async () => {
    svc.completeRecording.mockRejectedValue(
      new ApiError(409, "INVALID_STATUS", "x"),
    );
    expect((await COMPLETE(post({ durationSec: 1 }), ctx)).status).toBe(409);
  });
});

describe("GET /recording", () => {
  it("401, 404 until available, and 200 with the link", async () => {
    unauth();
    expect((await GET(new Request("http://x"), ctx)).status).toBe(401);
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    svc.getRecording.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Recording not found"),
    );
    expect((await GET(new Request("http://x"), ctx)).status).toBe(404);
    svc.getRecording.mockResolvedValue({
      url: "https://r2/get",
      mimeType: "audio/webm",
    });
    const res = await GET(new Request("http://x"), ctx);
    expect(res.status).toBe(200);
    expect(svc.getRecording).toHaveBeenLastCalledWith("u1", "s1");
  });
});
