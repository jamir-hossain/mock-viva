import type { UserDoc } from "@/models/user";
import { getUsageSummary } from "@/services/usage/get-usage-summary";

type UserLike = UserDoc & { _id: { toString(): string } };

// Explicit field list so passwordHash can never leak.
export function toUserDto(user: UserLike) {
  const { minutesLeft, periodEndsAt } = getUsageSummary(user);
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    minutesLeft,
    periodEndsAt,
  };
}
export type UserDto = ReturnType<typeof toUserDto>;
