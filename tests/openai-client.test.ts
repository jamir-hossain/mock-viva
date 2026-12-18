import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const audio = vi.hoisted(() => ({
  rate: 0,
  prepare: vi.fn(async () => {}),
  startMicrophone: vi.fn<(cb: (b64: string) => void) => Promise<void>>(
    async () => {},
  ),
  playChunk: vi.fn(),
  playedMs: vi.fn(() => 0),
  stopPlayback: vi.fn(),
  setMuted: vi.fn(),
  startRecording: vi.fn(),
  stopRecording: vi.fn(async () => null),
  close: vi.fn(async () => {}),
}));
vi.mock("@/lib/voice/audio-io", () => ({
  CallAudio: class {
    constructor(public rate: number) {
      audio.rate = rate;
    }
    prepare = audio.prepare;
    startMicrophone = audio.startMicrophone;
    playChunk = audio.playChunk;
    playedMs = audio.playedMs;
    stopPlayback = audio.stopPlayback;
    setMuted = audio.setMuted;
    startRecording = audio.startRecording;
    stopRecording = audio.stopRecording;
    close = audio.close;
  },
}));

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  static failToOpen = false;
  readyState = 1;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close = vi.fn();
  constructor(
    public url: string,
    public protocols: string[],
  ) {
    FakeSocket.last = this;
    queueMicrotask(() =>
      FakeSocket.failToOpen ? this.onerror?.() : this.onopen?.(),
    );
  }
  send(data: string) {
    this.sent.push(data);
  }
}

import { createOpenAiClient } from "@/lib/voice/openai/client";
import { createVoiceClient } from "@/lib/voice/client";

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

const connect = async () => {
  const client = createOpenAiClient();
  const status = vi.fn();
  const turns = vi.fn();
  client.onStatus(status);
  client.onTurn(turns);
  await client.connect("ek_short", { model: "rt model" });

  return { client, status, turns, ws: FakeSocket.last };
};

describe("openai browser client", () => {
  it("connects with the short-lived key as a subprotocol, never in the URL", async () => {
    const { ws, status } = await connect();
    expect(ws.url).toBe("wss://api.openai.com/v1/realtime?model=rt%20model");
    expect(ws.protocols).toEqual([
      "realtime",
      "openai-insecure-api-key.ek_short",
    ]);
    expect(ws.url).not.toContain("ek_short");
    expect(status.mock.calls.map((c) => c[0])).toEqual(["connecting", "live"]);
    expect(audio.rate).toBe(24000);
  });

  it("starts the examiner and sends microphone audio", async () => {
    const { ws } = await connect();
    const types = ws.sent.map((s) => JSON.parse(s).type);
    expect(types).toEqual(["conversation.item.create", "response.create"]);

    const onChunk = audio.startMicrophone.mock.calls[0][0];
    onChunk("AAAA");
    expect(JSON.parse(ws.sent.at(-1)!)).toEqual({
      type: "input_audio_buffer.append",
      audio: "AAAA",
    });
  });

  it("routes server messages: audio is played, a finished turn is reported", async () => {
    const { ws, turns } = await connect();
    ws.onmessage!({
      data: JSON.stringify({
        type: "response.output_audio.delta",
        item_id: "a1",
        delta: "PCM",
      }),
    });
    expect(audio.playChunk).toHaveBeenCalledWith("a1", "PCM");

    ws.onmessage!({
      data: JSON.stringify({
        type: "response.output_audio_transcript.done",
        item_id: "a1",
        transcript: "Hello.",
      }),
    });
    expect(turns).toHaveBeenCalledWith(
      expect.objectContaining({ seq: 0, speaker: "examiner", text: "Hello." }),
    );
  });

  it("reports a lost connection, but not one the app closed itself", async () => {
    const first = await connect();
    first.ws.onclose!();
    expect(first.status).toHaveBeenLastCalledWith("closed");

    const second = await connect();
    await second.client.disconnect();
    second.status.mockClear();
    second.ws.onclose!();
    expect(second.status).not.toHaveBeenCalled();
  });

  it("disconnect keeps unfinished text, closes the socket and the audio, and is safe to repeat", async () => {
    const { client, ws, turns } = await connect();
    ws.onmessage!({
      data: JSON.stringify({
        type: "response.output_audio_transcript.delta",
        item_id: "a1",
        delta: "Cut off",
      }),
    });
    await client.disconnect();
    await client.disconnect();
    expect(turns).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Cut off" }),
    );
    expect(ws.close).toHaveBeenCalledTimes(1);
    expect(audio.close).toHaveBeenCalledTimes(1);
  });

  it("fails when the socket cannot open", async () => {
    FakeSocket.failToOpen = true;
    try {
      const client = createOpenAiClient();
      await expect(client.connect("ek", { model: "m" })).rejects.toThrow(
        /Could not connect/,
      );
    } finally {
      FakeSocket.failToOpen = false;
    }
  });
});

describe("createVoiceClient", () => {
  it("returns the OpenAI client for provider openai", async () => {
    const client = await createVoiceClient("openai");
    expect(typeof client.connect).toBe("function");
  });
  it("still rejects unknown providers", async () => {
    await expect(createVoiceClient("nope")).rejects.toThrow(/not supported/);
  });
});
