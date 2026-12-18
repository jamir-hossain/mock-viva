import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
   /* config options here */
   // The production Docker image (Dockerfile) sets BUILD_STANDALONE=1 for a small self-contained server.
   // Vercel builds without it.
   output: process.env.BUILD_STANDALONE === '1' ? 'standalone' : undefined,
   cacheComponents: true,
   partialPrefetching: true,
   // Basic hardening headers. A Content-Security-Policy is not set: the call page connects to the voice
   // provider and to R2 from the browser, and a wrong policy would break the call; see the known issues.
   async headers() {
      return [
         {
            source: '/:path*',
            headers: [
               { key: 'X-Content-Type-Options', value: 'nosniff' },
               { key: 'X-Frame-Options', value: 'DENY' },
               {
                  key: 'Referrer-Policy',
                  value: 'strict-origin-when-cross-origin',
               },
               // The microphone is needed by our own pages only.
               {
                  key: 'Permissions-Policy',
                  value: 'microphone=(self), camera=(), geolocation=()',
               },
            ],
         },
      ];
   },
   turbopack: {
      rules: {
         '*.css': {
            loaders: ['@tailwindcss/turbopack'],
            as: '*.css',
         },
      },
   },
};

export default nextConfig;
