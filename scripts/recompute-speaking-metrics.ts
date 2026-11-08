// Recomputes the speaking metrics of every report from its saved transcript, with the current
// algorithm (src/lib/speaking.ts). Only that derived field is rewritten: scores, summaries and the
// transcript are never touched. Safe to run again. Needed after the algorithm changes, for example
// when it stopped trusting transcript timing that only recorded when text arrived.
// Usage: pnpm db:metrics   (reads .env.local)
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { calculateSpeakingMetrics } from "@/lib/speaking";
import { withoutUnclearTurns } from "@/lib/transcript-quality";
import { Report } from "@/models/report";
import { Session } from "@/models/session";
import { Turn } from "@/models/turn";

async function main() {
  await connectDb();
  const reports = await Report.find({ model: { $ne: "none" } })
    .select("sessionId speakingMetrics")
    .lean();
  let changed = 0;

  for (const report of reports) {
    const session = await Session.findById(report.sessionId)
      .select("language")
      .lean();
    if (!session) continue;
    const turns = await Turn.find({ sessionId: report.sessionId })
      .sort({ seq: 1 })
      .lean();
    const metrics = calculateSpeakingMetrics(
      withoutUnclearTurns(turns, session.language),
    );
    if (
      JSON.stringify(metrics) === JSON.stringify(report.speakingMetrics ?? null)
    )
      continue;

    await Report.updateOne(
      { _id: report._id },
      metrics
        ? { $set: { speakingMetrics: metrics } }
        : { $unset: { speakingMetrics: "" } },
    );
    changed++;
    console.log(
      `session ${report.sessionId}: ${JSON.stringify(report.speakingMetrics)} -> ${JSON.stringify(metrics)}`,
    );
  }
  console.log(`${reports.length} reports checked, ${changed} updated`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
