import { connectDb } from '@/lib/db';
import {
   buildPagination,
   escapeRegex,
   resolvePage,
   type ListParams,
} from '@/lib/pagination';
import { User } from '@/models/user';
import { toAdminUserDto, type AdminUserDto } from './admin-user-dto';

export const USERS_FILTER_KEY = 'users';

// The owner's users table (offset pages). The cursor version in list-users.ts stays for the API.
export async function listUsersPage(
   params: ListParams,
   path: string,
): Promise<Pagination<AdminUserDto>> {
   await connectDb();
   const filter = params.search
      ? {
           $or: [
              { name: { $regex: escapeRegex(params.search), $options: 'i' } },
              { email: { $regex: escapeRegex(params.search), $options: 'i' } },
           ],
        }
      : {};

   const total = await User.countDocuments(filter);
   const { currentPage, lastPage, skip } = resolvePage(
      total,
      params.page,
      params.perPage,
   );
   const rows = await User.find(filter)
      .select('-passwordHash')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(params.perPage)
      .lean();

   return buildPagination({
      data: rows.map((u) =>
         toAdminUserDto(u as Parameters<typeof toAdminUserDto>[0]),
      ),
      total,
      perPage: params.perPage,
      path,
      filterKey: USERS_FILTER_KEY,
      currentPage,
      lastPage,
      params,
   });
}
