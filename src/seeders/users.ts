import type { Role } from '@/lib/constants';
import { User } from '@/models/user';
import bcrypt from 'bcryptjs';

// Demo accounts for the LOCAL database. The passwords are written here on purpose (they are demo
// values, like Laravel's seeders); the seeders refuse to run against a non-local database
// (see index.ts). Add a row to create another account.
const USERS: { name: string; email: string; password: string; role: Role }[] = [
   {
      name: 'Owner',
      email: 'admin@example.com',
      password: '12345678',
      role: 'owner',
   },
   {
      name: 'Test Examiner',
      email: 'examiner@example.com',
      password: '12345678',
      role: 'examiner',
   },
   {
      name: 'Test Student',
      email: 'student@example.com',
      password: '12345678',
      role: 'student',
   },
];

// Safe to run twice: an email that already exists is skipped.
export async function seedUsers(): Promise<void> {
   for (const { password, ...user } of USERS) {
      if (await User.exists({ email: user.email })) {
         console.log(`  exists: ${user.email}`);
         continue;
      }
      await User.create({
         ...user,
         passwordHash: await bcrypt.hash(password, 12),
      });
      console.log(`  created: ${user.email} (${user.role})`);
   }
}
