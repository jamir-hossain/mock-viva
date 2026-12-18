import { ApiError } from '@/lib/errors';
import {
   MAX_DOCX_ENTRIES,
   MAX_DOCX_ENTRY_BYTES,
   MAX_DOCX_TOTAL_BYTES,
} from './limits';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN_SIZE = 22;
const CENTRAL_HEADER_SIZE = 46;
const MAX_ZIP_COMMENT = 0xffff;

const tooBig = () =>
   new ApiError(
      400,
      'FILE_TOO_LARGE',
      'This document expands to too much data to read safely',
   );
const damaged = () =>
   new ApiError(
      400,
      'UNSUPPORTED_FILE',
      'This DOCX could not be read. It may be damaged.',
   );

// Reads the sizes the ZIP file declares in its central directory, before anything is decompressed,
// and rejects archives that would expand too far. A file can lie about its sizes, but the
// decompressor (JSZip) checks the real size against the declared one, so a lie is an error, not a bomb.
export function assertSafeZip(bytes: Uint8Array): void {
   const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

   // The end-of-central-directory record sits at the end, before an optional comment.
   let eocd = -1;
   const lowest = Math.max(0, bytes.length - EOCD_MIN_SIZE - MAX_ZIP_COMMENT);
   for (let i = bytes.length - EOCD_MIN_SIZE; i >= lowest; i--) {
      if (view.getUint32(i, true) === EOCD_SIGNATURE) {
         eocd = i;
         break;
      }
   }
   if (eocd < 0) throw damaged();

   const entries = view.getUint16(eocd + 10, true);
   const directoryOffset = view.getUint32(eocd + 16, true);

   // 0xFFFF / 0xFFFFFFFF mean ZIP64, which a normal Word document never needs.
   if (entries === 0xffff || directoryOffset === 0xffffffff) throw tooBig();
   if (entries > MAX_DOCX_ENTRIES) throw tooBig();

   let total = 0;
   let pos = directoryOffset;
   for (let n = 0; n < entries; n++) {
      if (
         pos + CENTRAL_HEADER_SIZE > bytes.length ||
         view.getUint32(pos, true) !== CENTRAL_SIGNATURE
      ) {
         throw damaged();
      }
      const size = view.getUint32(pos + 24, true);

      if (size === 0xffffffff || size > MAX_DOCX_ENTRY_BYTES) throw tooBig();
      total += size;
      if (total > MAX_DOCX_TOTAL_BYTES) throw tooBig();

      const nameLength = view.getUint16(pos + 28, true);
      const extraLength = view.getUint16(pos + 30, true);
      const commentLength = view.getUint16(pos + 32, true);
      pos += CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;
   }
}
