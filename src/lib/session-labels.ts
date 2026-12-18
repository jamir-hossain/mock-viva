// Display text for session values, shared by the pages.
export const MODE_LABEL: Record<string, string> = {
   viva: 'Viva',
   interview: 'Interview',
};
export const LANGUAGE_LABEL: Record<string, string> = {
   en: 'English',
   bn: 'Bangla',
};

export const STATUS_LABEL: Record<string, string> = {
   planning: 'Preparing questions',
   ready: 'Ready to start',
   live: 'In progress',
   evaluating: 'Scoring',
   completed: 'Completed',
   failed: 'Failed',
   cancelled: 'Cancelled',
};

export const minutes = (durationSec: number) => `${durationSec / 60} min`;
