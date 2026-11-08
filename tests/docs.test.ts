import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A scripted edit once wrote the data model text into the API specification file and nothing noticed
// (2026-11-08). Each plan document must start with its own number, and the API spec must still list the
// routes the app really has.
const DIR = "docs/dev-plan";
const files = readdirSync(DIR).filter((f) => /^\d\d-.*\.md$/.test(f));

describe("docs/dev-plan", () => {
  it("has the seven plan documents", () => {
    expect(files).toHaveLength(7);
  });

  it.each(files)("%s starts with its own number", (file) => {
    const number = file.slice(0, 2);
    const firstLine = readFileSync(`${DIR}/${file}`, "utf8").split("\n")[0];
    expect(firstLine).toMatch(new RegExp(`^# ${number}\\. `));
  });

  it("the API specification mentions the admin routes the app has", () => {
    const spec = readFileSync(`${DIR}/03-api-spec.md`, "utf8");
    for (const route of [
      "/api/admin/users",
      "/api/admin/usage",
      "/api/admin/costs",
      "/api/admin/disputes",
      "/api/progress",
      "/api/reports/{id}/disputes",
      "/api/me",
    ]) {
      expect(spec, route).toContain(route);
    }
  });
});
