// Sets one user's role: how the first owner is made, and how the old "admin" role (now "owner") is carried over.
// Usage: node --env-file-if-exists=.env.local --import tsx scripts/set-role.ts <email> <student|examiner|owner>
//        node --env-file-if-exists=.env.local --import tsx scripts/set-role.ts --migrate-admins
import mongoose from "mongoose";
import { ROLES, type Role } from "@/lib/constants";
import { connectDb } from "@/lib/db";
import { User } from "@/models/user";

async function main() {
  const [first, second] = process.argv.slice(2);
  await connectDb();

  if (first === "--migrate-admins") {
    // Before the roles were student, examiner and owner, the platform's administrator had the role "admin".
    const result = await User.collection.updateMany(
      { role: "admin" },
      { $set: { role: "owner" } },
    );
    console.log(`${result.modifiedCount} admin account(s) are now owners`);
  } else {
    const role = second as Role;
    if (!first || !ROLES.includes(role)) {
      throw new Error(`Usage: set-role.ts <email> <${ROLES.join("|")}>`);
    }
    const result = await User.updateOne(
      { email: first.toLowerCase() },
      { $set: { role } },
    );
    if (result.matchedCount === 0)
      throw new Error(`No user with email ${first}`);
    console.log(`${first} is now: ${role}`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
