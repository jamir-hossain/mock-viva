export type VoiceLanguage = "en" | "bn";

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
  name: "gemini" | "openai";
  model: string;
  // True only once it is verified that the provider keeps the instructions on the server and the
  // browser cannot read them. Until then the expected points stay out of the instructions.
  keepsInstructionsOnServer: boolean;
  createClientToken(config: VoiceSessionConfig): Promise<ClientToken>;
}

export interface TranscriptTurn {
  speaker: "examiner" | "student";
  text: string;
  startedAtMs: number; // offset from call start
  endedAtMs: number;
}
