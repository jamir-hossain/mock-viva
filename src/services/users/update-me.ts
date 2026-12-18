import { ApiError } from '@/lib/errors';
import { connectDb } from '@/lib/db';
import type { UpdateMeInput } from '@/lib/validation/auth';
import { User } from '@/models/user';
import { toUserDto } from './user-dto';

export async function updateMe(userId: string, input: UpdateMeInput) {
   await connectDb();
   const user = await User.findById(userId);

   if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');

   if (input.name !== undefined) user.name = input.name;
   if (input.preferredLanguage !== undefined)
      user.preferredLanguage = input.preferredLanguage;

   await user.save();

   return toUserDto(user);
}
