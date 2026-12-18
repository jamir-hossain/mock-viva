import { ApiError } from '@/lib/errors';
import { getStorage } from '@/lib/storage';

// Removes audio files from storage. Called after the database records are gone. A failure is logged
// and not thrown: the student's deletion has already happened, and an orphaned file only costs space.
export async function deleteRecordingFiles(keys: string[]): Promise<void> {
   if (keys.length === 0) return;
   try {
      await getStorage().deleteObjects(keys);
   } catch (err) {
      if (err instanceof ApiError) return; // storage is not configured: there cannot be files to delete
      console.error(
         '[storage] could not delete recording files:',
         (err as Error).message,
      );
   }
}
