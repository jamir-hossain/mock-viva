// The database helpers live in this folder. Import them all from "@/lib/db" (this file), so every file,
// and every test that mocks "@/lib/db", sees the same module.
//   connection.ts            connectDb() and withTransaction()
//   assert-local-database.ts assertLocalDatabase(): safety check used by the seed and fresh commands
export { assertLocalDatabase } from './assert-local-database';
export { connectDb, withTransaction } from './connection';
