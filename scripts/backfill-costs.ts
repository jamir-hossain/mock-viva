// Works out and stores the AI cost of conversations that were made before costs were stored.
// It uses the same code and prices as the app (src/services/costs), from what each session kept:
// the plan's tokens, the call length, the examiner's words and the scoring tokens. Sessions that
// already have a cost are left alone. Safe to run again.
// Usage: node --env-file-if-exists=.env.local --import tsx scripts/backfill-costs.ts
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { llmRatesFor } from "@/services/costs/pricing";
import {
  llmCostUsd,
  mergeCost,
  voiceCostForSession,
} from "@/services/costs/session-cost";
import { Plan } from "@/models/plan";
import { Report } from "@/models/report";
import { Session } from "@/models/session";
import { Turn } from "@/models/turn";

// Plans made before the provider was stored: take it from the model name, which is how the models
// we use are named. Anything else stays unpriced rather than guessed.
const providerOf = (model: string | undefined) =>
  model?.startsWith("gemini-") ? "gemini" : undefined;

async function main() {
  await connectDb();
  const sessions = await Session.find({ cost: { $exists: false } });
  let updated = 0;

  for (const session of sessions) {
    const parts: Parameters<typeof mergeCost>[1] = {};

    const plan = await Plan.findOne({ sessionId: session._id }).lean();
    if (plan) {
      const provider = plan.llmProvider ?? providerOf(plan.model);
      parts.plan = llmCostUsd(llmRatesFor(provider, plan.model), {
        inputTokens: plan.inputTokens ?? 0,
        outputTokens: plan.outputTokens ?? 0,
      });
    }

    // The voice and the scoring only exist once the call has ended and been scored.
    const report = await Report.findOne({ sessionId: session._id }).lean();
    if (report) {
      const examiner = await Turn.find({
        sessionId: session._id,
        speaker: "examiner",
      })
        .select("text")
        .lean();
      parts.voice = voiceCostForSession(
        session,
        examiner.map((t) => t.text),
      );
      parts.evaluation = report.llmProvider
        ? llmCostUsd(llmRatesFor(report.llmProvider, report.model), {
            inputTokens: report.inputTokens ?? 0,
            outputTokens: report.outputTokens ?? 0,
          })
        : 0; // no AI call was made for this report
    }

    if (Object.keys(parts).length === 0) continue;
    const cost = mergeCost(undefined, parts);
    await Session.updateOne({ _id: session._id }, { $set: { cost } });
    updated++;
    console.log(`session ${session._id}: $${cost.totalUsd}`, cost.unpriced);
  }

  console.log(`${sessions.length} sessions without a cost, ${updated} updated`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
