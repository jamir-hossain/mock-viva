import { CallAudio } from '../audio-io';
import type {
   TranscriptTurn,
   VoiceProviderClient,
   VoiceStatus,
} from '../types';
import { OpenAiRealtimeProtocol } from './protocol';

// Runs in the browser. Opens the OpenAI Realtime WebSocket with the short-lived key from the server
// (the model, instructions and audio settings were locked in when the key was made) and hands every
// message to OpenAiRealtimeProtocol.
const REALTIME_URL = 'wss://api.openai.com/v1/realtime';
const SAMPLE_RATE = 24000;

export function createOpenAiClient(): VoiceProviderClient {
   const audio = new CallAudio(SAMPLE_RATE);
   let socket: WebSocket | undefined;
   let protocol: OpenAiRealtimeProtocol | undefined;
   let startMs = 0;
   let closed = false;

   let turnHandler: (turn: TranscriptTurn & { seq: number }) => void = () => {};
   let captionHandler: (
      speaker: TranscriptTurn['speaker'],
      text: string,
   ) => void = () => {};
   let statusHandler: (status: VoiceStatus) => void = () => {};

   const send = (event: Record<string, unknown>) => {
      if (socket?.readyState === WebSocket.OPEN)
         socket.send(JSON.stringify(event));
   };

   return {
      onTurn: (handler) => (turnHandler = handler),
      onPartialCaption: (handler) => (captionHandler = handler),
      onStatus: (handler) => (statusHandler = handler),

      prepare: () => audio.prepare(),

      async connect(token, connectOptions) {
         statusHandler('connecting');

         protocol = new OpenAiRealtimeProtocol({
            send,
            playAudio: (itemId, base64) => audio.playChunk(itemId, base64),
            stopPlayback: () => audio.stopPlayback(),
            playedMs: (itemId) => audio.playedMs(itemId),
            now: () => Date.now() - startMs,
            onTurn: (turn) => turnHandler(turn),
            onPartial: (speaker, text) => captionHandler(speaker, text),
            // Not fatal by itself (for example a refused truncate): the socket closing is what ends a call.
            onProviderError: (message) =>
               console.warn('[voice] openai error:', message),
         });

         const url = `${REALTIME_URL}?model=${encodeURIComponent(String(connectOptions.model))}`;
         // The browser cannot set headers on a WebSocket, so the key travels as a subprotocol.
         const ws = new WebSocket(url, [
            'realtime',
            `openai-insecure-api-key.${token}`,
         ]);
         socket = ws;

         await new Promise<void>((resolve, reject) => {
            ws.onopen = () => resolve();
            ws.onerror = () =>
               reject(new Error('Could not connect to the voice service'));
         });
         startMs = Date.now();
         ws.onmessage = (event) => protocol?.handle(String(event.data));
         ws.onerror = () => {
            if (!closed) statusHandler('error');
         };
         ws.onclose = () => {
            if (!closed) statusHandler('closed');
         };
         statusHandler('live');

         await audio.startMicrophone((chunk) => protocol?.sendAudio(chunk));
         protocol.start();
      },

      startRecording: () => audio.startRecording(),
      stopRecording: () => audio.stopRecording(),
      sendText: (text) => protocol?.sendText(text),
      setMuted: (muted) => audio.setMuted(muted),

      async disconnect() {
         if (closed) return;
         closed = true;
         protocol?.flush();
         socket?.close();
         await audio.close();
      },
   };
}
