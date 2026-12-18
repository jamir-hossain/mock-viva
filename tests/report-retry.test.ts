import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  Session: { findOne: vi.fn(), updateOne: vi.fn() },
  Report: { findOne: vi.fn() },
  Recording: { findOne: vi.fn() },
  Plan: { findOne: vi.fn() },
  Turn: { find: vi.fn() },
  Dispute: { find: vi.fn() },
  cleanupSessions: vi.fn(),
  schedule: vi.fn(),
}));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/recording", () => ({ Recording: m.Recording }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/turn", () => ({ Turn: m.Turn }));
vi.mock("@/models/dispute", () => ({ Dispute: m.Dispute }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/services/sessions/cleanup-sessions", () => ({
  cleanupSessions: m.cleanupSessions,
}));
vi.mock("@/services/evaluation/schedule-evaluation", () => ({
  scheduleEvaluation: m.schedule,
}));

import { getReport } from "@/services/sessions/get-report";
import { retryEvaluation } from "@/services/sessions/retry-evaluation";

const ME = "507f1f77bcf86cd799439011";
const SID = "607f1f77bcf86cd799439012";
const id = (s: string) => ({ toString: () => s });
const session = (over = {}) => ({
  _id: id(SID),
  userId: id(ME),
  status: "completed",
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.cleanupSessions.mockResolvedValue([]);
  m.Recording.findOne.mockReturnValue({
    select: () => ({ lean: async () => null }),
  });
  m.Session.updateOne.mockResolvedValue({ modifiedCount: 1 });
  m.Turn.find.mockReturnValue(turnsChain([]));
  m.Dispute.find.mockReturnValue(turnsChain([]));
});

// Turn.find(...).sort(...).select(...).lean()
const turnsChain = (rows: unknown[]) => {
  const c: Record<string, unknown> = {};
  c.sort = () => c;
  c.select = () => c;
  c.lean = async () => rows;

  return c;
};

