// Single source of truth for enum values, shared by Mongoose models and Zod schemas.
// student: the default for everyone who registers. examiner: created only by an owner from the admin
// dashboard (examiner features and their own plan come later; for now they use the student app).
// owner: runs the platform and uses the admin dashboard.
export const ROLES = ['student', 'examiner', 'owner'] as const;
export type Role = (typeof ROLES)[number];
export const LANGUAGES = ['en', 'bn'] as const;
export const MODES = ['viva', 'interview'] as const;
export const DURATIONS_SEC = [300, 600, 1200] as const;
export const MATERIAL_KINDS = [
   'notes',
   'cv',
   'job_description',
   'other',
] as const;
export const SOURCE_TYPES = ['pdf', 'docx', 'text'] as const;
export const SESSION_STATUSES = [
   'planning',
   'ready',
   'live',
   'evaluating',
   'completed',
   'failed',
   'cancelled',
] as const;
export const END_REASONS = [
   'time_up',
   'student_ended',
   'disconnected',
   'error',
] as const;
export const SPEAKERS = ['examiner', 'student'] as const;
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export const DISPUTE_STATUSES = ['open', 'reviewed'] as const;
export const RECORDING_STATUSES = [
   'pending',
   'available',
   'missing',
   'failed',
] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type SessionStatus = (typeof SESSION_STATUSES)[number];
