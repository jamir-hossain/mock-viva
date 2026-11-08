import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { getPageUser } from "@/lib/page-auth";
import { getMe } from "@/services/users/get-me";

// Reads the session, so it is rendered behind a Suspense boundary (see the app layout).
export async function UserMenu() {
  const user = await getPageUser();
  const me = await getMe(user.id);
  return (
    <div className="flex items-center gap-3 text-sm">
      {me.role === "admin" ? (
        <Link href="/admin" className="hover:underline">
          Admin
        </Link>
      ) : null}
      <Link href="/account" className="hover:underline" title={me.name}>
        Account
      </Link>
      <form action={logoutAction}>
        <Button type="submit" variant="secondary" className="px-3 py-1">
          Log out
        </Button>
      </form>
    </div>
  );
}
