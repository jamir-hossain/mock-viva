import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const requireUser = vi.hoisted(() => vi.fn());
const svc = vi.hoisted(() => ({
  createMaterial: vi.fn(),
  listMaterials: vi.fn(),
  getMaterial: vi.fn(),
  updateMaterial: vi.fn(),
  deleteMaterial: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/materials/create-material", () => ({
  createMaterial: svc.createMaterial,
}));
vi.mock("@/services/materials/list-materials", () => ({
  listMaterials: svc.listMaterials,
}));
vi.mock("@/services/materials/get-material", () => ({
  getMaterial: svc.getMaterial,
}));
vi.mock("@/services/materials/update-material", () => ({
  updateMaterial: svc.updateMaterial,
}));
vi.mock("@/services/materials/delete-material", () => ({
  deleteMaterial: svc.deleteMaterial,
}));

import { GET, POST } from "@/app/api/materials/route";
import { DELETE, GET as GET_ONE, PATCH } from "@/app/api/materials/[id]/route";

const unauth = () =>
  requireUser.mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Please log in"),
  );
const form = (fields: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);

  return new Request("http://localhost/api/materials", {
    method: "POST",
    body: f,
  });
};
const ctx = (id = "abc") => ({ params: Promise.resolve({ id }) });
const jsonReq = (method: string, body: unknown) =>
  new Request("http://localhost/x", { method, body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ id: "u1", role: "student" });
});

describe("POST /api/materials", () => {
  it("401 without a session, before reading the body", async () => {
    unauth();
    expect((await POST(form({ title: "T", text: "x" }))).status).toBe(401);
    expect(svc.createMaterial).not.toHaveBeenCalled();
  });

  it("201 for pasted text, passing the owner id", async () => {
    svc.createMaterial.mockResolvedValue({ id: "m1" });
    const res = await POST(
      form({ title: "T", kind: "cv", text: "hello world" }),
    );
    expect(res.status).toBe(201);
    expect(svc.createMaterial).toHaveBeenCalledWith("u1", {
      title: "T",
      kind: "cv",
      text: "hello world",
    });
  });

  it("defaults the title to the file name for uploads", async () => {
    svc.createMaterial.mockResolvedValue({ id: "m1" });
    await POST(form({ file: new File(["x"], "Lecture 1.pdf") }));
    expect(svc.createMaterial.mock.calls[0][1]).toMatchObject({
      title: "Lecture 1",
      kind: "notes",
    });
  });

  it("400 when both or neither of file and text are sent", async () => {
    expect((await POST(form({ title: "T" }))).status).toBe(400);
    expect(
      (
        await POST(
          form({ title: "T", text: "x", file: new File(["x"], "a.pdf") }),
        )
      ).status,
    ).toBe(400);
  });

  it("400 for pasted text without a title, and for an invalid kind", async () => {
    expect((await POST(form({ text: "hello" }))).status).toBe(400);
    expect(
      (await POST(form({ title: "T", text: "x", kind: "nope" }))).status,
    ).toBe(400);
    expect(svc.createMaterial).not.toHaveBeenCalled();
  });

  it("passes service errors through (EMPTY_TEXT, FILE_TOO_LARGE)", async () => {
    svc.createMaterial.mockRejectedValue(
      new ApiError(400, "EMPTY_TEXT", "no text"),
    );
    const res = await POST(form({ file: new File(["x"], "scan.pdf") }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("EMPTY_TEXT");
  });
});

describe("GET /api/materials", () => {
  it("401 without a session", async () => {
    unauth();
    expect(
      (await GET(new Request("http://localhost/api/materials"))).status,
    ).toBe(401);
  });

  it("applies pagination defaults and validates the query", async () => {
    svc.listMaterials.mockResolvedValue({ items: [], nextCursor: null });
    await GET(new Request("http://localhost/api/materials"));
    expect(svc.listMaterials).toHaveBeenCalledWith("u1", { limit: 20 });
    expect(
      (await GET(new Request("http://localhost/api/materials?limit=500")))
        .status,
    ).toBe(400);
    expect(
      (await GET(new Request("http://localhost/api/materials?cursor=bad")))
        .status,
    ).toBe(400);
  });
});

describe("/api/materials/[id]", () => {
  it("401 on every method without a session", async () => {
    unauth();
    expect((await GET_ONE(new Request("http://x"), ctx())).status).toBe(401);
    expect((await PATCH(jsonReq("PATCH", { title: "x" }), ctx())).status).toBe(
      401,
    );
    expect((await DELETE(new Request("http://x"), ctx())).status).toBe(401);
  });

  it("404 passes through for another user's material", async () => {
    svc.getMaterial.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Material not found"),
    );
    expect((await GET_ONE(new Request("http://x"), ctx())).status).toBe(404);
  });

  it("PATCH validates the body (400) and updates for the owner", async () => {
    expect((await PATCH(jsonReq("PATCH", {}), ctx())).status).toBe(400);
    expect((await PATCH(jsonReq("PATCH", { title: "" }), ctx())).status).toBe(
      400,
    );
    svc.updateMaterial.mockResolvedValue({ id: "m1" });
    expect(
      (await PATCH(jsonReq("PATCH", { title: "New" }), ctx("m1"))).status,
    ).toBe(200);
    expect(svc.updateMaterial).toHaveBeenCalledWith("u1", "m1", {
      title: "New",
    });
  });

  it("DELETE returns 204 with no body", async () => {
    svc.deleteMaterial.mockResolvedValue(undefined);
    const res = await DELETE(new Request("http://x"), ctx("m1"));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });
});
