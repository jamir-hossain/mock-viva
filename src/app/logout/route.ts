import { signOut } from '@/lib/auth';

// Ends the login and goes to the login page. Pages send people here when their login cookie is still
// there but the account is not (deleted or disabled): the proxy keeps logged-in people away from /login,
// so without this they would bounce between the two. Only these two reasons are shown on the login page.
export async function GET(req: Request) {
   const reason = new URL(req.url).searchParams.get('reason');
   const notice = reason === 'disabled' ? 'disabled' : 'expired';
   await signOut({ redirectTo: `/login?notice=${notice}` });
}
