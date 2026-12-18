import { seedUsers } from './users';

// Every seeder, in order (like Laravel's DatabaseSeeder). To add one: create src/seeders/<table>.ts
// that exports an async function, then add it here. Put seeders that depend on others after them
// (for example materials after users). Run them with `pnpm db:seed` (src/commands/db-seed.ts).
const SEEDERS: { name: string; run: () => Promise<void> }[] = [
   { name: 'users', run: seedUsers },
];

// Assumes the database is already connected.
export async function runSeeders(): Promise<void> {
   for (const seeder of SEEDERS) {
      console.log(`seeding ${seeder.name}…`);
      await seeder.run();
   }
}
