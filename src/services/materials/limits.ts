// Vercel rejects request bodies above ~4.5 MB, hence the 4 MB default (docs/dev-plan/04-voice-and-ai.md).
export const maxUploadBytes = () =>
   (Number(process.env.MAX_UPLOAD_MB) || 4) * 1024 * 1024;

export const MAX_TEXT_CHARS = 200_000;
// A PDF with less text than this is almost certainly scanned images (no OCR in scope).
export const MIN_PDF_CHARS = 200;
export const SECTION_TARGET_CHARS = 3000;

// Decompression limits. The 4 MB upload cap is on the compressed file, and a small file can expand
// to gigabytes (a "zip bomb" for DOCX, a huge page count or content stream for PDF).
export const MAX_DOCX_ENTRIES = 2000;
export const MAX_DOCX_ENTRY_BYTES = 40 * 1024 * 1024;
export const MAX_DOCX_TOTAL_BYTES = 100 * 1024 * 1024;
export const MAX_PDF_PAGES = 300;
// PDF.js cannot be cancelled once it is running, so this only frees the request, not the CPU.
export const EXTRACT_TIMEOUT_MS = 30_000;
