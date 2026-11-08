import { describe, expect, it } from "vitest";
import {
  buildPagination,
  escapeRegex,
  parseListParams,
  resolvePage,
} from "@/lib/pagination";
import { getQueryParams } from "@/lib/route";

describe("parseListParams", () => {
  it("reads the namespaced params", () => {
    expect(
      parseListParams(
        { users_search: " ann ", users_page: "3", users_per_page: "20" },
        "users",
      ),
    ).toEqual({ search: "ann", page: 3, perPage: 20 });
  });

  it("falls back to defaults for missing or bad values", () => {
    expect(
      parseListParams({ users_page: "abc", users_per_page: "-4" }, "users"),
    ).toEqual({ search: "", page: 1, perPage: 10 });
    expect(parseListParams({ users_per_page: "9999" }, "users").perPage).toBe(10);
  });

  it("ignores other tables' params", () => {
    expect(parseListParams({ costs_page: "5" }, "users").page).toBe(1);
  });
});

describe("resolvePage", () => {
  it("clamps a page past the end and computes skip", () => {
    expect(resolvePage(25, 9, 10)).toEqual({ currentPage: 3, lastPage: 3, skip: 20 });
    expect(resolvePage(0, 1, 10)).toEqual({ currentPage: 1, lastPage: 1, skip: 0 });
  });
});

describe("buildPagination", () => {
  const args = { path: "/admin/users", filterKey: "users", perPage: 10 };

  it("builds the Laravel-shaped object with page URLs that keep search and page size", () => {
    const p = buildPagination({
      ...args,
      data: Array(10).fill(0),
      total: 25,
      currentPage: 2,
      lastPage: 3,
      params: { search: "ann", perPage: 10 },
    });
    expect(p).toMatchObject({ current_page: 2, last_page: 3, from: 11, to: 20, total: 25 });
    expect(getQueryParams(p.next_page_url!)).toEqual({
      users_search: "ann",
      users_per_page: "10",
      users_page: "3",
    });
    expect(getQueryParams(p.prev_page_url!).users_page).toBe("1");
    expect(p.links.filter((l) => l.active).map((l) => l.label)).toEqual(["2"]);
  });

  it("has no prev/next and null from/to for an empty list", () => {
    const p = buildPagination({
      ...args,
      data: [],
      total: 0,
      currentPage: 1,
      lastPage: 1,
      params: { search: "", perPage: 10 },
    });
    expect(p).toMatchObject({ prev_page_url: null, next_page_url: null, from: null, to: null });
  });
});

describe("escapeRegex", () => {
  it("escapes regex characters", () => {
    expect(escapeRegex("a.b*(c)")).toBe("a\\.b\\*\\(c\\)");
  });
});
