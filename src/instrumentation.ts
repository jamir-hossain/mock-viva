import { parseEnv } from '@/lib/env';

// Runs once when the server starts. Production stops on a bad configuration;
// development only warns, so the app still runs before every key exists.
export function register() {
   if (process.env.NEXT_RUNTIME !== 'nodejs') return;
   if (process.env.NEXT_PHASE === 'phase-production-build') return;

   try {
      parseEnv(process.env);
   } catch (err) {
      if (process.env.NODE_ENV === 'production') throw err;
      console.warn(`[env] ${(err as Error).message}`);
   }
}
