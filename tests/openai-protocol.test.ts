import { beforeEach, describe, expect, it, vi } from "vitest";
import { START_NUDGE } from "@/lib/voice/messages";
import { OpenAiRealtimeProtocol } from "@/lib/voice/openai/protocol";

let clock = 0;
const sent: Record<string, unknown>[] = [];
const turns: unknown[] = [];
const partials: [string, string][] = [];
const played: [string, string][] = [];
const deps = {
  send: (e: Record<string, unknown>) => sent.push(e),
  playAudio: (id: string, b64: string) => played.push([id, b64]),
  stopPlayback: vi.fn(),
  playedMs: vi.fn(() => 1500.9),
  now: () => clock,
  onTurn: (t: unknown) => turns.push(t),
  onPartial: (s: string, t: string) => partials.push([s, t]),
  onProviderError: vi.fn(),
};

let p: OpenAiRealtimeProtocol;
const emit = (event: Record<string, unknown>, at?: number) => {
  if (at !== undefined) clock = at;
  p.handle(JSON.stringify(event));
};

beforeEach(() => {
  clock = 0;
  sent.length = turns.length = partials.length = played.length = 0;
  vi.clearAllMocks();
  p = new OpenAiRealtimeProtocol(deps);
});

describe("sending", () => {
  it("nudges the examiner to start with a user message and a response request", () => {
    p.start();
    expect(sent).toEqual([
      {
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: START_NUDGE }],
        },
      },
      { type: "response.create" },
    ]);
  });

  it("sends microphone audio and text notices in the documented shapes", () => {
    p.sendAudio("AAAA");
    p.sendText("ONE_MINUTE_LEFT: hurry");
    expect(sent[0]).toEqual({
      type: "input_audio_buffer.append",
      audio: "AAAA",
    });
    expect(sent[1]).toMatchObject({ type: "conversation.item.create" });
    expect(sent[2]).toEqual({ type: "response.create" });
  });
});

describe("examiner turns", () => {
  it("shows captions as they stream and finishes the turn on transcript.done", () => {
    emit(
      {
        type: "response.output_item.added",
        item: { id: "a1", role: "assistant" },
      },
      100,
    );
    emit(
      {
        type: "response.output_audio_transcript.delta",
        item_id: "a1",
        delta: "Hello ",
      },
      200,
    );
    emit(
      {
        type: "response.output_audio_transcript.delta",
        item_id: "a1",
        delta: "there.",
      },
      300,
    );
    expect(partials.at(-1)).toEqual(["examiner", "Hello there."]);
    expect(turns).toEqual([]);

    emit(
      {
        type: "response.output_audio_transcript.done",
        item_id: "a1",
        transcript: "Hello there.",
      },
      400,
    );
    expect(turns).toEqual([
      {
        seq: 0,
        speaker: "examiner",
        text: "Hello there.",
        startedAtMs: 100,
        endedAtMs: 400,
      },
    ]);
  });

  it("plays audio chunks and drops items with no speech", () => {
    emit({ type: "response.output_audio.delta", item_id: "a1", delta: "PCM1" });
    expect(played).toEqual([["a1", "PCM1"]]);

    emit({
      type: "response.output_item.added",
      item: { id: "a2", role: "assistant" },
    });
    emit({ type: "response.done", response: { output: [{ id: "a2" }] } });
    expect(turns).toEqual([]);
  });

  it("ignores items that are not assistant messages", () => {
    emit({
      type: "response.output_item.added",
      item: { id: "u1", role: "user" },
    });
    emit({ type: "response.done", response: { output: [{ id: "u1" }] } });
    expect(turns).toEqual([]);
  });
});

