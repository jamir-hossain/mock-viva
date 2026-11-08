// Creates one admin and one test student. Safe to run twice (skips existing emails).
// Usage: pnpm db:seed  (reads .env.local; passwords come from SEED_* variables)
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import type { Role } from "@/lib/constants";
import { connectDb } from "@/lib/db";
import { User } from "@/models/user";

async function seedUser(
  name: string,
  email: string,
  password: string | undefined,
  role: Role,
) {
  if (!password) throw new Error(`Password for ${email} is not set`);
  if (await User.exists({ email })) {
    console.log(`exists: ${email}`);
    return;
  }
  await User.create({
    name,
    email,
    role,
    passwordHash: await bcrypt.hash(password, 12),
  });
  console.log(`created: ${email} (${role})`);
}

async function main() {
  await connectDb();
  await seedUser(
    "Owner",
    process.env.SEED_ADMIN_EMAIL ?? "admin@mocktalk.local",
    process.env.SEED_ADMIN_PASSWORD,
    "owner",
  );
  await seedUser(
    "Test Student",
    process.env.SEED_STUDENT_EMAIL ?? "student@mocktalk.local",
    process.env.SEED_STUDENT_PASSWORD,
    "student",
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
