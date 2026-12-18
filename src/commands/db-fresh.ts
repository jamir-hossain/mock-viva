// Like Laravel's `php artisan migrate:fresh`: DELETES the whole local database, then recreates the
// collections and indexes. Add --seed to also run the seeders (`migrate:fresh --seed`).
// Usage: pnpm db:fresh            pnpm db:fresh --seed
import { assertLocalDatabase, connectDb } from '@/lib/db';
import * as models from '@/models';
import mongoose from 'mongoose';
import { runSeeders } from '../seeders';

async function main() {
   assertLocalDatabase('wipe');
   await connectDb();
   const name = mongoose.connection.name;

   await mongoose.connection.dropDatabase();
   console.log(`dropped database "${name}"`);

   // syncIndexes also creates each (empty) collection, which MongoDB transactions need.
   for (const model of Object.values(models)) await model.syncIndexes();
   console.log('collections and indexes created');

   if (process.argv.includes('--seed')) await runSeeders();

   await mongoose.disconnect();
   console.log('done');
}

main().catch((err) => {
   console.error(err);
   process.exit(1);
});
