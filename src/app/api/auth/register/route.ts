import { toErrorResponse } from "@/lib/errors";
import { registerSchema } from "@/lib/validation/auth";
import { registerUser } from "@/services/auth/register-user";

export async function POST(req: Request) {
  try {
    const input = registerSchema.parse(await req.json());
    return Response.json(await registerUser(input), { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
