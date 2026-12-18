import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CallController,
  type CallApi,
  type StartResult,
} from "@/lib/call/call-controller";
import { ONE_MINUTE_MESSAGE } from "@/lib/voice/messages";
import type {
  RecordingResult,
  TranscriptTurn,
  VoiceProviderClient,
  VoiceStatus,
} from "@/lib/voice/types";

type Turn = TranscriptTurn & { seq: number };

class FakeVoice implements VoiceProviderClient {
  turnHandler: (t: Turn) => void = () => {};
  captionHandler: (s: TranscriptTurn["speaker"], t: string) => void = () => {};
  statusHandler: (s: VoiceStatus) => void = () => {};
  pendingOnDisconnect: Turn[] = [];
  recordingResult: RecordingResult | null = {
    blob: new Blob(["audio"]),
    mimeType: "audio/webm",
    durationSec: 12,
  };
  order: string[] = [];
  startRecording = vi.fn();
  stopRecording = vi.fn(async () => {
    this.order.push("stopRecording");

    return this.recordingResult;
  });
  prepare = vi.fn(async () => {});
  connect = vi.fn(async () => {});
  sendText = vi.fn();
  setMuted = vi.fn();
  disconnect = vi.fn(async () => {
    this.order.push("disconnect");
    // A real client closes the turn being spoken when it disconnects.
    this.pendingOnDisconnect.forEach((t) => this.turnHandler(t));
  });
  onTurn = (h: (t: Turn) => void) => (this.turnHandler = h);
  onPartialCaption = (h: (s: TranscriptTurn["speaker"], t: string) => void) =>
    (this.captionHandler = h);
  onStatus = (h: (s: VoiceStatus) => void) => (this.statusHandler = h);
  say = (seq: number, speaker: TranscriptTurn["speaker"] = "student"): Turn => {
    const turn = {
      seq,
      speaker,
      text: `t${seq}`,
      startedAtMs: seq * 10,
      endedAtMs: seq * 10 + 5,
    };
    this.turnHandler(turn);

    return turn;
  };
}

const T0 = new Date("2026-11-10T10:00:00Z").getTime();
const started = (over: Partial<StartResult> = {}): StartResult => ({
  provider: "gemini",
  token: "tok",
  connectOptions: { model: "m" },
  startedAt: new Date(T0).toISOString(),
  expiresAt: new Date(T0 + 300_000).toISOString(),
  ...over,
});

function setup(
  opts: {
    start?: StartResult | Error;
    micError?: boolean;
    recordingConsent?: boolean;
  } = {},
) {
  const voice = new FakeVoice();
  const calls: string[] = [];
  const api = {
    start: vi.fn(async () => {
      calls.push("start");
      if (opts.start instanceof Error) throw opts.start;

      return opts.start ?? started();
    }),
    saveTurns: vi.fn(async (): Promise<"ok" | "rejected"> => {
      calls.push("saveTurns");

      return "ok";
    }),
    end: vi.fn(async () => {
      calls.push("end");
      voice.order.push("end");
    }),
    uploadRecording: vi.fn<CallApi["uploadRecording"]>(async () => {
      calls.push("upload");
      voice.order.push("upload");
    }),
  } satisfies CallApi;
  const createVoice = vi.fn(async () => voice);
  const requestMic = vi.fn(async () => {
    if (opts.micError) throw new Error("denied");
  });
  const controller = new CallController({
    sessionId: "s1",
    api,
    createVoice,
    requestMic,
    recordingConsent: opts.recordingConsent,
  });

  return { controller, voice, api, createVoice, requestMic, calls };
}

const live = async (s: ReturnType<typeof setup>) => {
  await s.controller.start();
  s.voice.statusHandler("live");
};

beforeEach(() => vi.useFakeTimers({ now: T0 }));
afterEach(() => vi.useRealTimers());

