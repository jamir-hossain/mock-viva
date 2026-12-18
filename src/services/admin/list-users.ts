import { connectDb } from '@/lib/db';
import type { ListAdminUsersQuery } from '@/lib/validation/admin';
import { User } from '@/models/user';
import { toAdminUserDto } from './admin-user-dto';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers({ q, limit, cursor }: ListAdminUsersQuery) {
   await connectDb();
   // The search text is escaped so it is matched literally and cannot be a regex attack.
   const search = q
      ? {
           $or: [
              { email: { $regex: escapeRegex(q), $options: 'i' } },
              { name: { $regex: escapeRegex(q), $options: 'i' } },
           ],
        }
      : {};
   const rows = await User.find({
      ...search,
      ...(cursor ? { _id: { $lt: cursor } } : {}),
   })
      .select('-passwordHash')
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();

   const page = rows.slice(0, limit);

   return {
      items: page.map((u) =>
         toAdminUserDto(u as Parameters<typeof toAdminUserDto>[0]),
      ),
      nextCursor:
         rows.length > limit ? page[page.length - 1]._id.toString() : null,
   };
}
