import { requireAdmin } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { listAdminUsersQuerySchema } from "@/lib/validation/admin";
import { listUsers } from "@/services/admin/list-users";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const query = listAdminUsersQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    return Response.json(await listUsers(query));
  } catch (err) {
    return toErrorResponse(err);
  }
}