describe("starting", () => {
  it("asks for the microphone before starting the session, and stays idle if it is blocked", async () => {
    const s = setup({ micError: true });
    await s.controller.start();
    expect(s.api.start).not.toHaveBeenCalled();
    expect(s.controller.getState()).toMatchObject({
      phase: "idle",
      message: expect.stringMatching(/microphone/i),
    });
  });

  it("stays idle with the server's message when the start request fails", async () => {
    const s = setup({ start: new Error("Not enough minutes left") });
    await s.controller.start();
    expect(s.createVoice).not.toHaveBeenCalled();
    expect(s.controller.getState()).toMatchObject({
      phase: "idle",
      message: "Not enough minutes left",
    });
  });

  it("connects with the token and becomes live when the voice connection opens", async () => {
    const s = setup();
    await s.controller.start();
    expect(s.voice.connect).toHaveBeenCalledWith("tok", { model: "m" });
    expect(s.controller.getState().phase).toBe("starting");
    s.voice.statusHandler("live");
    expect(s.controller.getState()).toMatchObject({
      phase: "live",
      connection: "live",
    });
  });

  it("ignores a second start", async () => {
    const s = setup();
    await live(s);
    await s.controller.start();
    expect(s.api.start).toHaveBeenCalledTimes(1);
  });

  it("closes the session if the voice connection fails after the server started it", async () => {
    const s = setup();
    s.voice.connect.mockRejectedValue(new Error("ws failed"));
    await s.controller.start();
    expect(s.api.end).toHaveBeenCalledWith("s1", "disconnected");
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      message: expect.stringMatching(/Could not connect/),
    });
  });
});

describe("countdown", () => {
  it("counts down from the server's end time", async () => {
    const s = setup();
    await live(s);
    expect(s.controller.getState().remainingSec).toBe(300);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.controller.getState().remainingSec).toBe(290);
  });

  it("follows the server clock even when the browser clock is wrong", async () => {
    // The server says the call started at T0, but this browser's clock reads 40 s ahead.
    const s = setup();
    vi.setSystemTime(T0 + 40_000);
    await live(s);
    expect(s.controller.getState().remainingSec).toBe(300);
  });

  it("sends ONE_MINUTE_LEFT once, when 60 seconds remain", async () => {
    const s = setup();
    await live(s);
    await vi.advanceTimersByTimeAsync(239_000);
    expect(s.voice.sendText).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(s.voice.sendText).toHaveBeenCalledTimes(1);
    expect(s.voice.sendText).toHaveBeenCalledWith(ONE_MINUTE_MESSAGE);
    expect(ONE_MINUTE_MESSAGE).toMatch(/^ONE_MINUTE_LEFT/);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(s.voice.sendText).toHaveBeenCalledTimes(1);
  });

  it("ends the call at zero with time_up, after saving the turns", async () => {
    const s = setup();
    await live(s);
    s.voice.pendingOnDisconnect = [
      {
        seq: 0,
        speaker: "student",
        text: "last",
        startedAtMs: 1,
        endedAtMs: 2,
      },
    ];
    await vi.advanceTimersByTimeAsync(300_500);
    expect(s.calls.slice(-2)).toEqual(["saveTurns", "end"]);
    expect(s.api.end).toHaveBeenCalledWith("s1", "time_up");
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      endReason: "time_up",
      remainingSec: 0,
    });
    expect(s.voice.disconnect).toHaveBeenCalled();
  });
});

describe("saving turns", () => {
  it("sends finished turns every 10 seconds, not before", async () => {
    const s = setup();
    await live(s);
    s.voice.say(0);
    s.voice.say(1, "examiner");
    expect(s.controller.getState().unsavedTurns).toBe(2);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(s.api.saveTurns).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(s.api.saveTurns).toHaveBeenCalledTimes(1);
    expect(s.api.saveTurns.mock.calls[0]).toEqual([
      "s1",
      [
        expect.objectContaining({ seq: 0 }),
        expect.objectContaining({ seq: 1 }),
      ],
    ]);
    expect(s.controller.getState().unsavedTurns).toBe(0);
  });

  it("splits more than 50 turns into batches of 50", async () => {
    const s = setup();
    await live(s);
    for (let i = 0; i < 120; i++) s.voice.say(i);
    await vi.advanceTimersByTimeAsync(10_500);
    expect(
      s.api.saveTurns.mock.calls.map(
        (c) => (c as unknown as [string, Turn[]])[1].length,
      ),
    ).toEqual([50, 50, 20]);
  });

  it("keeps a failed batch and retries it on the next tick, without losing or duplicating turns", async () => {
    const s = setup();
    s.api.saveTurns.mockRejectedValueOnce(new Error("offline"));
    await live(s);
    s.voice.say(0);
    await vi.advanceTimersByTimeAsync(10_500);
    expect(s.controller.getState().unsavedTurns).toBe(1);
    s.voice.say(1);
    await vi.advanceTimersByTimeAsync(10_000);
    const sent = s.api.saveTurns.mock.calls.flatMap((c) =>
      (c as unknown as [string, Turn[]])[1].map((t) => t.seq),
    );
    expect(sent).toEqual([0, 0, 1]); // seq 0 retried once, seq 1 sent after it
    expect(s.controller.getState().unsavedTurns).toBe(0);
  });

  it("drops a batch the server rejects for good instead of retrying forever", async () => {
    const s = setup();
    s.api.saveTurns.mockResolvedValue("rejected");
    await live(s);
    s.voice.say(0);
    await vi.advanceTimersByTimeAsync(10_500);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.api.saveTurns).toHaveBeenCalledTimes(1);
    expect(s.controller.getState().unsavedTurns).toBe(0);
  });
});

