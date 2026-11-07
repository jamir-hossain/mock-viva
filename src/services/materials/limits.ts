// Vercel rejects request bodies above ~4.5 MB, hence the 4 MB default (docs/dev-plan/04-voice-and-ai.md).
export const maxUploadBytes = () =>
  (Number(process.env.MAX_UPLOAD_MB) || 4) * 1024 * 1024;

export const MAX_TEXT_CHARS = 200_000;
// A PDF with less text than this is almost certainly scanned images (no OCR in scope).
export const MIN_PDF_CHARS = 200;
export const SECTION_TARGET_CHARS = 3000;
