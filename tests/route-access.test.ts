import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROLES, type Role } from "@/lib/constants";
import {
  ADMIN_AREA,
  AUTH_PAGES,
  STUDENT_AREA,
  homeFor,
  routeAccess,
} from "@/lib/route-access";

const roles: (Role | undefined)[] = [undefined, ...ROLES];

describe("auth pages (the reported bug: logged-in users could still open them)", () => {
  it.each(AUTH_PAGES)(
    "%s is open to visitors who are not logged in",
    (page) => {
      expect(routeAccess(page, undefined)).toBeNull();
    },
  );

  it.each(AUTH_PAGES)(
    "%s sends every logged-in role to its own home",
    (page) => {
      expect(routeAccess(page, "student")).toEqual({
        redirectTo: "/dashboard",
      });
      expect(routeAccess(page, "examiner")).toEqual({
        redirectTo: "/dashboard",
      });
      expect(routeAccess(page, "owner")).toEqual({ redirectTo: "/admin" });
    },
  );

  it("also covers sub-paths and does not match look-alikes", () => {
    expect(routeAccess("/login/extra", "student")).toEqual({
      redirectTo: "/dashboard",
    });
    expect(routeAccess("/loginx", "student")).toBeNull(); // not a page of ours: no business here
  });
});

describe("visitors who are not logged in", () => {
  it.each([...STUDENT_AREA, ADMIN_AREA])(
    "are sent from %s to the login page, remembering where they were going",
    (page) => {
      expect(routeAccess(page, undefined)).toEqual({
        redirectTo: "/login",
        keepReturnPath: true,
      });
      expect(routeAccess(`${page}/deeper/path`, undefined)).toEqual({
        redirectTo: "/login",
        keepReturnPath: true,
      });
    },
  );
});

describe("students and examiners", () => {
  it.each(["student", "examiner"] as const)(
    "%s can open every student page",
    (role) => {
      for (const page of STUDENT_AREA) {
        expect(routeAccess(page, role), page).toBeNull();
        expect(routeAccess(`${page}/abc`, role), page).toBeNull();
      }
    },
  );

  it.each(["student", "examiner"] as const)(
    "%s cannot open the admin area",
    (role) => {
      expect(routeAccess("/admin", role)).toEqual({ redirectTo: "/dashboard" });
      expect(routeAccess("/admin/users", role)).toEqual({
        redirectTo: "/dashboard",
      });
    },
  );
});

describe("the owner", () => {
  it("can open the whole admin area", () => {
    for (const page of [
      "/admin",
      "/admin/users",
      "/admin/costs",
      "/admin/disputes",
    ]) {
      expect(routeAccess(page, "owner"), page).toBeNull();
    }
  });

  it("has a separate dashboard: every student page leads to /admin", () => {
    for (const page of STUDENT_AREA) {
      expect(routeAccess(page, "owner"), page).toEqual({
        redirectTo: "/admin",
      });
      expect(routeAccess(`${page}/abc`, "owner"), page).toEqual({
        redirectTo: "/admin",
      });
    }
  });

  it("does not treat a path that only starts with the same letters as the admin area", () => {
    expect(routeAccess("/administrator", "student")).toBeNull();
  });
});

describe("homeFor", () => {
  it("is /admin for the owner and /dashboard for everyone else", () => {
    expect(
      roles.filter((r): r is Role => !!r).map((r) => [r, homeFor(r)]),
    ).toEqual([
      ["student", "/dashboard"],
      ["examiner", "/dashboard"],
      ["owner", "/admin"],
    ]);
  });

  it("never sends anyone to a page that would send them straight back (no redirect loop)", () => {
    for (const role of ROLES) {
      expect(routeAccess(homeFor(role), role), role).toBeNull();
    }
  });
});

describe("proxy.ts matcher", () => {
  // Next.js needs literal strings there, so the list is written out by hand and must not fall behind.
  // Quote style does not matter (Prettier may use single or double quotes), so compare without quotes.
  const source = readFileSync("src/proxy.ts", "utf8").replaceAll("'", '"');

  it("lists every student page, the admin area and both auth pages", () => {
    for (const page of STUDENT_AREA)
      expect(source, page).toContain(`"${page}/:path*"`);
    expect(source).toContain(`"${ADMIN_AREA}/:path*"`);
    for (const page of AUTH_PAGES) expect(source, page).toContain(`"${page}"`);
  });

  it("uses only literal strings (a spread or template string breaks the build)", () => {
    const block = source.slice(
      source.indexOf("matcher: ["),
      source.indexOf("],", source.indexOf("matcher: [")),
    );
    expect(block).not.toMatch(/\.\.\.|`|\$\{/);
  });
});
