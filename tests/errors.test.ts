import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, toErrorResponse } from "@/lib/errors";

afterEach(() => vi.restoreAllMocks());

describe("toErrorResponse", () => {
  it("answers an ApiError with its status, code and fields", async () => {
    const res = toErrorResponse(
      new ApiError(409, "INVALID_STATUS", "No", { a: "b" }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: { code: "INVALID_STATUS", message: "No", fields: { a: "b" } },
    });
  });

  it("answers invalid input and bad JSON with 400", async () => {
    const zodError = z.object({ a: z.string() }).safeParse({}).error!;
    expect(toErrorResponse(zodError).status).toBe(400);
    expect(toErrorResponse(new SyntaxError("x")).status).toBe(400);
  });

  it("answers anything else with a plain 500 that leaks nothing, and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = toErrorResponse(new Error("password is hunter2"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("hunter2");
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("lets Next.js's own signals through (prerender stop, redirect, not found), without logging them", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const digest of [
      "HANGING_PROMISE_REJECTION",
      "DYNAMIC_SERVER_USAGE",
      "NEXT_REDIRECT;replace;/x;307;",
      "NEXT_NOT_FOUND",
    ]) {
      const signal = Object.assign(new Error("signal"), { digest });
      expect(() => toErrorResponse(signal)).toThrow(signal);
    }
    expect(log).not.toHaveBeenCalled();
  });

  it("does not mistake an ordinary error with some other digest for a signal", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = toErrorResponse(
      Object.assign(new Error("x"), { digest: "something-else" }),
    );
    expect(res.status).toBe(500);
  });
});
