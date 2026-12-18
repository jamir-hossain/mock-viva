import { connectDb } from '@/lib/db';
import type { Role } from '@/lib/constants';
import { User } from '@/models/user';

// Used right after a successful login to pick the page to land on. A missing user falls back to student.
export async function getRoleByEmail(email: string): Promise<Role> {
   await connectDb();
   const user = await User.findOne({ email }).select('role').lean();

   return user?.role ?? 'student';
}
