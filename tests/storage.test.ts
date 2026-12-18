import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const getSignedUrl = vi.hoisted(() =>
  vi.fn(async () => "https://signed.example/file?sig=1"),
);
const s3Config = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock("@aws-sdk/client-s3", () => {
  const command = (name: string) =>
    class {
      constructor(public input: unknown) {}
      static commandName = name;
    };

  return {
    S3Client: class {
      constructor(config: unknown) {
        s3Config.value = config;
      }
      send = send;
    },
    PutObjectCommand: command("Put"),
    GetObjectCommand: command("Get"),
    HeadObjectCommand: command("Head"),
    DeleteObjectsCommand: command("Delete"),
  };
});
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl }));

import { createStorage, getStorage, resetStorageForTests } from "@/lib/storage";

const base = {
  accountId: "acc",
  accessKeyId: "id",
  secretAccessKey: "secret",
  bucket: "bkt",
};

beforeEach(() => {
  send.mockReset();
  getSignedUrl.mockClear();
  resetStorageForTests();
});

describe("createStorage", () => {
  it("talks to Cloudflare R2 with region auto and the account endpoint", () => {
    createStorage(base);
    expect(s3Config.value).toMatchObject({
      region: "auto",
      endpoint: "https://acc.r2.cloudflarestorage.com",
      forcePathStyle: false,
    });
  });

  it("does not let the SDK add an empty-body checksum to presigned links", () => {
    createStorage(base);
    expect(s3Config.value).toMatchObject({
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  });

  it("uses a custom endpoint with path-style addresses when one is given", () => {
    createStorage({ ...base, endpoint: "http://localhost:9990" });
    expect(s3Config.value).toMatchObject({
      endpoint: "http://localhost:9990",
      forcePathStyle: true,
    });
  });

  it("signs an upload link for one file and one content type, valid 10 minutes", async () => {
    const out = await createStorage(base).createUploadUrl({
      key: "recordings/u/s.webm",
      contentType: "audio/webm",
    });
    const [, command, options] = getSignedUrl.mock.calls[0] as unknown as [
      unknown,
      { input: unknown },
      { expiresIn: number },
    ];
    expect(command.input).toEqual({
      Bucket: "bkt",
      Key: "recordings/u/s.webm",
      ContentType: "audio/webm",
    });
    expect(options.expiresIn).toBe(600);
    // Without this the SDK leaves Content-Type out of the signature (found against real R2).
    expect(
      (options as unknown as { signableHeaders: Set<string> }).signableHeaders,
    ).toEqual(new Set(["content-type"]));
    expect(out.url).toContain("signed.example");
    expect(out.expiresAt.getTime()).toBeGreaterThan(Date.now() + 590_000);
  });

  it("signs a playback link valid 5 minutes", async () => {
    await createStorage(base).createPlaybackUrl({
      key: "k",
      contentType: "audio/mp4",
    });
    const [, command, options] = getSignedUrl.mock.calls[0] as unknown as [
      unknown,
      { input: unknown },
      { expiresIn: number },
    ];
    expect(command.input).toEqual({
      Bucket: "bkt",
      Key: "k",
      ResponseContentType: "audio/mp4",
    });
    expect(options.expiresIn).toBe(300);
  });

  it("reports the stored size, or null when there is no such file", async () => {
    const storage = createStorage(base);
    send.mockResolvedValueOnce({ ContentLength: 1234 });
    expect(await storage.headObject("k")).toEqual({ sizeBytes: 1234 });
    send.mockRejectedValueOnce(
      Object.assign(new Error("x"), { name: "NotFound" }),
    );
    expect(await storage.headObject("k")).toBeNull();
    send.mockRejectedValueOnce(
      Object.assign(new Error("x"), { $metadata: { httpStatusCode: 404 } }),
    );
    expect(await storage.headObject("k")).toBeNull();
  });

  it("does not hide other storage errors", async () => {
    send.mockRejectedValue(
      Object.assign(new Error("denied"), { name: "AccessDenied" }),
    );
    await expect(createStorage(base).headObject("k")).rejects.toThrow("denied");
  });

  it("deletes the listed files in one request, and nothing for an empty list", async () => {
    const storage = createStorage(base);
    await storage.deleteObjects([]);
    expect(send).not.toHaveBeenCalled();
    await storage.deleteObjects(["a", "b"]);
    expect((send.mock.calls[0][0] as { input: unknown }).input).toEqual({
      Bucket: "bkt",
      Delete: { Objects: [{ Key: "a" }, { Key: "b" }] },
    });
  });
});

describe("getStorage", () => {
  const saved = { ...process.env };
  it("answers 503 STORAGE_UNAVAILABLE when R2 is not configured, without leaking the details", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const k of [
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET",
    ])
      delete process.env[k];
    expect(() => getStorage()).toThrowError(
      expect.objectContaining({ status: 503, code: "STORAGE_UNAVAILABLE" }),
    );
    process.env = { ...saved };
  });

  it("accepts R2_ENDPOINT instead of R2_ACCOUNT_ID, and ignores R2_PUBLIC_URL and R2_DEFAULT_REGION", () => {
    delete process.env.R2_ACCOUNT_ID;
    Object.assign(process.env, {
      R2_ENDPOINT: "https://abc123.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "b",
      R2_SECRET_ACCESS_KEY: "c",
      R2_BUCKET: "d",
      R2_PUBLIC_URL: "https://public.example",
      R2_DEFAULT_REGION: "weur",
    });
    getStorage();
    expect(s3Config.value).toMatchObject({
      region: "auto",
      endpoint: "https://abc123.r2.cloudflarestorage.com",
    });
    expect(JSON.stringify(s3Config.value)).not.toContain("public.example");
    process.env = { ...saved };
  });

  it("builds the storage from the environment and caches it", () => {
    Object.assign(process.env, {
      R2_ACCOUNT_ID: "a",
      R2_ACCESS_KEY_ID: "b",
      R2_SECRET_ACCESS_KEY: "c",
      R2_BUCKET: "d",
    });
    const first = getStorage();
    expect(getStorage()).toBe(first);
    process.env = { ...saved };
  });
});
