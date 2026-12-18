import type { ClientSession, Types } from 'mongoose';
import { Material } from '@/models/material';
import { TopicProgress } from '@/models/topic-progress';
import {
   materialForSection,
   scoresByTopic,
   type PlannedQuestion,
   type QuestionScore,
} from './topic-scores';

// Adds this session's score for each topic it asked about. Runs inside the evaluation's transaction
// (pass `tx`), so the report and the progress either both save or neither does.
export async function updateTopicProgress(
   args: {
      userId: Types.ObjectId | string;
      materialIds: (Types.ObjectId | string)[];
      questions: PlannedQuestion[];
      results: QuestionScore[];
   },
   tx: ClientSession,
   now = new Date(),
): Promise<void> {
   const topics = scoresByTopic(args.questions, args.results);

   if (topics.length === 0) return;

   const materials = await Material.find({
      _id: { $in: args.materialIds },
      userId: args.userId,
   })
      .select('sections.heading')
      .session(tx)
      .lean();
   const refs = materials.map((m) => ({
      id: m._id.toString(),
      headings: m.sections.map((s) => s.heading),
   }));

   for (const t of topics) {
      const materialId = materialForSection(t.sourceSection, refs);

      // The material was deleted since the call: there is nothing to attach progress to.
      if (!materialId) continue;
      // An aggregation-pipeline update keeps the last three scores and their average in one atomic
      // step, so two evaluations of the same topic cannot overwrite each other.
      await TopicProgress.updateOne(
         { userId: args.userId, materialId, topic: t.topic },
         [
            {
               $set: {
                  recentScores: {
                     $slice: [
                        {
                           $concatArrays: [
                              { $ifNull: ['$recentScores', []] },
                              [t.score],
                           ],
                        },
                        -3,
                     ],
                  },
                  lastPracticedAt: now,
               },
            },
            { $set: { rollingScore: { $avg: '$recentScores' } } },
         ],
         { upsert: true, session: tx, updatePipeline: true },
      );
   }
}
