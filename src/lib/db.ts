import mongoose from "mongoose";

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
  if (!uri) throw new Error("MONGODB_URI is not set");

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