describe("getReport", () => {
  const report = {
    _id: id("a07f1f77bcf86cd799439099"),
    sessionId: id(SID),
    overallScore: 80,
    summary: "Good",
    strengths: ["s"],
    improvements: ["i"],
    questionResults: [
      {
        questionId: "q1",
        asked: true,
        score: 8,
        coveredPoints: ["a"],
        missedPoints: ["b"],
        feedback: "ok",
      },
    ],
    createdAt: new Date("2026-11-10"),
  };
  const planLean = (q: unknown[]) => ({
    select: () => ({ lean: async () => ({ questions: q }) }),
  });

  it("returns the report with question text but never the expected points", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue(report);
    m.Plan.findOne.mockReturnValue(
      planLean([
        { id: "q1", topic: "Norm", question: "What?", difficulty: "easy" },
      ]),
    );
    const out = await getReport(ME, SID);
    expect(out.ready).toBe(true);
    if (!out.ready) return;
    expect(out.report.questionResults[0]).toMatchObject({
      topic: "Norm",
      question: "What?",
      score: 8,
      missedPoints: ["b"],
    });
    expect(JSON.stringify(out)).not.toMatch(/expectedPoints/);
    expect(m.Report.findOne).toHaveBeenCalledWith({
      sessionId: expect.anything(),
      userId: ME,
    });
  });

  it("includes the transcript in order, read through the owned session, with speaking metrics", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue({
      ...report,
      speakingMetrics: {
        wordsPerMinute: 120,
        fillerWordCount: 2,
        longPauseCount: 1,
      },
    });
    m.Plan.findOne.mockReturnValue(planLean([]));
    m.Turn.find.mockReturnValue(
      turnsChain([
        {
          seq: 0,
          speaker: "examiner",
          text: "Q?",
          startedAtMs: 0,
          endedAtMs: 900,
        },
        {
          seq: 1,
          speaker: "student",
          text: "A.",
          startedAtMs: 1500,
          endedAtMs: 3000,
        },
      ]),
    );
    const out = await getReport(ME, SID);

    if (!out.ready) throw new Error("expected a report");
    expect(out.report.transcript.map((t) => t.text)).toEqual(["Q?", "A."]);
    expect(out.report.speakingMetrics).toEqual({
      wordsPerMinute: 120,
      fillerWordCount: 2,
      longPauseCount: 1,
    });
    expect(m.Turn.find).toHaveBeenCalledWith({ sessionId: expect.anything() });
  });

  it("gives the report id and the questions this student already flagged", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue(report);
    m.Plan.findOne.mockReturnValue(planLean([]));
    m.Dispute.find.mockReturnValue(turnsChain([{ questionId: "q1" }]));
    const out = await getReport(ME, SID);

    if (!out.ready) throw new Error("expected a report");
    expect(out.report.id).toBe("a07f1f77bcf86cd799439099");
    expect(out.report.disputedQuestionIds).toEqual(["q1"]);
    // Only this student's flags, for this report.
    expect(m.Dispute.find).toHaveBeenCalledWith({
      reportId: report._id,
      userId: ME,
    });
  });

  it("marks transcript noise as unclear and keeps a missing pause count as null", async () => {
    m.Session.findOne.mockResolvedValue(session({ language: "bn" }));
    m.Report.findOne.mockResolvedValue({
      ...report,
      speakingMetrics: {
        wordsPerMinute: null,
        fillerWordCount: 0,
        longPauseCount: null,
      },
    });
    m.Plan.findOne.mockReturnValue(planLean([]));
    m.Turn.find.mockReturnValue(
      turnsChain([
        {
          seq: 0,
          speaker: "examiner",
          text: "জি",
          startedAtMs: 0,
          endedAtMs: 10,
        },
        {
          seq: 1,
          speaker: "student",
          text: "जी, ठीक है।",
          startedAtMs: 20,
          endedAtMs: 20,
        },
        {
          seq: 2,
          speaker: "student",
          text: "ভেক্টর একটি তীর",
          startedAtMs: 30,
          endedAtMs: 30,
        },
      ]),
    );
    const out = await getReport(ME, SID);

    if (!out.ready) throw new Error("expected a report");
    expect(out.report.transcript.map((x) => x.unclear)).toEqual([
      false,
      true,
      false,
    ]);
    expect(out.report.speakingMetrics?.longPauseCount).toBeNull();
  });

  it("a report without speaking metrics reports null", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue(report);
    m.Plan.findOne.mockReturnValue(planLean([]));
    const out = await getReport(ME, SID);
    expect(out.ready && out.report.speakingMetrics).toBeNull();
  });

  it("says whether a recording is available, so the page does not ask for one that is not there", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue(report);
    m.Plan.findOne.mockReturnValue(planLean([]));
    const without = await getReport(ME, SID);
    expect(without.ready && without.report.recordingAvailable).toBe(false);

    m.Recording.findOne.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: id("r1") }) }),
    });
    const withRecording = await getReport(ME, SID);
    expect(withRecording.ready && withRecording.report.recordingAvailable).toBe(
      true,
    );
    expect(m.Recording.findOne).toHaveBeenLastCalledWith({
      sessionId: expect.anything(),
      userId: ME,
      status: "available",
    });
  });

  it("is not ready while evaluating", async () => {
    m.Session.findOne.mockResolvedValue(session({ status: "evaluating" }));
    expect(await getReport(ME, SID)).toEqual({
      ready: false,
      status: "evaluating",
    });
    expect(m.Report.findOne).not.toHaveBeenCalled();
  });

  it.each(["failed", "live", "ready", "planning", "cancelled"])(
    "409 with the status for a %s session",
    async (status) => {
      m.Session.findOne.mockResolvedValue(session({ status }));
      await expect(getReport(ME, SID)).rejects.toMatchObject({
        status: 409,
        code: "INVALID_STATUS",
        fields: { status },
      });
    },
  );

  it("404s for someone else's session, a malformed id, or a missing report", async () => {
    m.Session.findOne.mockResolvedValue(null);
    await expect(getReport(ME, SID)).rejects.toMatchObject({ status: 404 });
    await expect(getReport(ME, "nope")).rejects.toMatchObject({ status: 404 });
    m.Session.findOne.mockResolvedValue(session());
    m.Report.findOne.mockResolvedValue(null);
    await expect(getReport(ME, SID)).rejects.toMatchObject({ status: 404 });
  });

  it("runs the cleanup first and schedules evaluation for sessions it closed", async () => {
    m.cleanupSessions.mockResolvedValue(["s9"]);
    m.Session.findOne.mockResolvedValue(session({ status: "evaluating" }));
    await getReport(ME, SID);
    expect(m.schedule).toHaveBeenCalledWith(["s9"]);
  });
});

describe("retryEvaluation", () => {
  const failed = (over = {}) =>
    session({ status: "failed", endedAt: new Date(), ...over });

  it("moves failed -> evaluating, clears the error, and schedules the evaluation", async () => {
    m.Session.findOne.mockResolvedValue(failed());
    expect(await retryEvaluation(ME, SID)).toEqual({ status: "evaluating" });
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      {
        _id: expect.anything(),
        userId: ME,
        status: "failed",
        endedAt: { $ne: null },
      },
      { status: "evaluating", $unset: { errorMessage: 1 } },
    );
    expect(m.schedule).toHaveBeenCalledWith([SID]);
  });

  it("409s unless the session failed", async () => {
    for (const status of [
      "completed",
      "evaluating",
      "live",
      "ready",
      "cancelled",
    ]) {
      m.Session.findOne.mockResolvedValue(session({ status }));
      await expect(retryEvaluation(ME, SID)).rejects.toMatchObject({
        status: 409,
      });
    }
    expect(m.schedule).not.toHaveBeenCalled();
  });

  it("409s for a session that failed during planning (no call to evaluate)", async () => {
    m.Session.findOne.mockResolvedValue(failed({ endedAt: undefined }));
    await expect(retryEvaluation(ME, SID)).rejects.toMatchObject({
      status: 409,
    });
    expect(m.Session.updateOne).not.toHaveBeenCalled();
  });

  it("only one of two quick retries wins", async () => {
    m.Session.findOne.mockResolvedValue(failed());
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await expect(retryEvaluation(ME, SID)).rejects.toMatchObject({
      status: 409,
    });
    expect(m.schedule).not.toHaveBeenCalled();
  });

  it("404s for someone else's session", async () => {
    m.Session.findOne.mockResolvedValue(null);
    await expect(retryEvaluation(ME, SID)).rejects.toMatchObject({
      status: 404,
    });
  });
});
