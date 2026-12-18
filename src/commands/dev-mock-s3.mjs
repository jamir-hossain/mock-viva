// A tiny local stand-in for Cloudflare R2, for testing recordings without credentials.
// It keeps files in memory, answers CORS like a bucket with a CORS policy, and supports PUT, GET (with
// Range), HEAD, DELETE and the multi-delete request. It does NOT check signatures, so never use it
// for anything but local tests.
//
//   pnpm dev:mock-s3
//   R2_ENDPOINT=http://localhost:9990 R2_ACCOUNT_ID=test R2_ACCESS_KEY_ID=test \
//   R2_SECRET_ACCESS_KEY=test R2_BUCKET=mocktalk-test pnpm dev
import { createServer } from 'node:http';

const port = Number(process.env.MOCK_S3_PORT) || 9990;
const files = new Map(); // "bucket/key" -> { body: Buffer, type: string }

const cors = {
   'Access-Control-Allow-Origin': '*',
   'Access-Control-Allow-Methods': 'PUT, GET, HEAD, DELETE, POST',
   'Access-Control-Allow-Headers': 'content-type, range',
   'Access-Control-Expose-Headers':
      'ETag, Content-Length, Content-Range, Accept-Ranges',
   'Access-Control-Max-Age': '3600',
};

const readBody = (req) =>
   new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
   });

createServer(async (req, res) => {
   const url = new URL(req.url, `http://localhost:${port}`);
   const id = decodeURIComponent(url.pathname.replace(/^\//, ''));
   const send = (status, headers = {}, body) => {
      res.writeHead(status, { ...cors, ...headers });
      res.end(body);
      console.log(req.method, url.pathname, status);
   };

   if (req.method === 'OPTIONS') return send(204);

   if (req.method === 'POST' && url.searchParams.has('delete')) {
      const xml = (await readBody(req)).toString();
      const bucket = id.replace(/\/$/, '');
      for (const [, key] of xml.matchAll(/<Key>(.*?)<\/Key>/g))
         files.delete(`${bucket}/${key}`);

      return send(
         200,
         { 'Content-Type': 'application/xml' },
         '<DeleteResult/>',
      );
   }
   if (req.method === 'PUT') {
      const body = await readBody(req);
      files.set(id, {
         body,
         type: req.headers['content-type'] ?? 'application/octet-stream',
      });

      return send(200, { ETag: `"${body.length}"` });
   }
   const file = files.get(id);

   if (req.method === 'DELETE') {
      files.delete(id);

      return send(204);
   }
   if (!file)
      return send(
         404,
         { 'Content-Type': 'application/xml' },
         '<Error><Code>NoSuchKey</Code></Error>',
      );

   const base = { 'Content-Type': file.type, 'Accept-Ranges': 'bytes' };

   if (req.method === 'HEAD')
      return send(200, { ...base, 'Content-Length': file.body.length });

   const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');

   if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2]
         ? Math.min(Number(range[2]), file.body.length - 1)
         : file.body.length - 1;
      const part = file.body.subarray(start, end + 1);

      return send(
         206,
         {
            ...base,
            'Content-Range': `bytes ${start}-${end}/${file.body.length}`,
            'Content-Length': part.length,
         },
         part,
      );
   }

   return send(200, { ...base, 'Content-Length': file.body.length }, file.body);
}).listen(port, () =>
   console.log(`mock S3 listening on http://localhost:${port}`),
);
