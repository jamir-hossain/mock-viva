export type VoiceLanguage = 'en' | 'bn';

export interface VoiceSessionConfig {
   sessionId: string;
   language: VoiceLanguage;
   // Examiner system instructions built from the plan.
   instructions: string;
   // The server's own start and end times; the token must not outlive them by much.
   expiresAt: Date;
}

export interface ClientToken {
   token: string;
   expiresAt: Date;
   // Model name etc. that the browser client needs to connect.
   connectOptions: Record<string, unknown>;
}

// Runs on the server. The only voice code the services know about (docs/dev-plan/01-architecture.md).
export interface VoiceProviderServer {
   name: 'gemini' | 'openai';
   model: string;
   // True only once it is verified that the provider keeps the instructions on the server and the
   // browser cannot read them. Until then the expected points stay out of the instructions.
   keepsInstructionsOnServer: boolean;
   createClientToken(config: VoiceSessionConfig): Promise<ClientToken>;
}

export interface TranscriptTurn {
   speaker: 'examiner' | 'student';
   text: string;
   startedAtMs: number; // offset from call start
   endedAtMs: number;
}

// One compressed audio file of the whole call: the student's microphone and the examiner's voice mixed.
export interface RecordingResult {
   blob: Blob;
   mimeType: 'audio/webm' | 'audio/mp4'; // the types the server accepts, without codec details
   durationSec: number;
}

export type VoiceStatus =
   'connecting' | 'live' | 'reconnecting' | 'closed' | 'error';

// Runs in the browser. Everything provider-specific stays behind this interface
// (docs/dev-plan/01-architecture.md), so the call screen works with any provider.
export interface VoiceProviderClient {
   // Asks for the microphone and prepares audio. Call it from a click, so the browser allows sound.
   prepare(): Promise<void>;
   connect(
      token: string,
      connectOptions: Record<string, unknown>,
   ): Promise<void>;
   // A finished turn, in order, with a seq starting at 0 and times relative to the call start.
   onTurn(handler: (turn: TranscriptTurn & { seq: number }) => void): void;
   onPartialCaption(
      handler: (speaker: TranscriptTurn['speaker'], text: string) => void,
   ): void;
   onStatus(handler: (status: VoiceStatus) => void): void;
   // Only called when the student agreed to recording. stopRecording() returns null if the browser
   // cannot record; call it before disconnect().
   startRecording(): void;
   stopRecording(): Promise<RecordingResult | null>;
   sendText(text: string): void; // e.g. the one-minute notice
   setMuted(muted: boolean): void;
   disconnect(): Promise<void>;
}
