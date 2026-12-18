import { redirect } from 'next/navigation';
import { requireUser, type AuthUser } from '@/lib/auth';
import { ApiError } from '@/lib/errors';

// For pages (not API routes): the same checks as requireUser(), but a missing or disabled
// account sends the visitor to the login page. Call it inside a <Suspense> boundary.
export async function getPageUser(): Promise<AuthUser> {
   try {
      return await requireUser();
   } catch (err) {
      // Not /login: the proxy sends anyone who still has a login cookie away from /login, so an account
      // that was deleted or disabled would bounce between the two. /logout clears the cookie first.
      if (err instanceof ApiError && err.status === 401) redirect('/logout');
      if (err instanceof ApiError && err.status === 403)
         redirect('/logout?reason=disabled');

      throw err;
   }
}

// For admin pages. The proxy already turns non-admins away (it only sees the JWT); this checks the
// database, because a role can change while a login is still valid.
export async function getPageAdmin(): Promise<AuthUser> {
   const user = await getPageUser();

   if (user.role !== 'owner') redirect('/dashboard');

   return user;
}
