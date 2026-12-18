import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import {
   createExaminerSchema,
   listAdminUsersQuerySchema,
} from '@/lib/validation/admin';
import { createExaminer } from '@/services/admin/create-examiner';
import { listUsers } from '@/services/admin/list-users';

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

// Adds an examiner account (the only way one is created).
export async function POST(req: Request) {
   try {
      await requireAdmin();
      const input = createExaminerSchema.parse(await req.json());

      return Response.json(await createExaminer(input), { status: 201 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
