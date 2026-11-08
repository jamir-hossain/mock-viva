import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  Recording: { findOne: vi.fn(), updateOne: vi.fn() },
  storage: {
    createUploadUrl: vi.fn(),
    createPlaybackUrl: vi.fn(),
    headObject: vi.fn(),
    deleteObjects: vi.fn(),
  },
  getOwnedSession: vi.fn(),
  getStorage: vi.fn(),
}));
vi.mock("@/models/recording", () => ({ Recording: m.Recording }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/lib/storage", () => ({ getStorage: m.getStorage }));
vi.mock("@/services/sessions/get-owned-session", () => ({
  getOwnedSession: m.getOwnedSession,
}));

import { ApiError } from "@/lib/errors";
import { completeRecording } from "@/services/recordings/complete-recording";
import { createRecordingUpload } from "@/services/recordings/create-recording-upload";
import { deleteRecordingFiles } from "@/services/recordings/delete-recording-files";
import { getRecording } from "@/services/recordings/get-recording";
import { storageKeyFor } from "@/services/recordings/limits";

const ME = "507f1f77bcf86cd799439011";
const SID = "607f1f77bcf86cd799439012";
const id = (s: string) => ({ toString: () => s });
const session = (over = {}) => ({
  _id: id(SID),
  status: "evaluating",
  recordingConsent: true,
  durationSec: 300,
  ...over,
});
const upload = { mimeType: "audio/webm" as const, sizeBytes: 5_000_000 };

beforeEach(() => {
  vi.resetAllMocks();
  m.getOwnedSession.mockResolvedValue(session());
  m.getStorage.mockReturnValue(m.storage);
  m.Recording.findOne.mockResolvedValue(null);
  m.Recording.updateOne.mockResolvedValue({ modifiedCount: 1 });
  m.storage.createUploadUrl.mockResolvedValue({
    url: "https://r2/put",
    expiresAt: new Date("2026-11-10T10:10:00Z"),
  });
  m.storage.createPlaybackUrl.mockResolvedValue({
    url: "https://r2/get",
    expiresAt: new Date("2026-11-10T10:05:00Z"),
  });
});

describe("storageKeyFor", () => {
  it("is made on the server from ids and a fixed extension only", () => {
    expect(storageKeyFor("u1", "s1", "audio/webm")).toBe(
      "recordings/u1/s1.webm",
    );
    expect(storageKeyFor("u1", "s1", "audio/mp4")).toBe("recordings/u1/s1.mp4");
  });
});

describe("createRecordingUpload", () => {
  it("saves a pending recording with a server-made key and returns a signed upload link", async () => {
    const out = await createRecordingUpload(ME, SID, upload);
    expect(out).toEqual({
      uploadUrl: "https://r2/put",
      expiresAt: new Date("2026-11-10T10:10:00Z"),
    });
    expect(m.Recording.updateOne).toHaveBeenCalledWith(
      { sessionId: expect.anything() },
      {
        $set: {
          userId: ME,
          storageKey: `recordings/${ME}/${SID}.webm`,
          mimeType: "audio/webm",
          sizeBytes: 5_000_000,
          status: "pending",
        },
        $unset: { uploadedAt: 1, durationSec: 1 },
      },
      { upsert: true },
    );
    expect(m.storage.createUploadUrl).toHaveBeenCalledWith({
      key: `recordings/${ME}/${SID}.webm`,
      contentType: "audio/webm",
    });
  });

  it("also works after the report is ready (status completed)", async () => {
    m.getOwnedSession.mockResolvedValue(session({ status: "completed" }));
    await expect(createRecordingUpload(ME, SID, upload)).resolves.toMatchObject(
      { uploadUrl: "https://r2/put" },
    );
  });

  it.each(["planning", "ready", "live", "failed", "cancelled"])(
    "409 while the session is %s",
    async (status) => {
      m.getOwnedSession.mockResolvedValue(session({ status }));
      await expect(
        createRecordingUpload(ME, SID, upload),
      ).rejects.toMatchObject({ status: 409, code: "INVALID_STATUS" });
      expect(m.storage.createUploadUrl).not.toHaveBeenCalled();
    },
  );

  it("409 when the student did not agree to recording", async () => {
    m.getOwnedSession.mockResolvedValue(session({ recordingConsent: false }));
    await expect(createRecordingUpload(ME, SID, upload)).rejects.toMatchObject({
      status: 409,
    });
    expect(m.Recording.updateOne).not.toHaveBeenCalled();
  });

  it("400 FILE_TOO_LARGE above MAX_RECORDING_MB (30 MB by default)", async () => {
    await expect(
      createRecordingUpload(ME, SID, {
        ...upload,
        sizeBytes: 31 * 1024 * 1024,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "FILE_TOO_LARGE",
    });
    await expect(
      createRecordingUpload(ME, SID, {
        ...upload,
        sizeBytes: 30 * 1024 * 1024,
      }),
    ).resolves.toBeDefined();
  });

  it("409 when the recording is already saved, but a pending or failed one gets a fresh link", async () => {
    m.Recording.findOne.mockResolvedValue({ status: "available" });
    await expect(createRecordingUpload(ME, SID, upload)).rejects.toMatchObject({
      status: 409,
    });
    for (const status of ["pending", "failed", "missing"]) {
      m.Recording.findOne.mockResolvedValue({ status });
      await expect(
        createRecordingUpload(ME, SID, upload),
      ).resolves.toBeDefined();
    }
  });

  it("returns 503 and saves nothing when storage is not set up", async () => {
    m.getStorage.mockImplementation(() => {
      throw new ApiError(
        503,
        "STORAGE_UNAVAILABLE",
        "Recording storage is not available",
      );
    });
    await expect(createRecordingUpload(ME, SID, upload)).rejects.toMatchObject({
      status: 503,
    });
    expect(m.Recording.updateOne).not.toHaveBeenCalled();
  });

  it("404s for someone else's session (ownership check comes first)", async () => {
    m.getOwnedSession.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Session not found"),
    );
    await expect(createRecordingUpload(ME, SID, upload)).rejects.toMatchObject({
      status: 404,
    });
    expect(m.storage.createUploadUrl).not.toHaveBeenCalled();
  });
});

describe("completeRecording", () => {
  const pending = {
    _id: id("r1"),
    status: "pending",
    storageKey: "recordings/k.webm",
    sizeBytes: 5_000_000,
  };

  it("marks the recording available when the file is there with the announced size", async () => {
    m.Recording.findOne.mockResolvedValue(pending);
    m.storage.headObject.mockResolvedValue({ sizeBytes: 5_000_000 });
    expect(await completeRecording(ME, SID, { durationSec: 120.4 })).toEqual({
      status: "available",
    });
    expect(m.Recording.updateOne).toHaveBeenCalledWith(
      { _id: pending._id, status: "pending" },
      expect.objectContaining({
        status: "available",
        sizeBytes: 5_000_000,
        durationSec: 120,
        uploadedAt: expect.any(Date),
      }),
    );
  });

  it("never records a length longer than the call", async () => {
    m.Recording.findOne.mockResolvedValue(pending);
    m.storage.headObject.mockResolvedValue({ sizeBytes: 5_000_000 });
    await completeRecording(ME, SID, { durationSec: 3000 });
    expect(m.Recording.updateOne.mock.calls[0][1]).toMatchObject({
      durationSec: 300,
    });
  });

  it("409 and still pending when no file arrived, so the upload can be retried", async () => {
    m.Recording.findOne.mockResolvedValue(pending);
    m.storage.headObject.mockResolvedValue(null);
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
    expect(m.Recording.updateOne).not.toHaveBeenCalled();
  });

  it("deletes the file and marks it failed when the size is not what was announced", async () => {
    m.Recording.findOne.mockResolvedValue(pending);
    m.storage.headObject.mockResolvedValue({ sizeBytes: 999 });
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
    expect(m.storage.deleteObjects).toHaveBeenCalledWith(["recordings/k.webm"]);
    expect(m.Recording.updateOne).toHaveBeenCalledWith(
      { _id: pending._id, status: "pending" },
      { status: "failed" },
    );
  });

  it("deletes the file when it is over the size limit even if the sizes match", async () => {
    const huge = 40 * 1024 * 1024;
    m.Recording.findOne.mockResolvedValue({ ...pending, sizeBytes: huge });
    m.storage.headObject.mockResolvedValue({ sizeBytes: huge });
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
    expect(m.storage.deleteObjects).toHaveBeenCalled();
  });

  it("409 when there is no pending recording, or when another call completed it first", async () => {
    m.Recording.findOne.mockResolvedValue(null);
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
    m.Recording.findOne.mockResolvedValue({ ...pending, status: "available" });
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
    m.Recording.findOne.mockResolvedValue(pending);
    m.storage.headObject.mockResolvedValue({ sizeBytes: 5_000_000 });
    m.Recording.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await expect(
      completeRecording(ME, SID, { durationSec: 10 }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("looks the recording up by session AND owner", async () => {
    m.Recording.findOne.mockResolvedValue(null);
    await completeRecording(ME, SID, { durationSec: 10 }).catch(() => {});
    expect(m.Recording.findOne).toHaveBeenCalledWith({
      sessionId: expect.anything(),
      userId: ME,
    });
  });
});

describe("getRecording", () => {
  it("returns a short-lived playback link for an available recording, owner only", async () => {
    m.Recording.findOne.mockResolvedValue({
      storageKey: "recordings/k.webm",
      mimeType: "audio/webm",
      durationSec: 120,
    });
    const out = await getRecording(ME, SID);
    expect(out).toEqual({
      url: "https://r2/get",
      expiresAt: new Date("2026-11-10T10:05:00Z"),
      mimeType: "audio/webm",
      durationSec: 120,
    });
    expect(m.Recording.findOne).toHaveBeenCalledWith({
      sessionId: expect.anything(),
      userId: ME,
      status: "available",
    });
    expect(m.storage.createPlaybackUrl).toHaveBeenCalledWith({
      key: "recordings/k.webm",
      contentType: "audio/webm",
    });
  });

  it("404 until the recording is available, and for someone else's session", async () => {
    m.Recording.findOne.mockResolvedValue(null);
    await expect(getRecording(ME, SID)).rejects.toMatchObject({ status: 404 });
    m.getOwnedSession.mockRejectedValue(new ApiError(404, "NOT_FOUND", "x"));
    await expect(getRecording(ME, SID)).rejects.toMatchObject({ status: 404 });
  });

  it("never exposes the storage key", async () => {
    m.Recording.findOne.mockResolvedValue({
      storageKey: "recordings/SECRET-KEY.webm",
      mimeType: "audio/webm",
    });
    expect(JSON.stringify(await getRecording(ME, SID))).not.toContain(
      "SECRET-KEY",
    );
  });
});

describe("deleteRecordingFiles", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

  it("deletes the files, and does nothing for an empty list", async () => {
    await deleteRecordingFiles([]);
    expect(m.getStorage).not.toHaveBeenCalled();
    await deleteRecordingFiles(["a", "b"]);
    expect(m.storage.deleteObjects).toHaveBeenCalledWith(["a", "b"]);
  });

  it("does not throw when storage fails or is not configured", async () => {
    m.storage.deleteObjects.mockRejectedValue(new Error("network"));
    await expect(deleteRecordingFiles(["a"])).resolves.toBeUndefined();
    m.getStorage.mockImplementation(() => {
      throw new ApiError(503, "STORAGE_UNAVAILABLE", "x");
    });
    await expect(deleteRecordingFiles(["a"])).resolves.toBeUndefined();
  });
});
