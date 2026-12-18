import { expect, test } from '@playwright/test';
import {
   addPastedMaterial,
   deleteAccountViaApi,
   newUser,
   register,
} from './helpers';

// No AI keys needed: pages, forms, login and materials in a real browser.
test('visitors are sent to the login page, then can sign up and see an empty dashboard', async ({
   page,
}) => {
   await page.goto('/');
   await expect(
      page.getByRole('heading', { name: /Practice your viva/ }),
   ).toBeVisible();

   await page.goto('/dashboard');
   await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);

   await register(page);
   await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
   await expect(
      page.getByText('Practice minutes left this month'),
   ).toBeVisible();
   await expect(page.getByText('No sessions yet')).toBeVisible();
});

test('login rejects a wrong password and accepts the right one', async ({
   page,
}) => {
   const user = await register(page);
   await page.getByRole('button', { name: 'Log out' }).click();
   await expect(page).toHaveURL(/\/login/);

   await page.getByLabel('Email').fill(user.email);
   await page.getByLabel('Password').fill('not-the-password');
   await page.getByRole('button', { name: 'Log in' }).click();
   // Scoped to the form: Next.js has its own role="alert" element for route announcements.
   await expect(page.locator('form [role="alert"]')).toContainText(
      'Wrong email or password',
   );

   // The email stays after a failed attempt; only the password has to be typed again.
   await expect(page.getByLabel('Email')).toHaveValue(user.email);
   await page.getByLabel('Password').fill(user.password);
   await page.getByRole('button', { name: 'Log in' }).click();
   await expect(page).toHaveURL(/\/dashboard/);
});

test('sign up shows field errors, and a duplicate email is refused', async ({
   page,
}) => {
   await page.goto('/register');
   await page.getByLabel('Name').fill('A');
   await page.getByLabel('Email').fill('not-an-email');
   await page.getByLabel('Password').fill('short');
   await page.getByRole('button', { name: 'Create account' }).click();
   await expect(page.getByText('Enter a valid email')).toBeVisible();
   await expect(
      page.getByText('Password must be at least 8 characters'),
   ).toBeVisible();

   const user = newUser();
   await register(page, user);
   await page.getByRole('button', { name: 'Log out' }).click();
   // Wait for the logout to finish: while the login cookie still exists, /register sends you to the dashboard.
   await expect(page).toHaveURL(/\/login/);
   await page.goto('/register');
   await page.getByLabel('Name').fill(user.name);
   await page.getByLabel('Email').fill(user.email);
   await page.getByLabel('Password').fill(user.password);
   await page.getByRole('button', { name: 'Create account' }).click();
   await expect(page.getByText('Already registered')).toBeVisible();
});

test('add a material by pasting text, edit it, and delete it', async ({
   page,
}) => {
   await register(page);
   await page.goto('/materials');
   await expect(page.getByText('No materials yet')).toBeVisible();

   await addPastedMaterial(page, 'Notes for the smoke test');
   await expect(page.getByText(/section/)).toBeVisible();

   await page.getByLabel('Title').fill('Renamed notes');
   await page.getByRole('button', { name: 'Save changes' }).click();
   await expect(page.getByText('Saved.')).toBeVisible();

   // The common delete dialog: open it, then confirm inside it.
   await page.getByRole('button', { name: 'Delete' }).click();
   await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete' })
      .click();
   await expect(page).toHaveURL(/\/materials$/);
   await expect(page.getByText('No materials yet')).toBeVisible();
});

test('a session cannot be created without materials, and the new-session page says so', async ({
   page,
}) => {
   await register(page);
   await page.goto('/sessions/new');
   await expect(page.getByText('Add a study material first')).toBeVisible();
});

test('upload a PDF through the form: the text is extracted and the sections are found', async ({
   page,
}) => {
   await register(page);
   await page.goto('/materials/new');
   await page
      .getByLabel('PDF or DOCX file')
      .setInputFiles('tests/fixtures/sample-text.pdf');
   await page.getByRole('button', { name: 'Add material' }).click();

   // The title defaults to the file name; the PDF's two numbered headings become two sections.
   await expect(
      page.getByRole('heading', { name: 'sample-text' }),
   ).toBeVisible();
   await expect(page.getByText(/2 sections/)).toBeVisible();
   await expect(page.getByLabel('Extracted text')).toContainText(
      'Normalization organizes tables',
   );
});

test('a scanned PDF is refused with a clear message', async ({ page }) => {
   await register(page);
   await page.goto('/materials/new');
   await page
      .getByLabel('PDF or DOCX file')
      .setInputFiles('tests/fixtures/scanned.pdf');
   await page.getByRole('button', { name: 'Add material' }).click();
   await expect(
      page.getByRole('alert').filter({ hasText: 'No readable text found' }),
   ).toBeVisible();
});

