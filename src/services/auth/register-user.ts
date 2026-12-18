import type { Role } from '@/lib/constants';
import { ApiError } from '@/lib/errors';
import { connectDb } from '@/lib/db';
import type { RegisterInput } from '@/lib/validation/auth';
import { User } from '@/models/user';
import { hashPassword } from './password';

const DUPLICATE_KEY = 11000;

// `role` is a server-side argument, never part of the input: the public sign-up always makes a student,
// and only an owner creating an examiner from the admin dashboard passes anything else.
export async function registerUser(
   input: RegisterInput,
   role: Role = 'student',
) {
   await connectDb();
   const emailTaken = new ApiError(
      409,
      'EMAIL_TAKEN',
      'An account with this email already exists',
      {
         email: 'Already registered',
      },
   );

   if (await User.exists({ email: input.email })) throw emailTaken;

   try {
      const user = await User.create({
         name: input.name,
         email: input.email,
         role,
         passwordHash: await hashPassword(input.password),
      });

      return { id: user._id.toString(), name: user.name, email: user.email };
   } catch (err) {
      // Two simultaneous sign-ups can both pass the check above; the unique index catches the loser.
      if ((err as { code?: number }).code === DUPLICATE_KEY) throw emailTaken;

      throw err;
   }
}
