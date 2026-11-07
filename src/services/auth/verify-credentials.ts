import { connectDb } from "@/lib/db";
import type { LoginInput } from "@/lib/validation/auth";
import { User } from "@/models/user";
import { hashPassword, verifyPassword } from "./password";

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const dummyHash = hashPassword("not-a-real-password");

// Returns the user for Auth.js, or null for any failure (same result for wrong email or password).
export async function verifyCredentials({ email, password }: LoginInput) {
  await connectDb();
  const user = await User.findOne({ email });
  const ok = await verifyPassword(
    password,
    user?.passwordHash ?? (await dummyHash),
  );
  if (!user || !ok || user.isDisabled) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}
