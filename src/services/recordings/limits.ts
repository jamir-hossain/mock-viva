export const RECORDING_MIME_TYPES = ['audio/webm', 'audio/mp4'] as const;
export type RecordingMimeType = (typeof RECORDING_MIME_TYPES)[number];

export const maxRecordingBytes = () =>
   (Number(process.env.MAX_RECORDING_MB) || 30) * 1024 * 1024;

// The server makes the storage key; nothing the browser sends ends up in it.
export const storageKeyFor = (
   userId: string,
   sessionId: string,
   mimeType: RecordingMimeType,
) =>
   `recordings/${userId}/${sessionId}.${mimeType === 'audio/webm' ? 'webm' : 'mp4'}`;
