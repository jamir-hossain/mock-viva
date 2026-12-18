import {
   DeleteObjectsCommand,
   GetObjectCommand,
   HeadObjectCommand,
   PutObjectCommand,
   S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { parseStorageEnv } from '@/lib/env';
import { ApiError } from '@/lib/errors';

// Cloudflare R2 through its S3-compatible API. The only file that imports the AWS SDK.
// Recordings are private: the bucket is never public, and the browser only gets short-lived signed
// links that the server issues after an ownership check (CLAUDE.md rule 5).

export const UPLOAD_URL_SECONDS = 10 * 60;
export const PLAYBACK_URL_SECONDS = 5 * 60;

export interface Storage {
   createUploadUrl(args: {
      key: string;
      contentType: string;
   }): Promise<{ url: string; expiresAt: Date }>;
   createPlaybackUrl(args: {
      key: string;
      contentType: string;
   }): Promise<{ url: string; expiresAt: Date }>;
   // The size of the stored object, or null if there is none.
   headObject(key: string): Promise<{ sizeBytes: number } | null>;
   deleteObjects(keys: string[]): Promise<void>;
}

export function createStorage(config: {
   accountId?: string;
   accessKeyId: string;
   secretAccessKey: string;
   bucket: string;
   endpoint?: string;
}): Storage {
   // A full endpoint is used as given. Cloudflare's own address works with bucket sub-domains; any other
   // address (a local test server) needs path-style addresses.
   const isCloudflare = /\.r2\.cloudflarestorage\.com\/?$/.test(
      config.endpoint ?? '',
   );
   const custom = Boolean(config.endpoint) && !isCloudflare;
   const client = new S3Client({
      region: 'auto', // required by the SDK, not used by R2
      endpoint:
         config.endpoint ||
         `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
         accessKeyId: config.accessKeyId,
         secretAccessKey: config.secretAccessKey,
      },
      // A local server on localhost cannot use bucket-name subdomains.
      forcePathStyle: custom,
      // The SDK otherwise adds a checksum of an empty body to presigned upload links, which is wrong for a
      // file that the browser uploads later.
      requestChecksumCalculation: 'WHEN_REQUIRED',
   });
   const Bucket = config.bucket;
   const expiry = (seconds: number) => new Date(Date.now() + seconds * 1000);

   return {
      async createUploadUrl({ key, contentType }) {
         // Content-Type is NOT signed by default (the SDK leaves it out), so it is asked for explicitly:
         // an upload with another type is then refused. The size cannot be limited in the link, which is
         // why /complete checks it afterwards.
         const url = await getSignedUrl(
            client,
            new PutObjectCommand({
               Bucket,
               Key: key,
               ContentType: contentType,
            }),
            {
               expiresIn: UPLOAD_URL_SECONDS,
               signableHeaders: new Set(['content-type']),
            },
         );

         return { url, expiresAt: expiry(UPLOAD_URL_SECONDS) };
      },

      async createPlaybackUrl({ key, contentType }) {
         const url = await getSignedUrl(
            client,
            new GetObjectCommand({
               Bucket,
               Key: key,
               ResponseContentType: contentType,
            }),
            { expiresIn: PLAYBACK_URL_SECONDS },
         );

         return { url, expiresAt: expiry(PLAYBACK_URL_SECONDS) };
      },

      async headObject(key) {
         try {
            const head = await client.send(
               new HeadObjectCommand({ Bucket, Key: key }),
            );

            return { sizeBytes: head.ContentLength ?? 0 };
         } catch (err) {
            const e = err as {
               name?: string;
               $metadata?: { httpStatusCode?: number };
            };

            if (e.name === 'NotFound' || e.$metadata?.httpStatusCode === 404)
               return null;

            throw err;
         }
      },

      async deleteObjects(keys) {
         if (keys.length === 0) return;
         await client.send(
            new DeleteObjectsCommand({
               Bucket,
               Delete: { Objects: keys.map((Key) => ({ Key })) },
            }),
         );
      },
   };
}

let cached: Storage | undefined;

// The only way services reach file storage. Throws a 503 if R2 is not set up, so a missing
// configuration shows up as "recording is unavailable" and never breaks the rest of the app.
export function getStorage(): Storage {
   if (cached) return cached;
   let env;
   try {
      env = parseStorageEnv(process.env);
   } catch (err) {
      console.error('[storage]', (err as Error).message);

      throw new ApiError(
         503,
         'STORAGE_UNAVAILABLE',
         'Recording storage is not available',
      );
   }

   return (cached = createStorage({
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucket: env.R2_BUCKET,
      endpoint: env.R2_ENDPOINT || undefined,
   }));
}

export function resetStorageForTests() {
   cached = undefined;
}
