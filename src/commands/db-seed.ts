// Like Laravel's `php artisan db:seed`: runs every seeder in src/seeders/.
// Usage: pnpm db:seed   (reads MONGODB_URI from .env.local)
import { assertLocalDatabase, connectDb } from '@/lib/db';
import mongoose from 'mongoose';
import { runSeeders } from '../seeders';

async function main() {
   assertLocalDatabase('seed');
   await connectDb();
   await runSeeders();
   await mongoose.disconnect();
   console.log('done');
}

main().catch((err) => {
   console.error(err);
   process.exit(1);
});
