import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { RateLimit } from '@/models/rate-limit';

export type Limit = { key: string; max: number; windowSec: number };

function windowOf(windowSec: number, now: number) {
   const ms = windowSec * 1000;
   const start = Math.floor(now / ms) * ms;

   return { start: new Date(start), end: new Date(start + ms) };
}

// Counts one attempt and throws 429 once `max` attempts were made in the current window.
// A single upsert with $inc is atomic, so two simultaneous requests cannot both slip under the limit.
export async function consumeRateLimit(
   { key, max, windowSec }: Limit,
   now = Date.now(),
): Promise<void> {
   await connectDb();
   const { start, end } = windowOf(windowSec, now);
   const doc = await RateLimit.findOneAndUpdate(
      { key, windowStart: start },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: end } },
      { upsert: true, returnDocument: 'after' },
   );

   if (doc.count > max) throw tooMany(end, now);
}

// Reads without counting: lets a form show a clear message before the real check.
export async function isRateLimited(
   { key, max, windowSec }: Limit,
   now = Date.now(),
): Promise<boolean> {
   await connectDb();
   const { start } = windowOf(windowSec, now);
   const doc = await RateLimit.findOne({ key, windowStart: start }).lean();

   return (doc?.count ?? 0) >= max;
}

// Forgets the counts of a key, for example after a successful login.
export async function resetRateLimit(key: string): Promise<void> {
   await connectDb();
   await RateLimit.deleteMany({ key });
}

function tooMany(windowEnd: Date, now: number) {
   const minutes = Math.max(1, Math.ceil((windowEnd.getTime() - now) / 60_000));

   return new ApiError(
      429,
      'RATE_LIMITED',
      `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
   );
}

// First address of X-Forwarded-For. Only reliable behind a proxy that sets it; without one the
// header is client-controlled, so this is a brake on casual abuse, not a security boundary.
export function clientIp(headers: Headers): string {
   const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();

   return forwarded || headers.get('x-real-ip') || 'unknown';
}

// Limits can be changed in .env (see .env.example); the defaults are the safe ones. A bad or missing value
// falls back to the default instead of switching a limit off.
function fromEnv(name: string, fallback: number): number {
   const value = Number(process.env[name]);

   return Number.isInteger(value) && value > 0 ? value : fallback;
}

export const loginLimit = (email: string): Limit => ({
   key: `login:${email.toLowerCase()}`,
   max: fromEnv('LOGIN_LIMIT_PER_15_MIN', 10),
   windowSec: 15 * 60,
});

// Sign-ups are counted per address. Behind Docker or with no proxy, everyone arrives from one address
// (the Docker bridge), so a classroom demo or the browser tests can need a higher number.
export const registerLimit = (ip: string): Limit => ({
   key: `register:${ip}`,
   max: fromEnv('REGISTER_LIMIT_PER_HOUR', 20),
   windowSec: 60 * 60,
});

// Material uploads and pastes: 20 per user per hour (docs/dev-plan/04-voice-and-ai.md). Reading a PDF
// is the most expensive thing a student can ask the server to do without AI.
export const uploadLimit = (userId: string): Limit => ({
   key: `upload:${userId}`,
   max: fromEnv('UPLOAD_LIMIT_PER_HOUR', 20),
   windowSec: 60 * 60,
});
