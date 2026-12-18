import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import {
   createSessionSchema,
   listSessionsQuerySchema,
} from '@/lib/validation/sessions';
import { createSession } from '@/services/sessions/create-session';
import { listSessions } from '@/services/sessions/list-sessions';

// This read can close an expired call and start its evaluation, which runs within this limit.
export const maxDuration = 120;

export async function POST(req: Request) {
   try {
      const user = await requireUser();
      const input = createSessionSchema.parse(await req.json());

      return Response.json(await createSession(user.id, input), {
         status: 201,
      });
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function GET(req: Request) {
   try {
      const user = await requireUser();
      const query = listSessionsQuerySchema.parse(
         Object.fromEntries(new URL(req.url).searchParams),
      );

      return Response.json(await listSessions(user.id, query));
   } catch (err) {
      return toErrorResponse(err);
   }
}
