import type { NextAuthConfig } from 'next-auth';
import type { Role } from '@/lib/constants';

// Edge-safe part of the config (no database imports), shared with proxy.ts.
export const authConfig = {
   session: { strategy: 'jwt' },
   pages: { signIn: '/login' },
   providers: [],
   callbacks: {
      jwt({ token, user }) {
         // `user` exists only at sign-in; copy what the app needs into the token.
         if (user) {
            token.id = user.id;
            token.role = user.role;
         }

         return token;
      },
      session({ session, token }) {
         session.user.id = token.id as string;
         session.user.role = (token.role as Role | undefined) ?? 'student';

         return session;
      },
   },
} satisfies NextAuthConfig;
