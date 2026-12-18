import { Card } from '@/components/ui/feedback';
import { getPageUser } from '@/lib/page-auth';
import { getMe } from '@/services/users/get-me';
import { DeleteAccountForm } from './delete-account-form';
import { ProfileForm } from './profile-form';

// The profile page body, shared by /account (on desktop) and /account/profile (everywhere).
// Reads the session, so render it inside <Suspense>.
export async function ProfileContent() {
   const user = await getPageUser();
   const me = await getMe(user.id);

   return (
      <div className="grid max-w-2xl gap-4">
         <Card className="space-y-4 p-5 md:p-6">
            <div>
               <h2 className="text-lg font-semibold">Your details</h2>
               <p className="mt-0.5 text-sm text-muted-foreground">
                  Signed in as{' '}
                  <span className="font-semibold text-foreground">
                     {me.email}
                  </span>
               </p>
            </div>
            <ProfileForm
               name={me.name}
               preferredLanguage={me.preferredLanguage}
            />
         </Card>

         <Card className="space-y-4 border-destructive/30 p-5 md:p-6">
            <div>
               <h2 className="text-lg font-semibold text-destructive">
                  Danger zone
               </h2>
               <p className="mt-0.5 text-sm text-muted-foreground">
                  Delete your account and everything that belongs to it.
               </p>
            </div>
            <DeleteAccountForm />
         </Card>
      </div>
   );
}
