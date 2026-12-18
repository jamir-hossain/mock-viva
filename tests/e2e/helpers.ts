import { expect, type Page } from '@playwright/test';

// A new account per test run, so runs never collide.
export function newUser() {
   const id = `${Date.now()}-${Math.floor(Math.random() * 1e4)}`;

   return {
      name: 'E2E Student',
      email: `e2e-${id}@example.com`,
      password: 'password123',
   };
}

export async function register(page: Page, user = newUser()) {
   await page.goto('/register');
   await page.getByLabel('Name').fill(user.name);
   await page.getByLabel('Email').fill(user.email);
   await page.getByLabel('Password').fill(user.password);
   await page.getByRole('button', { name: 'Create account' }).click();
   await expect(page).toHaveURL(/\/dashboard/);

   return user;
}

const NOTES = `1. Database Normalization

Normalization organizes tables to reduce redundancy and avoid update, insert and delete anomalies. It is done through normal forms.

1.1 First Normal Form

A table is in 1NF when every column holds atomic values and there are no repeating groups.

2. Transactions

A transaction is a unit of work that follows the ACID properties: atomicity, consistency, isolation and durability.`;

export async function addPastedMaterial(page: Page, title = 'E2E notes') {
   await page.goto('/materials/new');
   await page.getByLabel('Title').fill(title);
   await page.getByLabel('Paste text').check();
   await page.getByLabel('Text', { exact: true }).fill(NOTES);
   await page.getByRole('button', { name: 'Add material' }).click();
   await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

// Deletes the logged-in account through the real API, so a test can leave nothing behind.
export async function deleteAccountViaApi(
   page: Page,
   user: { password: string },
) {
   const status = await page.evaluate(
      async (password) =>
         (
            await fetch('/api/me', {
               method: 'DELETE',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({ password }),
            })
         ).status,
      user.password,
   );
   expect(status).toBe(204);
}
