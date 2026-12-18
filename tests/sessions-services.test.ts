import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  Session: {
    create: vi.fn(),
    countDocuments: vi.fn(),
    updateOne: vi.fn(),
    findOne: vi.fn(),
    find: vi.fn(),
    deleteOne: vi.fn(),
  },
  Material: { find: vi.fn() },
  Plan: { create: vi.fn(), findOne: vi.fn(), deleteMany: vi.fn() },
  Report: { find: vi.fn(), deleteMany: vi.fn() },
  Turn: { deleteMany: vi.fn() },
  Dispute: { deleteMany: vi.fn() },
  Recording: { deleteMany: vi.fn(), find: vi.fn() },
  deleteRecordingFiles: vi.fn(),
  generateJson: vi.fn(),
  assertMinutesFor: vi.fn(),
  cleanupSessions: vi.fn(),
  scheduleEvaluation: vi.fn(),
  getReviewTopics: vi.fn(),
}));
vi.mock("@/services/progress/get-review-topics", () => ({
  getReviewTopics: m.getReviewTopics,
}));
vi.mock("@/models/session", () => ({ Session: m.Session }));
vi.mock("@/models/material", () => ({ Material: m.Material }));
vi.mock("@/models/plan", () => ({ Plan: m.Plan }));
vi.mock("@/models/report", () => ({ Report: m.Report }));
vi.mock("@/models/turn", () => ({ Turn: m.Turn }));
vi.mock("@/models/dispute", () => ({ Dispute: m.Dispute }));
vi.mock("@/models/recording", () => ({ Recording: m.Recording }));
// Runs the transaction callback directly; an error thrown inside it aborts, as in MongoDB.
vi.mock("@/lib/db", () => ({
  connectDb: vi.fn(),
  withTransaction: async (fn: (s: unknown) => Promise<void>) =>
    fn({ tx: true }),
}));
vi.mock("@/lib/ai/llm", () => ({
  getLlm: () => ({
    name: "gemini",
    model: "gemini-3.5-flash-lite",
    generateJson: m.generateJson,
  }),
}));
vi.mock("@/services/sessions/cleanup-sessions", () => ({
  cleanupSessions: m.cleanupSessions,
}));
vi.mock("@/services/evaluation/schedule-evaluation", () => ({
  scheduleEvaluation: m.scheduleEvaluation,
}));
vi.mock("@/services/recordings/delete-recording-files", () => ({
  deleteRecordingFiles: m.deleteRecordingFiles,
}));
vi.mock("@/services/usage/assert-minutes-for", () => ({
  assertMinutesFor: m.assertMinutesFor,
}));

import { cancelSession } from "@/services/sessions/cancel-session";
import { createSession } from "@/services/sessions/create-session";
import { deleteSession } from "@/services/sessions/delete-session";
import { getSession } from "@/services/sessions/get-session";
import { listSessions } from "@/services/sessions/list-sessions";

const ME = "507f1f77bcf86cd799439011";
const SID = "607f1f77bcf86cd799439012";
const MAT = "707f1f77bcf86cd799439013";
const id = (s: string) => ({ toString: () => s });

const input = {
  materialIds: [MAT],
  mode: "viva" as const,
  language: "en" as const,
  durationSec: 300 as const,
  recordingConsent: true,
  persona: "friendly_examiner" as const,
};
const material = (over = {}) => ({
  _id: id(MAT),
  title: "Notes",
  kind: "notes",
  charCount: 1000,
  sections: [{ heading: "1. A", text: "text" }],
  ...over,
});
const planOut = {
  data: {
    questions: [
      {
        id: "zzz",
        topic: "t",
        question: "q?",
        difficulty: "easy",
        expectedPoints: ["a", "b"],
        sourceSection: "s",
      },
      {
        id: "zzz",
        topic: "t2",
        question: "q2?",
        difficulty: "hard",
        expectedPoints: ["c", "d"],
        sourceSection: "s",
      },
    ],
  },
  usage: { inputTokens: 100, outputTokens: 50 },
};

beforeEach(() => {
  vi.resetAllMocks();
  m.Session.countDocuments.mockResolvedValue(0);
  m.Material.find.mockResolvedValue([material()]);
  m.Session.create.mockImplementation(async (d) => ({ _id: id(SID), ...d }));
  m.Session.updateOne.mockResolvedValue({ modifiedCount: 1 });
  m.generateJson.mockResolvedValue(planOut);
  m.cleanupSessions.mockResolvedValue([]);
  m.getReviewTopics.mockResolvedValue([]);
  m.Recording.find.mockReturnValue({
    select: () => ({ lean: async () => [] }),
  });
});

