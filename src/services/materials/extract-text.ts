import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { ApiError } from '@/lib/errors';
import { cleanText, removeRepeatedEdgeLines } from './clean-text';
import {
   EXTRACT_TIMEOUT_MS,
   MAX_PDF_PAGES,
   MIN_PDF_CHARS,
   maxUploadBytes,
} from './limits';
import { assertSafeZip } from './zip-limits';

export type ExtractedText = { text: string; sourceType: 'pdf' | 'docx' };

const unsupported = (message = 'Only PDF and DOCX files are supported') =>
   new ApiError(400, 'UNSUPPORTED_FILE', message);

const startsWith = (bytes: Uint8Array, signature: number[]) =>
   signature.every((b, i) => bytes[i] === b);

// File type comes from the content, not only the name or the browser-sent MIME type.
function detectType(name: string, bytes: Uint8Array): 'pdf' | 'docx' {
   const ext = name.toLowerCase().split('.').pop();
   const isPdf = startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
   const isZip = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]); // PK.. (DOCX is a zip)

   if (isPdf && ext === 'pdf') return 'pdf';
   if (isZip && ext === 'docx') return 'docx';

   throw unsupported();
}

export async function extractTextFromFile(file: File): Promise<ExtractedText> {
   if (file.size > maxUploadBytes()) {
      throw new ApiError(
         400,
         'FILE_TOO_LARGE',
         `File is larger than ${maxUploadBytes() / 1024 / 1024} MB`,
      );
   }
   const bytes = new Uint8Array(await file.arrayBuffer());
   const sourceType = detectType(file.name, bytes);

   const read = sourceType === 'pdf' ? readPdf(bytes) : readDocx(bytes);
   const text = await withTimeout(read);
   const minChars = sourceType === 'pdf' ? MIN_PDF_CHARS : 1;

   if (text.length < minChars) {
      throw new ApiError(
         400,
         'EMPTY_TEXT',
         'No readable text found. If this is a scanned file, paste the text instead.',
      );
   }

   return { text, sourceType };
}

// Stops waiting for a file that takes too long to read. The work itself cannot be cancelled.
function withTimeout<T>(work: Promise<T>): Promise<T> {
   let timer: ReturnType<typeof setTimeout>;
   const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
         () =>
            reject(
               new ApiError(
                  400,
                  'UNSUPPORTED_FILE',
                  'This file took too long to read. Try a smaller file or paste the text.',
               ),
            ),
         EXTRACT_TIMEOUT_MS,
      );
   });

   return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function readPdf(bytes: Uint8Array): Promise<string> {
   try {
      const pdf = await getDocumentProxy(bytes);

      if (pdf.numPages > MAX_PDF_PAGES) {
         await pdf.loadingTask.destroy();

         throw new ApiError(
            400,
            'FILE_TOO_LARGE',
            `This PDF has more than ${MAX_PDF_PAGES} pages. Upload the chapters you need instead.`,
         );
      }
      const { text: pages } = await extractText(pdf, { mergePages: false });
      await pdf.loadingTask.destroy();

      return cleanText(
         removeRepeatedEdgeLines(pages.map(cleanText)).join('\n\n'),
      );
   } catch (err) {
      if (err instanceof ApiError) throw err;

      // Corrupt, or password-protected: both are files we cannot read.
      throw unsupported(
         'This PDF could not be read. It may be damaged or password-protected.',
      );
   }
}

async function readDocx(bytes: Uint8Array): Promise<string> {
   assertSafeZip(bytes);
   try {
      const { value } = await mammoth.extractRawText({
         buffer: Buffer.from(bytes),
      });

      return cleanText(value);
   } catch {
      throw unsupported('This DOCX could not be read. It may be damaged.');
   }
}
