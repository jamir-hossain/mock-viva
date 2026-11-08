import { redirect } from "next/navigation";
import { requireUser, type AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/errors";

// For pages (not API routes): the same checks as requireUser(), but a missing or disabled
// account sends the visitor to the login page. Call it inside a <Suspense> boundary.
export async function getPageUser(): Promise<AuthUser> {
  try {
    return await requireUser();
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403))
      redirect("/login");
    throw err;
  }
}

// For admin pages. The proxy already turns non-admins away (it only sees the JWT); this checks the
// database, because a role can change while a login is still valid.
export async function getPageAdmin(): Promise<AuthUser> {
  const user = await getPageUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
