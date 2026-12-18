import { toErrorResponse } from '@/lib/errors';
import { registerSchema } from '@/lib/validation/auth';
import {
   clientIp,
   consumeRateLimit,
   registerLimit,
} from '@/services/rate-limit/rate-limit';
import { registerUser } from '@/services/auth/register-user';

export async function POST(req: Request) {
   try {
      await consumeRateLimit(registerLimit(clientIp(req.headers)));
      const input = registerSchema.parse(await req.json());

      return Response.json(await registerUser(input), { status: 201 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
