import type { Role } from '@/lib/constants';

const pill =
   'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap';

const ROLE_LABEL: Record<Role, string> = {
   student: 'Student',
   examiner: 'Examiner',
   owner: 'Owner',
};
const ROLE_TONE: Record<Role, string> = {
   student: 'bg-muted text-muted-foreground',
   examiner: 'bg-soft text-soft-foreground',
   owner: 'bg-primary text-primary-foreground',
};

export function RoleBadge({ role }: { role: Role }) {
   return (
      <span className={`${pill} ${ROLE_TONE[role]}`}>{ROLE_LABEL[role]}</span>
   );
}

export function ActiveBadge({ isDisabled }: { isDisabled: boolean }) {
   return (
      <span
         className={`${pill} ${isDisabled ? 'bg-bad-bg text-destructive' : 'bg-ok-bg text-ok'}`}
      >
         {isDisabled ? 'Disabled' : 'Active'}
      </span>
   );
}

export function DisputeBadge({ status }: { status: 'open' | 'reviewed' }) {
   return (
      <span
         className={`${pill} ${status === 'open' ? 'bg-warn-bg text-warn' : 'bg-ok-bg text-ok'}`}
      >
         {status === 'open' ? 'Open' : 'Resolved'}
      </span>
   );
}
