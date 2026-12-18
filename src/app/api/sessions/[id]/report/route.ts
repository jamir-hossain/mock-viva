import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { getReport } from '@/services/sessions/get-report';

// Reading can close a stuck call and start its evaluation (see cleanup-sessions.ts).
export const maxDuration = 120;

export async function GET(
   _req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const result = await getReport(user.id, id);

      if (!result.ready)
         return Response.json({ status: result.status }, { status: 202 });

      return Response.json(result.report);
   } catch (err) {
      return toErrorResponse(err);
   }
}
