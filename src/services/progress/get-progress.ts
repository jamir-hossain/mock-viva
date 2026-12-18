import { connectDb } from '@/lib/db';
import { Material } from '@/models/material';
import { Report } from '@/models/report';
import { TopicProgress } from '@/models/topic-progress';

const HISTORY_LIMIT = 30;
const TOPIC_LIMIT = 50;

// Data for the progress page (proposal 3.3, "Progress Charts"): the score of each recent session,
// the speaking pace over time, and how well each topic is known. Everything is read by owner.
export async function getProgress(userId: string) {
   await connectDb();
   const [reports, topics] = await Promise.all([
      // A report from a call with no answers ("none" model) is a 0 that says nothing about progress.
      Report.find({ userId, model: { $ne: 'none' } })
         .sort({ _id: -1 })
         .limit(HISTORY_LIMIT)
         .select(
            'sessionId overallScore createdAt speakingMetrics.wordsPerMinute',
         )
         .lean(),
      TopicProgress.find({ userId })
         .sort({ rollingScore: 1, lastPracticedAt: 1 })
         .limit(TOPIC_LIMIT)
         .select('materialId topic rollingScore lastPracticedAt')
         .lean(),
   ]);

   const materials = await Material.find({
      _id: { $in: [...new Set(topics.map((t) => t.materialId.toString()))] },
      userId,
   })
      .select('title')
      .lean();
   const titleById = new Map(materials.map((m) => [m._id.toString(), m.title]));

   return {
      // Oldest first, so charts read left to right.
      scoreHistory: reports.reverse().map((r) => ({
         sessionId: r.sessionId.toString(),
         date: r.createdAt,
         overallScore: r.overallScore,
         wordsPerMinute: r.speakingMetrics?.wordsPerMinute ?? null,
      })),
      topics: topics.map((t) => ({
         topic: t.topic,
         materialTitle: titleById.get(t.materialId.toString()) ?? null,
         rollingScore: Math.round(t.rollingScore * 10) / 10,
         lastPracticedAt: t.lastPracticedAt,
      })),
   };
}
