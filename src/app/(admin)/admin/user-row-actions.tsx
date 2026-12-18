'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
   DialogTrigger,
} from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { apiFetch, ApiClientError } from '@/lib/api-client';
import { ROLES, type Role } from '@/lib/constants';

const ROLE_LABEL: Record<Role, string> = {
   student: 'Student',
   examiner: 'Examiner',
   owner: 'Owner',
};

type Props = {
   id: string;
   name: string;
   allowance: number;
   isDisabled: boolean;
   role: Role;
   // Your own row: the server refuses to disable yourself or drop your own admin role, so the
   // buttons are not offered.
   isSelf: boolean;
};

// Disable/Enable is the main action (44px tall on phones). Monthly minutes and the role sit behind "Edit".
const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }));

export function UserRowActions({
   id,
   name,
   allowance,
   isDisabled,
   role,
   isSelf,
}: Props) {
   const router = useRouter();
   const [minutes, setMinutes] = useState(String(allowance));
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();
   const [open, setOpen] = useState(false);

   async function update(body: Record<string, unknown>) {
      setPending(true);
      setError(undefined);
      try {
         await apiFetch(`/api/admin/users/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
         });
         router.refresh();

         return true;
      } catch (err) {
         setError(
            err instanceof ApiClientError
               ? err.message
               : 'Could not save the change',
         );

         return false;
      } finally {
         setPending(false);
      }
   }

   const parsed = Number(minutes);
   const valid =
      minutes.trim() !== '' && Number.isInteger(parsed) && parsed >= 0;
   const changed = valid && parsed !== allowance;

   return (
      <div className="flex flex-col items-stretch gap-2 md:items-end">
         <div className="flex items-center gap-2">
            {isSelf ? null : (
               <Button
                  variant={isDisabled ? 'secondary' : 'outline'}
                  className="h-11 flex-1 px-4 md:h-9 md:flex-none"
                  disabled={pending}
                  onClick={() => {
                     if (
                        !isDisabled &&
                        !window.confirm(
                           `Disable ${name}? They will be logged out of every new request.`,
                        )
                     )
                        return;
                     void update({ isDisabled: !isDisabled });
                  }}
               >
                  {isDisabled ? 'Enable' : 'Disable'}
               </Button>
            )}
            <Dialog
               open={open}
               onOpenChange={(next) => {
                  setOpen(next);
                  if (next) {
                     setMinutes(String(allowance));
                     setError(undefined);
                  }
               }}
            >
               <DialogTrigger
                  render={
                     <Button
                        variant="ghost"
                        className="h-11 px-4 md:h-9"
                        aria-label={`Edit ${name}`}
                     />
                  }
               >
                  Edit
               </DialogTrigger>
               <DialogContent>
                  <DialogHeader>
                     <DialogTitle>Edit {name}</DialogTitle>
                     <DialogDescription>
                        Monthly practice minutes{isSelf ? '' : ' and role'}.
                     </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                     <Field>
                        <FieldLabel htmlFor={`allowance-${id}`}>
                           Monthly minutes
                        </FieldLabel>
                        <Input
                           id={`allowance-${id}`}
                           name="allowance"
                           type="number"
                           min={0}
                           max={100000}
                           inputMode="numeric"
                           value={minutes}
                           onChange={(e) => setMinutes(e.target.value)}
                           aria-invalid={Boolean(
                              valid
                                 ? undefined
                                 : 'Enter a whole number of minutes, 0 or more.',
                           )}
                        />
                        <FieldError>
                           {valid
                              ? undefined
                              : 'Enter a whole number of minutes, 0 or more.'}
                        </FieldError>
                     </Field>
                     <Button
                        disabled={pending || !changed}
                        className="h-11 w-full md:h-9 md:w-auto"
                        onClick={async () => {
                           if (await update({ monthlyMinuteAllowance: parsed }))
                              setOpen(false);
                        }}
                     >
                        Save minutes
                     </Button>
                     {isSelf ? null : (
                        <Field>
                           <FieldLabel htmlFor={`role-${id}`}>Role</FieldLabel>
                           <Select
                              items={ROLE_OPTIONS}
                              name="role"
                              value={role}
                              onValueChange={(value) => {
                                 const next = value as Role;

                                 if (next === role) return;
                                 if (
                                    !window.confirm(
                                       `Change the role of ${name} from ${ROLE_LABEL[role]} to ${ROLE_LABEL[next]}?`,
                                    )
                                 )
                                    return;
                                 void update({ role: next }).then(
                                    (ok) => ok && setOpen(false),
                                 );
                              }}
                              disabled={pending}
                           >
                              <SelectTrigger
                                 id={`role-${id}`}
                                 className="w-full"
                              >
                                 <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                 {ROLE_OPTIONS.map((o) => (
                                    <SelectItem key={o.value} value={o.value}>
                                       {o.label}
                                    </SelectItem>
                                 ))}
                              </SelectContent>
                           </Select>
                        </Field>
                     )}
                     {error ? <Alert>{error}</Alert> : null}
                  </div>
               </DialogContent>
            </Dialog>
         </div>
         {error && !open ? <Alert>{error}</Alert> : null}
      </div>
   );
}
