import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import type { LoginInput } from '@/lib/validation/auth';
import { User } from '@/models/user';
import {
   consumeRateLimit,
   loginLimit,
   resetRateLimit,
} from '@/services/rate-limit/rate-limit';
import { hashPassword, verifyPassword } from './password';

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const dummyHash = hashPassword('not-a-real-password');

// Returns the user for Auth.js, or null for any failure (same result for wrong email or password).
export async function verifyCredentials({ email, password }: LoginInput) {
   await connectDb();
   // Counted per email, so guessing one account's password is slowed down. A limited attempt returns
   // null like any failure: Auth.js can also be called directly, not only through our form.
   const limit = loginLimit(email);
   try {
      await consumeRateLimit(limit);
   } catch (err) {
      if (err instanceof ApiError) return null;

      throw err;
   }
   const user = await User.findOne({ email });
   const ok = await verifyPassword(
      password,
      user?.passwordHash ?? (await dummyHash),
   );

   if (!user || !ok || user.isDisabled) return null;
   await resetRateLimit(limit.key);

   return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
   };
}
