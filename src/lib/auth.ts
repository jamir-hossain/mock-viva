import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import type { Role } from '@/lib/constants';
import { ApiError } from '@/lib/errors';
import { connectDb } from '@/lib/db';
import { loginSchema } from '@/lib/validation/auth';
import { User } from '@/models/user';
import { verifyCredentials } from '@/services/auth/verify-credentials';
import { authConfig } from './auth.config';

export const { handlers, auth, signIn, signOut } = NextAuth({
   ...authConfig,
   providers: [
      Credentials({
         credentials: { email: {}, password: {} },
         authorize: async (raw) => {
            const parsed = loginSchema.safeParse(raw);

            if (!parsed.success) return null;

            // null for every kind of failure, so the answer never says whether the email exists.
            return verifyCredentials(parsed.data);
         },
      }),
   ],
});

export type AuthUser = { id: string; role: Role };

// The JWT can outlive a disabled account or a role change, so the database is the source of truth.
export async function requireUser(): Promise<AuthUser> {
   const session = await auth();

   if (!session?.user?.id)
      throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');

   await connectDb();
   const user = await User.findById(session.user.id).select('role isDisabled');

   if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');
   if (user.isDisabled)
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled');

   return { id: user._id.toString(), role: user.role };
}

export async function requireAdmin(): Promise<AuthUser> {
   const user = await requireUser();

   // The admin dashboard belongs to the owner role.
   if (user.role !== 'owner')
      throw new ApiError(403, 'FORBIDDEN', 'Admins only');

   return user;
}
