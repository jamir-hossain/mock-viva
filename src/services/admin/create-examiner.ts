import type { RegisterInput } from '@/lib/validation/auth';
import { registerUser } from '@/services/auth/register-user';

// An owner adds an examiner from the admin dashboard. The owner chooses the first password and passes
// it on; there is no self-service password change yet. Examiners are always created with the examiner role.
export async function createExaminer(input: RegisterInput) {
   const user = await registerUser(input, 'examiner');

   return { ...user, role: 'examiner' as const };
}