describe("createSession and weak topics", () => {
  it("asks for the weak topics of the chosen materials and puts them in the plan prompt", async () => {
    m.getReviewTopics.mockResolvedValue([
      { topic: "ACID", rollingScore: 3, lastPracticedAt: new Date() },
    ]);
    await createSession(ME, input);
    expect(m.getReviewTopics).toHaveBeenCalledWith(ME, input.materialIds);
    const prompt = m.generateJson.mock.calls[0][0].prompt as string;
    expect(prompt).toContain("<review_topics>ACID</review_topics>");
  });

  it("still creates the session when the topic lookup fails", async () => {
    m.getReviewTopics.mockRejectedValue(new Error("db hiccup"));
    const out = await createSession(ME, input);
    expect(out.status).toBe("ready");
    expect(m.generateJson.mock.calls[0][0].prompt).not.toContain(
      "review_topics",
    );
  });
});

describe("createSession", () => {
  it("creates a session, saves the plan and marks it ready", async () => {
    const out = await createSession(ME, input);
    expect(out).toEqual({ id: SID, status: "ready", questionCount: 2 });
    expect(m.Session.create.mock.calls[0][0]).toMatchObject({
      userId: ME,
      status: "planning",
      recordingConsent: true,
    });

    const [[docs, opts]] = m.Plan.create.mock.calls;
    expect(opts).toEqual({ session: { tx: true } });
    expect(docs[0]).toMatchObject({
      llmProvider: "gemini",
      model: "gemini-3.5-flash-lite",
      inputTokens: 100,
      outputTokens: 50,
    });
    // Ids are numbered by us, not taken from the model.
    expect(docs[0].questions.map((q: { id: string }) => q.id)).toEqual([
      "q1",
      "q2",
    ]);
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      { _id: expect.anything(), userId: ME, status: "planning" },
      // 100 input and 50 output tokens of gemini-3.5-flash-lite ($0.15 and $1.25 per million tokens)
      {
        status: "ready",
        cost: { planUsd: 0.0000775, totalUsd: 0.0000775, unpriced: [] },
      },
      { session: { tx: true } },
    );
  });

  it("never returns the plan or its expected points", async () => {
    const out = await createSession(ME, input);
    expect(Object.keys(out).sort()).toEqual(["id", "questionCount", "status"]);
  });

  it("429s after 10 sessions in the last hour, before any AI call", async () => {
    m.Session.countDocuments.mockResolvedValue(10);
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
    });
    expect(m.generateJson).not.toHaveBeenCalled();
  });

  it("passes through NO_MINUTES_LEFT and creates nothing", async () => {
    m.assertMinutesFor.mockRejectedValue(
      Object.assign(new Error("x"), { status: 402, code: "NO_MINUTES_LEFT" }),
    );
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 402,
    });
    expect(m.Session.create).not.toHaveBeenCalled();
  });

  it("looks materials up with ownership and 404s if any is missing", async () => {
    m.Material.find.mockResolvedValue([]);
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 404,
    });
    expect(m.Material.find).toHaveBeenCalledWith({
      _id: { $in: [MAT] },
      userId: ME,
    });
    expect(m.Session.create).not.toHaveBeenCalled();
  });

  it("400s when the materials together exceed 300,000 characters", async () => {
    m.Material.find.mockResolvedValue([material({ charCount: 300_001 })]);
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
  });

  it("marks the session failed and saves no plan when the AI call fails", async () => {
    m.generateJson.mockRejectedValue(
      Object.assign(new Error("ai"), {
        status: 502,
        code: "AI_PROVIDER_ERROR",
      }),
    );
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 502,
    });
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      { _id: SID, status: "planning" },
      expect.objectContaining({ status: "failed" }),
    );
    expect(m.Plan.create).not.toHaveBeenCalled();
  });

  it("aborts with 409 when the session left `planning` before the plan was saved", async () => {
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await expect(createSession(ME, input)).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATUS",
    });
  });
});

