// Global (ambient) types for paginated lists, same idea as `Pagination<T>` in the Laravel
// know-desk project: one shape, used by services, pages and table components, no imports needed.
// Field names are snake_case on purpose so the shape stays identical to the Laravel paginator.

interface Pagination<T> {
   current_page: number;
   data: T[];
   first_page_url: string;
   from: number | null;
   last_page: number;
   last_page_url: string;
   links: { url: string | null; label: string; active: boolean }[];
   next_page_url: string | null;
   path: string;
   per_page: number;
   prev_page_url: string | null;
   to: number | null;
   total: number;
}

// Fields every list row DTO has. Dates are ISO 8601 strings; format them in the UI, never in the service.
interface TableCommon {
   id: string;
   createdAt: string;
   updatedAt: string;
}
