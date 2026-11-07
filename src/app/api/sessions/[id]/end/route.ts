import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { endSessionSchema } from "@/lib/validation/sessions";
import { endSession } from "@/services/sessions/end-session";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = endSessionSchema.parse(await req.json());
    return Response.json(await endSession(user.id, id, input), { status: 202 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
