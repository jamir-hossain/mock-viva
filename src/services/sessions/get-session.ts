import { Material } from '@/models/material';
import { Plan } from '@/models/plan';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { cleanupSessions } from './cleanup-sessions';
import { getOwnedSession } from './get-owned-session';
import { toSessionDto } from './session-dto';

export async function getSession(userId: string, sessionId: string) {
   // Closes expired calls first, so the status shown is current.
   scheduleEvaluation(await cleanupSessions(userId));
   const session = await getOwnedSession(userId, sessionId);

   // Only the question ids are read, so the expected points cannot leak by accident.
   const plan = await Plan.findOne({ sessionId: session._id })
      .select('questions.id')
      .lean();
   const materials = await Material.find({
      _id: { $in: session.materialIds },
      userId,
   })
      .select('title')
      .lean();
   const titleById = new Map(materials.map((m) => [m._id.toString(), m.title]));

   return toSessionDto(session, {
      questionCount: plan ? plan.questions.length : null,
      // A deleted material stays visible as "material deleted" (docs/dev-plan/02-data-model.md).
      materials: session.materialIds.map((id) => ({
         id: id.toString(),
         title: titleById.get(id.toString()) ?? null,
         deleted: !titleById.has(id.toString()),
      })),
   });
}
