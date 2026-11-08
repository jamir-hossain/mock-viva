import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/ui/feedback";
import { getPageUser } from "@/lib/page-auth";
import { getMe } from "@/services/users/get-me";
import { DeleteAccountForm } from "./delete-account-form";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Account · MockTalk" };

export default function AccountPage() {
  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold">Account</h1>
      <Suspense fallback={<PageSkeleton />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

async function AccountContent() {
  const user = await getPageUser();
  const me = await getMe(user.id);

  return (
    <>
      <section aria-labelledby="profile-heading" className="space-y-4">
        <h2 id="profile-heading" className="text-lg font-medium">
          Profile
        </h2>
        <p className="text-sm text-foreground/70">
          Signed in as <span className="font-medium">{me.email}</span>
        </p>
        <ProfileForm name={me.name} preferredLanguage={me.preferredLanguage} />
      </section>

      <section
        aria-labelledby="delete-heading"
        className="space-y-4 border-t border-foreground/10 pt-6"
      >
        <h2 id="delete-heading" className="text-lg font-medium">
          Delete account
        </h2>
        <DeleteAccountForm />
      </section>
    </>
  );
}
