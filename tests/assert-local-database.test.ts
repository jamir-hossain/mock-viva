import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertLocalDatabase } from '@/lib/db/assert-local-database';

describe('assertLocalDatabase', () => {
   afterEach(() => vi.unstubAllEnvs());

   it('allows a local database', () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('MONGODB_URI', 'mongodb://localhost:27017/x');
      expect(() => assertLocalDatabase('seed')).not.toThrow();
   });

   it('refuses a remote database', () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('MONGODB_URI', 'mongodb+srv://u:p@cluster.mongodb.net/x');
      expect(() => assertLocalDatabase('seed')).toThrow(/local database/);
   });

   it('allows a remote database only with ALLOW_REMOTE_SEED', () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('MONGODB_URI', 'mongodb://db.example.com/x');
      vi.stubEnv('ALLOW_REMOTE_SEED', '1');
      expect(() => assertLocalDatabase('seed')).not.toThrow();
   });

   it('refuses in production even for a local host and with the override', () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('MONGODB_URI', 'mongodb://mongo:27017/x');
      vi.stubEnv('ALLOW_REMOTE_SEED', '1');
      expect(() => assertLocalDatabase('seed')).toThrow(/production/);
   });
});
