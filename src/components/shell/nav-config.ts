import {
   ChartNoAxesColumn,
   Clock,
   Coins,
   CreditCard,
   FileText,
   Flag,
   House,
   LogOut,
   Mic,
   User,
   Users,
   type LucideIcon,
} from 'lucide-react';

// The one place that says what is in the menus. Used by the desktop sidebar, the phone bottom
// bar and the owner drawer, so the three can never disagree (design: "Navigation and app shell").
export type NavChild = {
   label: string;
   icon: LucideIcon;
   href?: string;
   /** "logout" submits the sidebar's logout form instead of navigating. */
   action?: 'logout';
   match?: (pathname: string) => boolean;
};

export type NavItem = {
   label: string;
   icon: LucideIcon;
   href: string;
   match: (pathname: string) => boolean;
   /** A parent: an accordion when the sidebar is expanded, a dropdown when it is compact. */
   children?: NavChild[];
};

const starts =
   (...bases: string[]) =>
   (p: string) =>
      bases.some((b) => p === b || p.startsWith(`${b}/`));

const STUDENT_ACCOUNT_CHILDREN: NavChild[] = [
   {
      label: 'Progress',
      icon: ChartNoAxesColumn,
      href: '/progress',
      match: starts('/progress'),
   },
   {
      label: 'Usage & plan',
      icon: CreditCard,
      href: '/account/usage',
      match: starts('/account/usage'),
   },
   {
      label: 'Profile',
      icon: User,
      href: '/account/profile',
      // On a desktop /account itself shows the profile.
      match: (p) => p === '/account' || starts('/account/profile')(p),
   },
   { label: 'Log out', icon: LogOut, action: 'logout' },
];

export const STUDENT_NAV: NavItem[] = [
   {
      label: 'Home',
      icon: House,
      href: '/dashboard',
      match: starts('/dashboard'),
   },
   {
      label: 'Practice',
      icon: Mic,
      href: '/sessions/new',
      match: starts('/sessions/new'),
   },
   {
      label: 'Materials',
      icon: FileText,
      href: '/materials',
      match: starts('/materials'),
   },
   {
      label: 'History',
      icon: Clock,
      href: '/history',
      // A session and its report belong to History; creating one belongs to Practice.
      match: (p) =>
         starts('/history')(p) ||
         (starts('/sessions')(p) && !starts('/sessions/new')(p)),
   },
   {
      label: 'Account',
      icon: User,
      href: '/account',
      match: starts('/account', '/progress'),
      children: STUDENT_ACCOUNT_CHILDREN,
   },
];

export const OWNER_NAV: NavItem[] = [
   {
      label: 'Overview',
      icon: ChartNoAxesColumn,
      href: '/admin',
      match: (p) => p === '/admin',
   },
   {
      label: 'Users',
      icon: Users,
      href: '/admin/users',
      match: starts('/admin/users'),
   },
   {
      label: 'AI costs',
      icon: Coins,
      href: '/admin/costs',
      match: starts('/admin/costs'),
   },
   {
      label: 'Disputes',
      icon: Flag,
      href: '/admin/disputes',
      match: starts('/admin/disputes'),
   },
   {
      label: 'Account',
      icon: User,
      href: '/account/profile',
      match: starts('/account'),
      children: [
         {
            label: 'Profile',
            icon: User,
            href: '/account/profile',
            match: starts('/account'),
         },
         { label: 'Log out', icon: LogOut, action: 'logout' },
      ],
   },
];

export type ShellRole = 'student' | 'owner';

export function navFor(role: ShellRole): NavItem[] {
   return role === 'owner' ? OWNER_NAV : STUDENT_NAV;
}
