import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  Session: {
    findOne: vi.fn(),
    find: vi.fn(),
    updateOne: vi.fn(),
    updateMany: vi.fn(),
  },
  User: { updateOne: vi.fn() },
  Plan: { findOne: vi.fn() },
  Recording: { updateMany: vi.fn(), find: vi.fn() },
  deleteRecordingFiles: vi.fn(),
  Turn: { bulkWrite: vi.fn() },
  assertMinutesFor: vi.fn(),
  createClientToken: vi.fn(),
  schedule: vi.fn(),
  voice: { keeps: false },
}));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/user", () => ({ User: m.User }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/recording", () => ({ Recording: m.Recording }));
vi.mock("@/services/recordings/delete-recording-files", () => ({
  deleteRecordingFiles: m.deleteRecordingFiles,
}));
vi.mock("@/models/turn", () => ({ Turn: m.Turn }));
vi.mock("@/lib/db", () => ({
  connectDb: vi.fn(),
  withTransaction: async (fn: (s: unknown) => Promise<void>) =>
    fn({ tx: true }),
}));
vi.mock("@/services/usage/assert-minutes-for", () => ({
  assertMinutesFor: m.assertMinutesFor,
}));
vi.mock("@/services/evaluation/schedule-evaluation", () => ({
  scheduleEvaluation: m.schedule,
}));
vi.mock("@/lib/voice", () => ({
  getVoiceProvider: () => ({
    name: "gemini",
    model: "voice-model",
    get keepsInstructionsOnServer() {
      return m.voice.keeps;
    },
    createClientToken: m.createClientToken,
  }),
}));

import { cleanupSessions } from "@/services/sessions/cleanup-sessions";
import { endLiveSession } from "@/services/sessions/end-live-session";
import { endSession } from "@/services/sessions/end-session";
import { saveTurns } from "@/services/sessions/save-turns";
import { startSession } from "@/services/sessions/start-session";

const ME = "507f1f77bcf86cd799439011";
const SID = "607f1f77bcf86cd799439012";
const id = (s: string) => ({ toString: () => s });
const T0 = new Date("2026-11-10T10:00:00Z");

const session = (over = {}) => ({
  _id: id(SID),
  userId: id(ME),
  status: "ready",
  mode: "viva",
  language: "en",
  persona: "friendly_examiner",
  durationSec: 300,
  materialIds: [],
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: T0 });
  m.voice.keeps = false;
  m.Session.updateOne.mockResolvedValue({ modifiedCount: 1 });
  m.Session.updateMany.mockResolvedValue({ modifiedCount: 0 });
  m.Recording.find.mockReturnValue({
    select: () => ({ lean: async () => [] }),
  });
});

describe("startSession", () => {
  const plan = {
    questions: [
      { topic: "T", question: "Q?", expectedPoints: ["SECRET", "B"] },
    ],
  };
  beforeEach(() => {
    m.Session.findOne.mockResolvedValue(session());
    m.Plan.findOne.mockResolvedValue(plan);
    m.createClientToken.mockResolvedValue({
      token: "tok",
      connectOptions: { model: "voice-model" },
    });
  });

  it("sets server times, creates the token, and moves ready -> live", async () => {
    const out = await startSession(ME, SID);
    expect(out).toEqual({
      provider: "gemini",
      token: "tok",
      connectOptions: { model: "voice-model" },
      startedAt: T0,
      expiresAt: new Date(T0.getTime() + 300_000),
    });
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      { _id: expect.anything(), userId: expect.anything(), status: "ready" },
      expect.objectContaining({
        status: "live",
        startedAt: T0,
        voiceProvider: "gemini",
        voiceModel: "voice-model",
      }),
    );
  });

  it("keeps the expected points out of the instructions unless the provider keeps them private", async () => {
    await startSession(ME, SID);
    expect(m.createClientToken.mock.calls[0][0].instructions).not.toContain(
      "SECRET",
    );
    m.voice.keeps = true;
    await startSession(ME, SID);
    expect(m.createClientToken.mock.calls[1][0].instructions).toContain(
      "SECRET",
    );
  });

  it("409s for a session that is not ready, without creating a token", async () => {
    m.Session.findOne.mockResolvedValue(session({ status: "live" }));
    await expect(startSession(ME, SID)).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATUS",
    });
    expect(m.createClientToken).not.toHaveBeenCalled();
  });

  it("404s for someone else's session", async () => {
    m.Session.findOne.mockResolvedValue(null);
    await expect(startSession(ME, SID)).rejects.toMatchObject({ status: 404 });
  });

  it("passes through NO_MINUTES_LEFT before any token is created", async () => {
    m.assertMinutesFor.mockRejectedValue(
      Object.assign(new Error("x"), { status: 402 }),
    );
    await expect(startSession(ME, SID)).rejects.toMatchObject({ status: 402 });
    expect(m.createClientToken).not.toHaveBeenCalled();
  });

  it("409s when a second start wins the race", async () => {
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await expect(startSession(ME, SID)).rejects.toMatchObject({ status: 409 });
  });

  it("does not start the session if token creation fails", async () => {
    m.createClientToken.mockRejectedValue(
      Object.assign(new Error("x"), { status: 502 }),
    );
    await expect(startSession(ME, SID)).rejects.toMatchObject({ status: 502 });
    expect(m.Session.updateOne).not.toHaveBeenCalled();
  });
});

