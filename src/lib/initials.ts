// "Jamir Hossain" -> "JH", "Jamir" -> "J". The text of an avatar that has no picture.
export function getInitials(fullName: string): string {
   const names = fullName.trim().split(/\s+/u).filter(Boolean);

   if (names.length === 0) return '?';
   const first = Array.from(names[0])[0] ?? '';

   if (names.length === 1) return first.toUpperCase();
   const last = Array.from(names[names.length - 1])[0] ?? '';

   return `${first}${last}`.toUpperCase();
}
