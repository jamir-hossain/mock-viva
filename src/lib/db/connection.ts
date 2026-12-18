import mongoose, { type ClientSession } from 'mongoose';

type DbCache = {
   conn: typeof mongoose | null;
   promise: Promise<typeof mongoose> | null;
};

// Cached on globalThis so dev hot reloads and serverless warm starts reuse
// one connection instead of opening a new one per request.
const globalForDb = globalThis as typeof globalThis & {
   mongooseCache?: DbCache;
};
const cache: DbCache = (globalForDb.mongooseCache ??= {
   conn: null,
   promise: null,
});

export async function connectDb(): Promise<typeof mongoose> {
   if (cache.conn) return cache.conn;

   const uri = process.env.MONGODB_URI;

   if (!uri) throw new Error('MONGODB_URI is not set');

   cache.promise ??= mongoose.connect(uri, { bufferCommands: false });

   try {
      cache.conn = await cache.promise;
   } catch (err) {
      // Clear the failed promise so the next request can retry.
      cache.promise = null;

      throw err;
   }

   return cache.conn;
}

// Runs `fn` as a MongoDB transaction (CLAUDE.md rule 9). Pass `session` to every operation inside.
// The callback can run more than once if MongoDB asks for a retry, so it must have no side effects.
export async function withTransaction(
   fn: (session: ClientSession) => Promise<void>,
): Promise<void> {
   const db = await connectDb();
   await db.connection.transaction(fn);
}