describe("saveTurns", () => {
  const live = (over = {}) =>
    session({
      status: "live",
      startedAt: T0,
      expiresAt: new Date(T0.getTime() + 300_000),
      ...over,
    });
  const turns = [
    {
      seq: 0,
      speaker: "examiner" as const,
      text: "Hi",
      startedAtMs: 0,
      endedAtMs: 500,
    },
    {
      seq: 1,
      speaker: "student" as const,
      text: "Hello",
      startedAtMs: 600,
      endedAtMs: 900,
    },
  ];

  it("upserts by (sessionId, seq) and reports how many were new", async () => {
    m.Session.findOne.mockResolvedValue(live());
    m.Turn.bulkWrite.mockResolvedValue({ upsertedCount: 1 });
    expect(await saveTurns(ME, SID, { turns })).toEqual({ saved: 1 });
    const [ops, opts] = m.Turn.bulkWrite.mock.calls[0];
    expect(opts).toEqual({ ordered: false });
    expect(ops[0].updateOne.filter).toEqual({
      sessionId: expect.anything(),
      seq: 0,
    });
    expect(ops[0].updateOne.upsert).toBe(true);
  });

  it("accepts a late batch within 60 seconds after the end time", async () => {
    vi.setSystemTime(new Date(T0.getTime() + 300_000 + 59_000));
    m.Session.findOne.mockResolvedValue(live({ status: "evaluating" }));
    m.Turn.bulkWrite.mockResolvedValue({ upsertedCount: 2 });
    await expect(saveTurns(ME, SID, { turns })).resolves.toEqual({ saved: 2 });
  });

  it("rejects a batch more than 60 seconds after the end time", async () => {
    vi.setSystemTime(new Date(T0.getTime() + 300_000 + 61_000));
    m.Session.findOne.mockResolvedValue(live());
    await expect(saveTurns(ME, SID, { turns })).rejects.toMatchObject({
      status: 409,
    });
    expect(m.Turn.bulkWrite).not.toHaveBeenCalled();
  });

  it("rejects sessions that are not in a call, and 404s for someone else's", async () => {
    m.Session.findOne.mockResolvedValue(session({ status: "ready" }));
    await expect(saveTurns(ME, SID, { turns })).rejects.toMatchObject({
      status: 409,
    });
    m.Session.findOne.mockResolvedValue(
      session({ status: "completed", expiresAt: new Date(Date.now() + 1000) }),
    );
    await expect(saveTurns(ME, SID, { turns })).rejects.toMatchObject({
      status: 409,
    });
    m.Session.findOne.mockResolvedValue(null);
    await expect(saveTurns(ME, SID, { turns })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("endLiveSession", () => {
  const live = {
    _id: SID,
    userId: ME,
    startedAt: T0,
    expiresAt: new Date(T0.getTime() + 300_000),
  };

  it("charges min(now, expiresAt) - startedAt, in the same transaction as the status change", async () => {
    const ended = await endLiveSession(
      live,
      "student_ended",
      new Date(T0.getTime() + 125_900),
    );
    expect(ended).toBe(true);
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      { _id: expect.anything(), userId: expect.anything(), status: "live" },
      {
        status: "evaluating",
        endedAt: new Date(T0.getTime() + 125_900),
        endReason: "student_ended",
        secondsUsed: 125,
      },
      { session: { tx: true } },
    );
    expect(m.User.updateOne).toHaveBeenCalledWith(
      { _id: expect.anything() },
      { $inc: { secondsUsedThisPeriod: 125 } },
      { session: { tx: true } },
    );
  });

  it("never credits time past expiresAt, even if the client stayed connected", async () => {
    await endLiveSession(live, "time_up", new Date(T0.getTime() + 900_000));
    expect(m.User.updateOne.mock.calls[0][1]).toEqual({
      $inc: { secondsUsedThisPeriod: 300 },
    });
  });

  it("adds no usage and returns false when someone else already ended it", async () => {
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    expect(await endLiveSession(live, "student_ended")).toBe(false);
    expect(m.User.updateOne).not.toHaveBeenCalled();
  });
});

describe("endSession", () => {
  const live = session({
    status: "live",
    startedAt: T0,
    expiresAt: new Date(T0.getTime() + 300_000),
  });

  it("ends a live session and schedules the evaluation once", async () => {
    m.Session.findOne.mockResolvedValue(live);
    expect(await endSession(ME, SID, { reason: "student_ended" })).toEqual({
      status: "evaluating",
    });
    expect(m.schedule).toHaveBeenCalledWith([SID]);
  });

  it("does not schedule a second evaluation if another request ended it first", async () => {
    m.Session.findOne.mockResolvedValue(live);
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await endSession(ME, SID, { reason: "student_ended" });
    expect(m.schedule).not.toHaveBeenCalled();
  });

  it("is safe to call twice: it reports the current status", async () => {
    for (const status of ["evaluating", "completed", "failed"]) {
      m.Session.findOne.mockResolvedValue(session({ status }));
      expect(await endSession(ME, SID, { reason: "time_up" })).toEqual({
        status,
      });
    }
    expect(m.schedule).not.toHaveBeenCalled();
    expect(m.Session.updateOne).not.toHaveBeenCalled();
  });

  it("409s for a session that never started, 404s for someone else's", async () => {
    m.Session.findOne.mockResolvedValue(session({ status: "ready" }));
    await expect(
      endSession(ME, SID, { reason: "time_up" }),
    ).rejects.toMatchObject({ status: 409 });
    m.Session.findOne.mockResolvedValue(null);
    await expect(
      endSession(ME, SID, { reason: "time_up" }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("cleanupSessions", () => {
  it("ends calls 2+ minutes past their end time as `disconnected` and returns ids to evaluate", async () => {
    const expiresAt = new Date(T0.getTime() - 3 * 60_000);
    m.Session.find.mockResolvedValue([
      {
        _id: id(SID),
        userId: id(ME),
        startedAt: new Date(expiresAt.getTime() - 300_000),
        expiresAt,
      },
    ]);
    const ids = await cleanupSessions(ME, T0);
    expect(ids).toEqual([SID]);
    expect(m.Session.find).toHaveBeenCalledWith({
      userId: ME,
      status: "live",
      expiresAt: { $lt: new Date(T0.getTime() - 2 * 60_000) },
    });
    // Charged the full length, never more.
    expect(m.User.updateOne.mock.calls[0][1]).toEqual({
      $inc: { secondsUsedThisPeriod: 300 },
    });
  });

  it("deletes the file of an upload that never finished, then marks the recording missing", async () => {
    m.Session.find.mockResolvedValue([]);
    m.Recording.find.mockReturnValue({
      select: () => ({
        lean: async () => [
          { storageKey: "recordings/u/a.webm" },
          { storageKey: "recordings/u/b.webm" },
        ],
      }),
    });
    await cleanupSessions(ME, T0);
    const stale = {
      userId: ME,
      status: "pending",
      createdAt: { $lt: new Date(T0.getTime() - 24 * 3600_000) },
    };
    expect(m.Recording.find).toHaveBeenCalledWith(stale);
    expect(m.deleteRecordingFiles).toHaveBeenCalledWith([
      "recordings/u/a.webm",
      "recordings/u/b.webm",
    ]);
    expect(m.Recording.updateMany).toHaveBeenCalledWith(stale, {
      status: "missing",
    });
  });

  it("touches no recordings when none are stale", async () => {
    m.Session.find.mockResolvedValue([]);
    m.Recording.find.mockReturnValue({
      select: () => ({ lean: async () => [] }),
    });
    await cleanupSessions(ME, T0);
    expect(m.deleteRecordingFiles).not.toHaveBeenCalled();
    expect(m.Recording.updateMany).not.toHaveBeenCalled();
  });

  it("does not evaluate a call that another request already ended", async () => {
    m.Session.find.mockResolvedValue([
      {
        _id: id(SID),
        userId: id(ME),
        startedAt: new Date(T0.getTime() - 900_000),
        expiresAt: new Date(T0.getTime() - 600_000),
      },
    ]);
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    expect(await cleanupSessions(ME, T0)).toEqual([]);
  });

  it("closes stale sessions: planning -> failed, ready -> cancelled, stuck evaluating -> failed", async () => {
    m.Session.find.mockResolvedValue([]);
    await cleanupSessions(ME, T0);
    const calls = m.Session.updateMany.mock.calls;
    const day = new Date(T0.getTime() - 24 * 3600_000);
    expect(calls[0]).toEqual([
      { userId: ME, status: "planning", createdAt: { $lt: day } },
      expect.objectContaining({ status: "failed" }),
    ]);
    expect(calls[1]).toEqual([
      { userId: ME, status: "ready", createdAt: { $lt: day } },
      { status: "cancelled" },
    ]);
    expect(calls[2][0]).toEqual({
      userId: ME,
      status: "evaluating",
      updatedAt: { $lt: new Date(T0.getTime() - 5 * 60_000) },
    });
    expect(calls[2][1]).toMatchObject({ status: "failed" });
  });
});
