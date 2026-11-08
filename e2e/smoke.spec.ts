import { expect, test } from "@playwright/test";
import { addPastedMaterial, newUser, register } from "./helpers";

// No AI keys needed: pages, forms, login and materials in a real browser.
test("visitors are sent to the login page, then can sign up and see an empty dashboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Practice your viva/ }),
  ).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);

  await register(page);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(
    page.getByText("Practice minutes left this month"),
  ).toBeVisible();
  await expect(page.getByText("No sessions yet")).toBeVisible();
});

test("login rejects a wrong password and accepts the right one", async ({
  page,
}) => {
  const user = await register(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Log in" }).click();
  // Scoped to the form: Next.js has its own role="alert" element for route announcements.
  await expect(page.locator('form [role="alert"]')).toContainText(
    "Wrong email or password",
  );

  // The email stays after a failed attempt; only the password has to be typed again.
  await expect(page.getByLabel("Email")).toHaveValue(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("sign up shows field errors, and a duplicate email is refused", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("A");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(
    page.getByText("Password must be at least 8 characters"),
  ).toBeVisible();

  const user = newUser();
  await register(page, user);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.goto("/register");
  await page.getByLabel("Name").fill(user.name);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Already registered")).toBeVisible();
});

test("add a material by pasting text, edit it, and delete it", async ({
  page,
}) => {
  await register(page);
  await page.goto("/materials");
  await expect(page.getByText("No materials yet")).toBeVisible();

  await addPastedMaterial(page, "Notes for the smoke test");
  await expect(page.getByText(/section/)).toBeVisible();

  await page.getByLabel("Title").fill("Renamed notes");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expect(page.getByText("No materials yet")).toBeVisible();
});

test("a session cannot be created without materials, and the new-session page says so", async ({
  page,
}) => {
  await register(page);
  await page.goto("/sessions/new");
  await expect(page.getByText("Add a study material first")).toBeVisible();
});

test("upload a PDF through the form: the text is extracted and the sections are found", async ({
  page,
}) => {
  await register(page);
  await page.goto("/materials/new");
  await page
    .getByLabel("PDF or DOCX file")
    .setInputFiles("tests/fixtures/sample-text.pdf");
  await page.getByRole("button", { name: "Add material" }).click();

  // The title defaults to the file name; the PDF's two numbered headings become two sections.
  await expect(
    page.getByRole("heading", { name: "sample-text" }),
  ).toBeVisible();
  await expect(page.getByText(/2 sections/)).toBeVisible();
  await expect(page.getByLabel("Extracted text")).toContainText(
    "Normalization organizes tables",
  );
});

test("a scanned PDF is refused with a clear message", async ({ page }) => {
  await register(page);
  await page.goto("/materials/new");
  await page
    .getByLabel("PDF or DOCX file")
    .setInputFiles("tests/fixtures/scanned.pdf");
  await page.getByRole("button", { name: "Add material" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "No readable text found" }),
  ).toBeVisible();
});
