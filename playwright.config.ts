import { defineConfig } from '@playwright/test';

// The app and its database must already be running (`docker compose up`, or `pnpm dev`, or a
// production build with `pnpm start`). Point the tests at it with E2E_BASE_URL if it is not on :3000.
// Optional: a WAV file that Chromium plays as the microphone (looped), for a call where the "student"
// really speaks. Without it the fake microphone only beeps.
const fakeMic = process.env.E2E_FAKE_MIC_WAV;

export default defineConfig({
   testDir: 'tests/e2e',
   timeout: 120_000,
   expect: { timeout: 15_000 },
   fullyParallel: false,
   reporter: [['list']],
   use: {
      baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
      trace: 'retain-on-failure',
      screenshot: 'only-on-failure',
      permissions: ['microphone'],
      launchOptions: {
         args: [
            // A fake microphone, allowed without a prompt: nobody has to speak during the test.
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            '--autoplay-policy=no-user-gesture-required',
            ...(fakeMic
               ? [`--use-file-for-fake-audio-capture=${fakeMic}`]
               : []),
         ],
      },
   },
});
