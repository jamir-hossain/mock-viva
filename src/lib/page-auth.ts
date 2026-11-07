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