test('account page: rename, default language, and a guarded account deletion', async ({
   page,
}) => {
   const user = await register(page);
   await addPastedMaterial(page, 'Account test notes');

   await page.goto('/account');
   await page.getByLabel('Name').fill('Renamed Tester');
   await page.getByLabel('Default call language').click();
   await page.getByRole('option', { name: 'Bangla' }).click();
   await page.getByRole('button', { name: 'Save changes' }).click();
   await expect(page.getByText('Saved.')).toBeVisible();

   // The saved language is the default of the next session.
   await page.goto('/sessions/new');
   await expect(page.getByLabel('Language')).toHaveText('Bangla');

   await page.goto('/account');
   const deleteButton = page.getByRole('button', { name: 'Delete my account' });
   await expect(deleteButton).toBeDisabled();

   // A wrong password is refused and the account stays.
   await page.getByLabel('Your password').fill('not-the-password');
   await page.getByLabel('Type DELETE to confirm').fill('DELETE');
   await deleteButton.click();
   await expect(page.getByText('Incorrect password')).toHaveCount(1);
   await expect(page).toHaveURL(/\/account/);

   // The right password deletes everything and ends the login.
   await page.getByLabel('Your password').fill(user.password);
   await deleteButton.click();
   await expect(page).toHaveURL(/\/login/);
   // The URL changes a moment before the login form replaces the account page.
   await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

   // exact: the account page we left is still in the page, hidden, with its own "Your password" field.
   await page.getByLabel('Email').fill(user.email);
   await page.getByLabel('Password', { exact: true }).fill(user.password);
   await page.getByRole('button', { name: 'Log in' }).click();
   await expect(page.locator('form [role="alert"]')).toContainText(
      'Wrong email or password',
   );
});

test('the app header fits on a phone without sideways scrolling', async ({
   page,
}) => {
   await page.setViewportSize({ width: 375, height: 800 });
   const user = await register(page);
   for (const path of [
      '/dashboard',
      '/materials',
      '/history',
      '/progress',
      '/account',
   ]) {
      await page.goto(path);
      await expect(page.getByRole('link', { name: 'History' })).toBeVisible();
      const overflow = await page.evaluate(
         () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
      );
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
   }
   await deleteAccountViaApi(page, user);
});

test('progress page: a new student sees an empty state, and the menu links to it', async ({
   page,
}) => {
   const user = await register(page);
   await page.getByRole('link', { name: 'Progress' }).click();
   await expect(page).toHaveURL(/\/progress/);
   await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible();
   await expect(page.getByText('No finished sessions yet')).toBeVisible();
   await deleteAccountViaApi(page, user);
});

test('new session form: choose an examiner style and see what it means', async ({
   page,
}) => {
   const user = await register(page);
   await addPastedMaterial(page, 'Persona test notes');
   await page.goto('/sessions/new');

   // Four cards (radio buttons); the first one is chosen at first.
   const style = page.getByRole('radiogroup', { name: 'Examiner style' });
   await expect(style.getByRole('radio')).toHaveCount(4);
   await expect(
      style.getByRole('radio', { name: 'Friendly examiner' }),
   ).toBeChecked();
   await style.getByText('Strict professor').click();
   await expect(
      style.getByRole('radio', { name: 'Strict professor' }),
   ).toBeChecked();
   await expect(page.getByText(/Formal and demanding/)).toBeVisible();
   await expect(page.getByText(/not how you are scored/)).toBeVisible();

   await deleteAccountViaApi(page, user);
});

test('admin pages are closed to a student, and the admin link is not shown', async ({
   page,
}) => {
   const user = await register(page);
   await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
   await page.goto('/admin');
   await expect(page).toHaveURL(/\/dashboard/);
   const status = await page.evaluate(
      async () => (await fetch('/api/admin/users')).status,
   );
   expect(status).toBe(403);
   await deleteAccountViaApi(page, user);
});

test('a logged-in student is sent away from the login and sign-up pages', async ({
   page,
}) => {
   const user = await register(page);
   for (const path of ['/login', '/register']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
   }
   await deleteAccountViaApi(page, user);
});

test('an account that was deleted while its login cookie lives on does not loop between pages', async ({
   browser,
   page,
}) => {
   const user = await register(page);
   // A second browser holding the same login.
   const other = await browser.newContext();
   await other.addCookies(await page.context().cookies());
   const second = await other.newPage();
   await second.goto('/dashboard');
   await expect(second).toHaveURL(/\/dashboard$/);

   await deleteAccountViaApi(page, user);

   // The second browser still has a cookie for an account that no longer exists.
   await second.goto('/login');
   await expect(second).toHaveURL(/\/login\?notice=expired/);
   await expect(second.getByText(/session ended/i)).toBeVisible();
   await second.goto('/dashboard');
   await expect(second).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);
   await other.close();
});