describe("getSession", () => {
  const session = (over = {}) => ({
    _id: id(SID),
    mode: "viva",
    language: "en",
    persona: "friendly_examiner",
    durationSec: 300,
    recordingConsent: false,
    status: "ready",
    materialIds: [id(MAT), id("807f1f77bcf86cd799439014")],
    createdAt: new Date(),
    ...over,
  });
  const lean = (data: unknown) => ({
    select: () => ({ lean: async () => data }),
  });

  it("404s for someone else's session (ownership in the query) and for a malformed id", async () => {
    m.Session.findOne.mockResolvedValue(null);
    await expect(getSession(ME, SID)).rejects.toMatchObject({ status: 404 });
    expect(m.Session.findOne).toHaveBeenCalledWith({ _id: SID, userId: ME });
    await expect(getSession(ME, "nope")).rejects.toMatchObject({ status: 404 });
  });

  it("returns the question count and flags a deleted material, without the plan", async () => {
    m.Session.findOne.mockResolvedValue(session());
    m.Plan.findOne.mockReturnValue(
      lean({ questions: [{ id: "q1" }, { id: "q2" }] }),
    );
    m.Material.find.mockReturnValue(lean([{ _id: id(MAT), title: "Notes" }]));
    const out = await getSession(ME, SID);
    expect(out.questionCount).toBe(2);
    expect(out.materials).toEqual([
      { id: MAT, title: "Notes", deleted: false },
      { id: "807f1f77bcf86cd799439014", title: null, deleted: true },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/expectedPoints/);
  });
});

describe("cleanup on read", () => {
  it("runs the cleanup first and schedules evaluation for the sessions it closed", async () => {
    m.cleanupSessions.mockResolvedValue(["s9"]);
    m.Session.findOne.mockResolvedValue(null);
    await expect(getSession(ME, SID)).rejects.toMatchObject({ status: 404 });
    expect(m.cleanupSessions).toHaveBeenCalledWith(ME);
    expect(m.scheduleEvaluation).toHaveBeenCalledWith(["s9"]);
  });
});

describe("listSessions", () => {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      _id: id(`70000000000000000000000${i}`),
      mode: "viva",
      language: "en",
      durationSec: 300,
      status: "completed",
      createdAt: new Date(),
    }));
  const findChain = (data: unknown[]) => {
    const q = {
      sort: vi.fn(),
      limit: vi.fn(),
      lean: vi.fn().mockResolvedValue(data),
    };
    q.sort.mockReturnValue(q);
    q.limit.mockReturnValue(q);

    return q;
  };

  it("filters by owner and status, joins the report score, and paginates", async () => {
    const q = findChain(rows(3));
    m.Session.find.mockReturnValue(q);
    m.Report.find.mockReturnValue({
      select: () => ({
        lean: async () => [
          { sessionId: id("700000000000000000000000"), overallScore: 72 },
        ],
      }),
    });
    const out = await listSessions(ME, { limit: 2, status: "completed" });
    expect(m.Session.find).toHaveBeenCalledWith({
      userId: ME,
      status: "completed",
    });
    expect(out.items.map((i) => i.overallScore)).toEqual([72, null]);
    expect(out.nextCursor).toBe("700000000000000000000001");
  });
});

describe("cancelSession", () => {
  it("cancels a ready session", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "ready" });
    await expect(cancelSession(ME, SID)).resolves.toBeUndefined();
    expect(m.Session.updateOne).toHaveBeenCalledWith(
      { _id: expect.anything(), userId: ME, status: "ready" },
      { status: "cancelled" },
    );
  });

  it("409s for any other status, 404s for someone else's session", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "live" });
    await expect(cancelSession(ME, SID)).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATUS",
    });
    m.Session.findOne.mockResolvedValue(null);
    await expect(cancelSession(ME, SID)).rejects.toMatchObject({ status: 404 });
  });

  it("409s if the session started between the read and the update", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "ready" });
    m.Session.updateOne.mockResolvedValue({ modifiedCount: 0 });
    await expect(cancelSession(ME, SID)).rejects.toMatchObject({ status: 409 });
  });
});

describe("deleteSession", () => {
  const tx = { session: { tx: true } };

  it("deletes the session and everything attached to it in one transaction", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "completed" });
    m.Session.deleteOne.mockResolvedValue({ deletedCount: 1 });
    await deleteSession(ME, SID);
    for (const model of [m.Turn, m.Dispute, m.Report, m.Plan, m.Recording]) {
      expect(model.deleteMany).toHaveBeenCalledWith(
        { sessionId: expect.anything() },
        tx,
      );
    }
    expect(m.Session.deleteOne).toHaveBeenCalledWith(
      { _id: expect.anything(), userId: ME, status: "completed" },
      tx,
    );
  });

  it("removes the audio files from storage after the records are deleted", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "completed" });
    m.Session.deleteOne.mockResolvedValue({ deletedCount: 1 });
    m.Recording.find.mockReturnValue({
      select: () => ({
        lean: async () => [{ storageKey: "recordings/u/s.webm" }],
      }),
    });
    await deleteSession(ME, SID);
    expect(m.deleteRecordingFiles).toHaveBeenCalledWith([
      "recordings/u/s.webm",
    ]);
  });

  it("keeps the files if the delete was aborted", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "ready" });
    m.Session.deleteOne.mockResolvedValue({ deletedCount: 0 });
    m.Recording.find.mockReturnValue({
      select: () => ({
        lean: async () => [{ storageKey: "recordings/u/s.webm" }],
      }),
    });
    await expect(deleteSession(ME, SID)).rejects.toMatchObject({ status: 409 });
    expect(m.deleteRecordingFiles).not.toHaveBeenCalled();
  });

  it("refuses while live or evaluating, and 404s for someone else's session", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "live" });
    await expect(deleteSession(ME, SID)).rejects.toMatchObject({ status: 409 });
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "evaluating" });
    await expect(deleteSession(ME, SID)).rejects.toMatchObject({ status: 409 });
    m.Session.findOne.mockResolvedValue(null);
    await expect(deleteSession(ME, SID)).rejects.toMatchObject({ status: 404 });
    expect(m.Turn.deleteMany).not.toHaveBeenCalled();
  });

  it("aborts (throws inside the transaction) if the session changed meanwhile", async () => {
    m.Session.findOne.mockResolvedValue({ _id: id(SID), status: "ready" });
    m.Session.deleteOne.mockResolvedValue({ deletedCount: 0 });
    await expect(deleteSession(ME, SID)).rejects.toMatchObject({ status: 409 });
  });
});
