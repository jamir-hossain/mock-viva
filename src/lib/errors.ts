import { z } from "zod";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNSUPPORTED_FILE"
  | "FILE_TOO_LARGE"
  | "EMPTY_TEXT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "ACCOUNT_DISABLED"
  | "NOT_FOUND"
  | "EMAIL_TAKEN"
  | "INVALID_STATUS"
  | "NO_MINUTES_LEFT"
  | "RATE_LIMITED"
  | "AI_PROVIDER_ERROR"
  | "STORAGE_UNAVAILABLE";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export function toFieldErrors(err: z.ZodError): Record<string, string> {
  const { fieldErrors } = z.flattenError(err);
  const fields: Record<string, string> = {};
  for (const [name, messages] of Object.entries(fieldErrors)) {
    const first = (messages as string[] | undefined)?.[0];
    if (first) fields[name] = first;
  }
  return fields;
}

// Error format from docs/dev-plan/03-api-spec.md.
export function toErrorResponse(err: unknown): Response {
  if (err instanceof z.ZodError) {
    const fields = toFieldErrors(err);
    const message = Object.values(fields)[0] ?? "Invalid input";
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message, fields } },
      { status: 400 },
    );
  }
  if (err instanceof SyntaxError) {
    return Response.json(
      {
        error: { code: "VALIDATION_ERROR", message: "Body must be valid JSON" },
      },
      { status: 400 },
    );
  }
  if (err instanceof ApiError) {
    return Response.json(
      { error: { code: err.code, message: err.message, fields: err.fields } },
      { status: err.status },
    );
  }
  // Never leak internals to the client.
  console.error(err);
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } },
    { status: 500 },
  );
}
