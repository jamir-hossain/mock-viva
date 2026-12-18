import { connectDb } from '@/lib/db';
import { TopicProgress } from '@/models/topic-progress';
import { pickReviewTopics } from './topic-scores';

// Topics to bring back in the next plan for these materials: weak or long unpracticed ones.
export async function getReviewTopics(userId: string, materialIds: string[]) {
   await connectDb();
   const rows = await TopicProgress.find({
      userId,
      materialId: { $in: materialIds },
   })
      .select('topic rollingScore lastPracticedAt')
      .lean();

   return pickReviewTopics(rows);
}
