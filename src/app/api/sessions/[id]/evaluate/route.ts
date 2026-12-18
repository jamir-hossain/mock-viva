import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { retryEvaluation } from '@/services/sessions/retry-evaluation';

// Evaluation of a 20-minute transcript can take up to about a minute (docs/dev-plan/04-voice-and-ai.md).
export const maxDuration = 120;

export async function POST(
   _req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;

      return Response.json(await retryEvaluation(user.id, id), { status: 202 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