describe("ending", () => {
  it("saves the turn closed by disconnecting before telling the server the call ended", async () => {
    const s = setup();
    await live(s);
    s.voice.say(0);
    s.voice.pendingOnDisconnect = [
      {
        seq: 1,
        speaker: "student",
        text: "unfinished",
        startedAtMs: 20,
        endedAtMs: 25,
      },
    ];
    await s.controller.end("student_ended");
    expect(s.api.saveTurns).toHaveBeenCalledTimes(1);
    expect(
      (s.api.saveTurns.mock.calls[0] as unknown as [string, Turn[]])[1].map(
        (t) => t.seq,
      ),
    ).toEqual([0, 1]);
    expect(s.calls.at(-1)).toBe("end");
    expect(s.api.end).toHaveBeenCalledWith("s1", "student_ended");
    expect(s.controller.getState().phase).toBe("ended");
  });

  it("ends only once, even if asked twice (for example time_up and the button together)", async () => {
    const s = setup();
    await live(s);
    await Promise.all([
      s.controller.end("student_ended"),
      s.controller.end("time_up"),
    ]);
    expect(s.api.end).toHaveBeenCalledTimes(1);
  });

  it("stops the timers after ending", async () => {
    const s = setup();
    await live(s);
    await s.controller.end("student_ended");
    s.api.saveTurns.mockClear();
    s.voice.say(5);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.api.saveTurns).not.toHaveBeenCalled();
    expect(s.voice.sendText).not.toHaveBeenCalled();
  });

  it("retries the end request, and reports an error if it never works", async () => {
    const s = setup();
    s.api.end.mockRejectedValue(new Error("down"));
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(5_000);
    await done;
    expect(s.api.end).toHaveBeenCalledTimes(3);
    expect(s.controller.getState()).toMatchObject({
      phase: "error",
      message: expect.stringMatching(/finish by itself/),
    });
  });

  it("succeeds if the end request works on a retry", async () => {
    const s = setup();
    s.api.end.mockRejectedValueOnce(new Error("blip"));
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(2_000);
    await done;
    expect(s.controller.getState().phase).toBe("ended");
  });

  it("ends as disconnected, with a message, when the connection is lost mid-call", async () => {
    const s = setup();
    await live(s);
    s.voice.say(0);
    s.voice.statusHandler("closed");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(s.api.end).toHaveBeenCalledWith("s1", "disconnected");
    expect(s.api.saveTurns).toHaveBeenCalled(); // what was said is saved first
    expect(s.controller.getState().message).toMatch(/connection/i);
  });

  it("does not treat the close that follows our own disconnect as a lost connection", async () => {
    const s = setup();
    await live(s);
    await s.controller.end("student_ended");
    s.voice.statusHandler("closed");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(s.api.end).toHaveBeenCalledTimes(1);
    expect(s.controller.getState().endReason).toBe("student_ended");
  });
});

