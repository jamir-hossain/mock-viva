import mongoose from 'mongoose';
import { connectDb } from '@/lib/db';
import * as models from '@/models';

async function main() {
   await connectDb();
   for (const m of Object.values(models)) await m.syncIndexes();
   console.log('indexes synced');
   await mongoose.disconnect();
}

main().catch((err) => {
   console.error(err);
   process.exit(1);
});
