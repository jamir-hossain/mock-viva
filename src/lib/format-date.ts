// Dates travel as ISO strings and are formatted here, in the UI only (same rule as the
// Laravel project, which uses date-fns; we use Intl so no new dependency is needed).
const FORMATS = {
   date: { dateStyle: 'medium' }, // Jun 17, 2026
   datetime: { dateStyle: 'medium', timeStyle: 'short' }, // Jun 17, 2026, 10:30 AM
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export function formatDate(
   value: string | Date,
   style: keyof typeof FORMATS = 'datetime',
): string {
   return new Intl.DateTimeFormat('en-US', FORMATS[style]).format(
      new Date(value),
   );
}
