// Browser-side helper for our own API routes (error format: docs/dev-plan/03-api-spec.md).
export class ApiClientError extends Error {
   constructor(
      public status: number,
      public code: string,
      message: string,
      public fields: Record<string, string> = {},
   ) {
      super(message);
   }
}

export async function apiFetch<T = unknown>(
   url: string,
   init?: RequestInit,
): Promise<T> {
   let res: Response;
   try {
      res = await fetch(url, init);
   } catch {
      throw new ApiClientError(
         0,
         'NETWORK',
         'Could not reach the server. Check your connection.',
      );
   }
   if (res.status === 204) return undefined as T;

   const body = await res.json().catch(() => null);

   if (!res.ok) {
      const e = body?.error;

      throw new ApiClientError(
         res.status,
         e?.code ?? 'ERROR',
         e?.message ?? 'Something went wrong',
         e?.fields ?? {},
      );
   }

   return body as T;
}