describe("other controls", () => {
  it("passes mute to the voice client and the state", async () => {
    const s = setup();
    await live(s);
    s.controller.setMuted(true);
    expect(s.voice.setMuted).toHaveBeenCalledWith(true);
    expect(s.controller.getState().muted).toBe(true);
  });

  it("shows the latest caption", async () => {
    const s = setup();
    await live(s);
    s.voice.captionHandler("examiner", "What is a key?");
    expect(s.controller.getState().caption).toEqual({
      speaker: "examiner",
      text: "What is a key?",
    });
  });

  it("notifies subscribers of changes and lets them unsubscribe", async () => {
    const s = setup();
    const listener = vi.fn();
    const off = s.controller.subscribe(listener);
    await s.controller.start();
    expect(listener).toHaveBeenCalled();
    off();
    listener.mockClear();
    s.voice.say(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it("dispose stops timers and disconnects without calling the server", async () => {
    const s = setup();
    await live(s);
    s.controller.dispose();
    await vi.advanceTimersByTimeAsync(400_000);
    expect(s.api.end).not.toHaveBeenCalled();
    expect(s.voice.disconnect).toHaveBeenCalled();
  });
});

describe("call recording", () => {
  it("does not record without consent: nothing is started, uploaded or shown", async () => {
    const s = setup();
    await live(s);
    expect(s.voice.startRecording).not.toHaveBeenCalled();
    expect(s.controller.getState().recording).toBe("off");
    await s.controller.end("student_ended");
    expect(s.voice.stopRecording).not.toHaveBeenCalled();
    expect(s.api.uploadRecording).not.toHaveBeenCalled();
  });

  it("starts recording once connected, and shows that it is on", async () => {
    const s = setup({ recordingConsent: true });
    await live(s);
    expect(s.voice.startRecording).toHaveBeenCalledTimes(1);
    expect(s.controller.getState().recording).toBe("on");
  });

  it("stops the recorder before disconnecting, ends the call, then uploads, and only then is finished", async () => {
    const s = setup({ recordingConsent: true });
    await live(s);
    await s.controller.end("student_ended");
    expect(s.voice.order).toEqual([
      "stopRecording",
      "disconnect",
      "end",
      "upload",
    ]);
    expect(s.api.uploadRecording).toHaveBeenCalledWith(
      "s1",
      s.voice.recordingResult,
    );
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      recording: "saved",
    });
  });

  it("is not finished while the upload is still running (the screen waits for it)", async () => {
    const s = setup({ recordingConsent: true });
    let finishUpload!: () => void;
    s.api.uploadRecording.mockImplementation(
      () => new Promise<void>((resolve) => (finishUpload = resolve)),
    );
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(100);
    expect(s.controller.getState()).toMatchObject({
      phase: "ending",
      recording: "saving",
    });
    finishUpload();
    await done;
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      recording: "saved",
    });
  });

  it("retries a failed upload and succeeds on the next try", async () => {
    const s = setup({ recordingConsent: true });
    s.api.uploadRecording
      .mockRejectedValueOnce(new Error("network"))
      .mockRejectedValueOnce(new Error("network"));
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(s.api.uploadRecording).toHaveBeenCalledTimes(3);
    expect(s.controller.getState().recording).toBe("saved");
  });

  it("gives up after three tries without failing the call: the report does not need the audio", async () => {
    const s = setup({ recordingConsent: true });
    s.api.uploadRecording.mockRejectedValue(new Error("down"));
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(s.api.uploadRecording).toHaveBeenCalledTimes(3);
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      recording: "failed",
    });
    expect(s.api.end).toHaveBeenCalledTimes(1);
  });

  it("reports a failed recording when the browser could not record anything", async () => {
    const s = setup({ recordingConsent: true });
    s.voice.recordingResult = null;
    await live(s);
    await s.controller.end("student_ended");
    expect(s.api.uploadRecording).not.toHaveBeenCalled();
    expect(s.controller.getState()).toMatchObject({
      phase: "ended",
      recording: "failed",
    });
  });

  it("does not try to upload if the server never confirmed the end of the call", async () => {
    const s = setup({ recordingConsent: true });
    s.api.end.mockRejectedValue(new Error("down"));
    await live(s);
    const done = s.controller.end("student_ended");
    await vi.advanceTimersByTimeAsync(5_000);
    await done;
    expect(s.api.uploadRecording).not.toHaveBeenCalled();
    expect(s.controller.getState().phase).toBe("error");
  });

  it("still saves the recording when the connection is lost mid-call", async () => {
    const s = setup({ recordingConsent: true });
    await live(s);
    s.voice.statusHandler("closed");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(s.api.end).toHaveBeenCalledWith("s1", "disconnected");
    expect(s.api.uploadRecording).toHaveBeenCalledTimes(1);
  });
});
