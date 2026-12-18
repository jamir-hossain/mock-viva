// Guard for the commands (src/commands) that hold demo passwords or wipe data: they only run against a local database.
export function assertLocalDatabase(action: string) {
   // Never in a production process, whatever the database host is (ALLOW_REMOTE_SEED does not override this).
   if (process.env.NODE_ENV === 'production') {
      throw new Error(`Refusing to ${action}: NODE_ENV is production.`);
   }

   const uri = process.env.MONGODB_URI ?? '';
   const host = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^:/?,]+)/.exec(uri)?.[1];
   const local = ['localhost', '127.0.0.1', 'mongo'];

   if (host && local.includes(host)) return;
   if (process.env.ALLOW_REMOTE_SEED === '1') return;

   throw new Error(
      `Refusing to ${action} "${host ?? 'unknown host'}": this only runs against a local database ` +
         '(set ALLOW_REMOTE_SEED=1 to override on purpose).',
   );
}
