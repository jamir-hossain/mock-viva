import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/initials';
import { cn } from '@/lib/utils';

// A user's picture, or their initials when they have none.
export function UserAvatar({
   name,
   avatar,
   className,
}: {
   name: string;
   avatar?: string | null;
   className?: string;
}) {
   return (
      <Avatar className={cn('size-9 border', className)}>
         {avatar ? <AvatarImage src={avatar} alt={name} /> : null}
         <AvatarFallback className="bg-soft text-xs font-semibold text-soft-foreground">
            {getInitials(name)}
         </AvatarFallback>
      </Avatar>
   );
}
