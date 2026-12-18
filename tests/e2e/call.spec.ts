import { expect, test } from '@playwright/test';
import { addPastedMaterial, register } from './helpers';

// Real AI: needs the app running with real LLM_* and VOICE_* keys in .env.local. It costs a few cents,
// so it only runs when asked:  E2E_REAL_AI=1 pnpm e2e e2e/call.spec.ts
test.skip(
   !process.env.E2E_REAL_AI,
   'set E2E_REAL_AI=1 to run the real-AI call test',
);

test('create a session, hold a short live call with the real examiner, and get a report', async ({
   page,
}) => {
   const problems: string[] = [];
   page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
   page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
   });
   page.on('dialog', (dialog) => dialog.accept()); // the "End the call now?" confirmation

   // With E2E_FAKE_MIC_WAV the "student" speaks; the test then checks the answer was heard and saved.
   const studentSpeaks = Boolean(process.env.E2E_FAKE_MIC_WAV);
   // With E2E_RECORDING=1 the student also agrees to recording; the app needs R2 (or `pnpm dev:mock-s3`).
   const recording = Boolean(process.env.E2E_RECORDING);
   const savedStudentTurn = studentSpeaks
      ? page.waitForRequest(
           (req) =>
              /\/turns$/.test(req.url()) &&
              (req.postData() ?? '').includes('"speaker":"student"'),
           { timeout: 100_000 },
        )
      : null;

   await register(page);
   await addPastedMaterial(page);

   // New session with a real plan from the text model.
   await page.goto('/sessions/new');
   // Nothing is chosen at first: pick the material with the searchable picker.
   await page.getByPlaceholder('Search and add a material').click();
   await page.getByRole('option', { name: 'E2E notes' }).click();
   if (recording)
      await page.getByLabel('Record and save the conversation').check();
   await page.getByRole('button', { name: 'Create session' }).click();
   await expect(page.getByRole('heading', { name: /Viva/ })).toBeVisible({
      timeout: 60_000,
   });
   await expect(page.getByText('Questions prepared:')).toBeVisible();

   // The call.
   await page.getByRole('link', { name: 'Start call' }).click();
   await expect(page).toHaveURL(/\/call$/);
   await page.getByRole('button', { name: 'Start call' }).click();

   await expect(page.getByText('Live', { exact: true })).toBeVisible({
      timeout: 30_000,
   });
   // The examiner greets first; its words appear as captions.
   if (recording) {
      // The red dot (and its screen-reader text) shows while the conversation is recorded.
      await expect(page.getByText('Recording the conversation')).toBeVisible();
   }
   const captions = page.getByLabel('Captions');
   await expect(captions).toContainText(/\w{3,}/, { timeout: 45_000 });
   await expect(captions).not.toContainText('Captions appear here');

   // The countdown runs down from 5:00.
   await expect(page.getByRole('timer')).not.toHaveText('5:00', {
      timeout: 10_000,
   });

   // Mute toggles.
   const mute = page.getByRole('button', { name: /Mute microphone/ });
   await mute.click();
   await expect(
      page.getByRole('button', { name: 'Unmute microphone' }),
   ).toHaveAttribute('aria-pressed', 'true');
   await page.getByRole('button', { name: 'Unmute microphone' }).click();

   // Let the examiner finish a sentence (or hear the spoken answer), then end the call.
   await page.waitForTimeout(studentSpeaks ? 30_000 : 8_000);
   await page.getByRole('button', { name: 'End call' }).click();
   // The report is part of the session page.
   await expect(page).toHaveURL(/\/sessions\/[a-f0-9]{24}$/, {
      timeout: 30_000,
   });

   // A report is produced (a real evaluation, or a score of 0 if the fake microphone gave no answers).
   await expect(page.getByLabel(/Overall score/)).toBeVisible({
      timeout: 90_000,
   });
   await expect(
      page.getByRole('button', { name: 'Question by question' }),
   ).toBeVisible();

   if (studentSpeaks) {
      // The spoken answer went microphone -> Gemini -> transcript -> our server, and was scored.
      const body = (await savedStudentTurn!).postData() ?? '';
      expect(body).toMatch(/redundan|normali[sz]/i);
      const label =
         (await page.getByLabel(/Overall score/).getAttribute('aria-label')) ??
         '';
      expect(Number(/(\d+) out of 100/.exec(label)?.[1])).toBeGreaterThan(0);
   }

   if (recording) {
      // The call screen waited for the upload, so the player is on the report page.
      const audio = page.locator('audio');
      await expect(audio).toBeVisible({ timeout: 30_000 });
      const src = (await audio.getAttribute('src')) ?? '';
      expect(src).toMatch(/recordings%2F|recordings\//);

      // The signed link serves a real audio file.
      const file = await page.request.get(src);
      expect(file.status()).toBe(200);
      expect(file.headers()['content-type']).toContain('audio/webm');
      expect((await file.body()).length).toBeGreaterThan(2000);

      // Deleting the session deletes the audio file from storage too.
      // The back button leads to History; the delete button is on the session page itself.
      await page.getByRole('link', { name: 'Back to history' }).click();
      await page
         .getByRole('link', { name: /Viva · English · 5 min/ })
         .first()
         .click();
      // The common delete dialog: open it, then confirm inside it.
      await page.getByRole('button', { name: 'Delete' }).click();
      await page
         .getByRole('dialog')
         .getByRole('button', { name: 'Delete' })
         .click();
      await expect(page).toHaveURL(/\/history/);
      expect((await page.request.get(src)).status()).toBe(404);
      expect(
         problems.filter((p) => !/favicon|Download the React DevTools/.test(p)),
      ).toEqual([]);

      return; // the session is gone, so the history and dashboard checks below do not apply
   }

   // The finished call shows up in history and on the dashboard, with its score.
   await page.goto('/history');
   await expect(
      page.getByRole('link', { name: /Viva · English · 5 min/ }),
   ).toContainText('Completed');
   await page.goto('/dashboard');
   await expect(
      page.getByRole('link', { name: /Viva · English · 5 min/ }),
   ).toBeVisible();

   expect(
      problems.filter((p) => !/favicon|Download the React DevTools/.test(p)),
   ).toEqual([]);
});
