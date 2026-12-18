import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import type { UpdateAdminUserInput } from '@/lib/validation/admin';
import { User } from '@/models/user';
import { toAdminUserDto } from './admin-user-dto';

export async function updateUser(
   adminId: string,
   userId: string,
   input: UpdateAdminUserInput,
) {
   // Otherwise the last admin could lock everyone out of the admin pages.
   if (
      adminId === userId &&
      (input.isDisabled === true ||
         (input.role !== undefined && input.role !== 'owner'))
   ) {
      throw new ApiError(
         400,
         'VALIDATION_ERROR',
         'You cannot disable your own account or remove your own admin role',
         {
            [input.isDisabled === true ? 'isDisabled' : 'role']:
               'Not allowed for your own account',
         },
      );
   }

   await connectDb();
   const update: Record<string, unknown> = {};

   if (input.monthlyMinuteAllowance !== undefined)
      update.monthlyMinuteAllowance = input.monthlyMinuteAllowance;
   if (input.isDisabled !== undefined) update.isDisabled = input.isDisabled;
   if (input.role !== undefined) update.role = input.role;

   const user = await User.findByIdAndUpdate(
      userId,
      { $set: update },
      { returnDocument: 'after' },
   ).select('-passwordHash');

   if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');

   return toAdminUserDto(user);
}