describe("student turns", () => {
  it("uses the final transcript and the times of the speech", () => {
    emit({ type: "input_audio_buffer.speech_started" }, 1000);
    emit({ type: "input_audio_buffer.speech_stopped" }, 3000);
    emit({ type: "input_audio_buffer.committed", item_id: "u1" }, 3100);
    emit(
      {
        type: "conversation.item.input_audio_transcription.delta",
        item_id: "u1",
        delta: "TCP is",
      },
      3500,
    );
    expect(partials.at(-1)).toEqual(["student", "TCP is"]);
    emit(
      {
        type: "conversation.item.input_audio_transcription.completed",
        item_id: "u1",
        transcript: "TCP is reliable.",
      },
      4000,
    );
    expect(turns).toEqual([
      {
        seq: 0,
        speaker: "student",
        text: "TCP is reliable.",
        startedAtMs: 1000,
        endedAtMs: 3000,
      },
    ]);
  });

  it("a failed transcription closes the turn without text", () => {
    emit({ type: "input_audio_buffer.committed", item_id: "u1" });
    emit({
      type: "conversation.item.input_audio_transcription.failed",
      item_id: "u1",
    });
    expect(turns).toEqual([]);
  });
});

describe("order", () => {
  it("keeps the conversation order when the student's transcript arrives after the examiner has replied", () => {
    // The examiner asks a question and finishes.
    emit(
      {
        type: "response.output_item.added",
        item: { id: "a1", role: "assistant" },
      },
      0,
    );
    emit(
      {
        type: "response.output_audio_transcript.done",
        item_id: "a1",
        transcript: "Question one?",
      },
      10,
    );
    // The student answers; their text is not ready yet, but the examiner already replies.
    emit({ type: "input_audio_buffer.speech_started" }, 20);
    emit({ type: "input_audio_buffer.committed", item_id: "u1" }, 30);
    emit(
      {
        type: "response.output_item.added",
        item: { id: "a2", role: "assistant" },
      },
      40,
    );
    emit(
      {
        type: "response.output_audio_transcript.done",
        item_id: "a2",
        transcript: "Good. Next?",
      },
      50,
    );
    // The examiner's second turn is finished but must wait for the student's text before it.
    expect(turns.map((t) => (t as { text: string }).text)).toEqual([
      "Question one?",
    ]);

    emit(
      {
        type: "conversation.item.input_audio_transcription.completed",
        item_id: "u1",
        transcript: "My answer.",
      },
      60,
    );
    expect(turns).toEqual([
      expect.objectContaining({
        seq: 0,
        speaker: "examiner",
        text: "Question one?",
      }),
      expect.objectContaining({
        seq: 1,
        speaker: "student",
        text: "My answer.",
      }),
      expect.objectContaining({
        seq: 2,
        speaker: "examiner",
        text: "Good. Next?",
      }),
    ]);
  });

  it("flush() hands out unfinished turns in order so a call that ends mid-sentence keeps its text", () => {
    emit({ type: "input_audio_buffer.committed", item_id: "u1" });
    emit({
      type: "conversation.item.input_audio_transcription.delta",
      item_id: "u1",
      delta: "half an",
    });
    emit({
      type: "response.output_item.added",
      item: { id: "a1", role: "assistant" },
    });
    emit({
      type: "response.output_audio_transcript.delta",
      item_id: "a1",
      delta: "Go on",
    });
    expect(turns).toEqual([]);
    p.flush();
    expect(turns.map((t) => (t as { text: string }).text)).toEqual([
      "half an",
      "Go on",
    ]);
  });
});

describe("interruption", () => {
  it("stops playback and tells the server how much was heard, once per item", () => {
    emit({ type: "response.output_audio.delta", item_id: "a1", delta: "PCM" });
    emit({ type: "input_audio_buffer.speech_started" });
    expect(deps.stopPlayback).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([
      {
        type: "conversation.item.truncate",
        item_id: "a1",
        content_index: 0,
        audio_end_ms: 1500,
      },
    ]);

    sent.length = 0;
    emit({ type: "input_audio_buffer.speech_started" });
    expect(sent).toEqual([]); // already truncated
  });

  it("only stops playback when the examiner has not spoken yet", () => {
    emit({ type: "input_audio_buffer.speech_started" });
    expect(deps.stopPlayback).toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});

describe("errors and noise", () => {
  it("reports provider errors and ignores malformed or unknown messages", () => {
    emit({ type: "error", error: { message: "bad thing" } });
    expect(deps.onProviderError).toHaveBeenCalledWith("bad thing");
    p.handle("not json");
    emit({ type: "session.created" });
    expect(turns).toEqual([]);
  });
});
