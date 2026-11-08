import { describe, expect, it } from "vitest";
import { pickRecordingType } from "@/lib/voice/recorder";

describe("pickRecordingType", () => {
  it("prefers webm/opus (Chrome, Firefox) and uploads it as plain audio/webm", () => {
    expect(pickRecordingType(() => true)).toEqual({
      recorderType: "audio/webm;codecs=opus",
      uploadType: "audio/webm",
    });
  });

  it("falls back to mp4 (Safari)", () => {
    expect(pickRecordingType((t) => t === "audio/mp4")).toEqual({
      recorderType: "audio/mp4",
      uploadType: "audio/mp4",
    });
  });

  it("accepts plain webm when opus is not announced", () => {
    expect(pickRecordingType((t) => t === "audio/webm")).toEqual({
      recorderType: "audio/webm",
      uploadType: "audio/webm",
    });
  });

  it("returns null when the browser cannot record, so the call goes on without a recording", () => {
    expect(pickRecordingType(() => false)).toBeNull();
  });

  it("only ever produces types the server accepts", () => {
    const accepted = ["audio/webm", "audio/mp4"];
    for (const supported of [
      () => true,
      (t: string) => t === "audio/mp4",
      (t: string) => t === "audio/webm",
    ]) {
      expect(accepted).toContain(pickRecordingType(supported)!.uploadType);
    }
  });
});
