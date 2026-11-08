import { ApiError } from "@/lib/errors";
import { Plan } from "@/models/plan";
import { Recording } from "@/models/recording";
import { Report } from "@/models/report";
import { scheduleEvaluation } from "@/services/evaluation/schedule-evaluation";
import { cleanupSessions } from "./cleanup-sessions";
import { getOwnedSession } from "./get-owned-session";

export type ReportResult =
  | { ready: false; status: "evaluating" }
  | { ready: true; report: ReturnType<typeof toReportDto> };

// `completed` -> the report. `evaluating` -> not ready yet (the client polls). Anything else is a 409
// whose `fields.status` tells the client what happened (for example `failed` -> offer a retry).
export async function getReport(
  userId: string,
  sessionId: string,
): Promise<ReportResult> {
  // Closes a stuck evaluation first, so polling eventually shows `failed` instead of waiting forever.
  scheduleEvaluation(await cleanupSessions(userId));
  const session = await getOwnedSession(userId, sessionId);

  if (session.status === "evaluating")
    return { ready: false, status: "evaluating" };
  if (session.status !== "completed") {
    throw new ApiError(
      409,
      "INVALID_STATUS",
      `This session has no report (status: ${session.status})`,
      {
        status: session.status,
      },
    );
  }

  const report = await Report.findOne({ sessionId: session._id, userId });
  if (!report) throw new ApiError(404, "NOT_FOUND", "Report not found");

  // Question text comes from the plan, but never the expected points (CLAUDE.md rule 5).
  const plan = await Plan.findOne({ sessionId: session._id })
    .select(
      "questions.id questions.topic questions.question questions.difficulty",
    )
    .lean();
  const questionById = new Map((plan?.questions ?? []).map((q) => [q.id, q]));
  // So the page asks for the audio only when there is some, instead of causing a 404 for every report.
  const recording = await Recording.findOne({
    sessionId: session._id,
    userId,
    status: "available",
  })
    .select("_id")
    .lean();
  return {
    ready: true,
    report: toReportDto(report, questionById, Boolean(recording)),
  };
}

type ReportLike = {
  sessionId: { toString(): string };
  overallScore: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  questionResults: {
    questionId: string;
    asked: boolean;
    score: number;
    coveredPoints: string[];
    missedPoints: string[];
    feedback: string;
  }[];
  createdAt?: Date;
};

function toReportDto(
  report: ReportLike,
  questions: Map<
    string,
    { topic: string; question: string; difficulty: string }
  >,
  recordingAvailable: boolean,
) {
  return {
    sessionId: report.sessionId.toString(),
    overallScore: report.overallScore,
    summary: report.summary,
    strengths: report.strengths,
    improvements: report.improvements,
    questionResults: report.questionResults.map((r) => ({
      questionId: r.questionId,
      topic: questions.get(r.questionId)?.topic ?? null,
      question: questions.get(r.questionId)?.question ?? null,
      difficulty: questions.get(r.questionId)?.difficulty ?? null,
      asked: r.asked,
      score: r.score,
      coveredPoints: r.coveredPoints,
      missedPoints: r.missedPoints,
      feedback: r.feedback,
    })),
    recordingAvailable,
    createdAt: report.createdAt ?? null,
  };
}
