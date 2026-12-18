import type { Session } from '@google/genai';
import {
   INPUT_SAMPLE_RATE,
   OUTPUT_SAMPLE_RATE,
   base64ToFloat32,
   floatToInt16,
   int16ToBase64,
} from '../audio';
import { START_NUDGE } from '../messages';
import { SpeechActivityTracker } from '../speech-activity';
import { CallRecorder } from '../recorder';
import { TurnAssembler } from '../turn-assembler';
import type {
   TranscriptTurn,
   VoiceProviderClient,
   VoiceStatus,
} from '../types';

// Runs in the browser. Picks microphone audio up in an AudioWorklet, streams it to Gemini Live with
// the short-lived token, plays the examiner's audio, and turns the transcription into turns.

const WORKLET_NAME = 'mocktalk-mic-capture';
const WORKLET_CODE = `
class MicCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", MicCapture);
`;

export function createGeminiClient(): VoiceProviderClient {
   let stream: MediaStream | undefined;
   let inputCtx: AudioContext | undefined;
   let outputCtx: AudioContext | undefined;
   let micNode: AudioWorkletNode | undefined;
   let session: Session | undefined;
   let nextPlayTime = 0;
   let examinerTap: MediaStreamAudioDestinationNode | undefined;
   let recorder: CallRecorder | null = null;
   let muted = false;
   let closed = false;
   let startMs = 0;
   const playing = new Set<AudioBufferSourceNode>();

   let turnHandler: (turn: TranscriptTurn & { seq: number }) => void = () => {};
   let captionHandler: (
      speaker: TranscriptTurn['speaker'],
      text: string,
   ) => void = () => {};
   let statusHandler: (status: VoiceStatus) => void = () => {};

   // The transcript of an answer arrives after the student stopped talking, so when they really spoke is
   // measured from the microphone level instead.
   const activity = new SpeechActivityTracker();
   const assembler = new TurnAssembler(
      () => Date.now() - startMs,
      (turn) => turnHandler(turn),
      (speaker, text) => captionHandler(speaker, text),
      () => activity.takeWindow(),
   );

   function playChunk(base64: string) {
      if (!outputCtx) return;
      const samples = base64ToFloat32(base64);
      const buffer = outputCtx.createBuffer(
         1,
         samples.length,
         OUTPUT_SAMPLE_RATE,
      );
      buffer.copyToChannel(new Float32Array(samples), 0);
      const source = outputCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(outputCtx.destination);
      // A second copy of the examiner's voice for the recording (the speakers are unchanged).
      if (examinerTap) source.connect(examinerTap);
      // Chunks are queued back to back so the speech is continuous.
      nextPlayTime = Math.max(nextPlayTime, outputCtx.currentTime);
      source.start(nextPlayTime);
      nextPlayTime += buffer.duration;
      playing.add(source);
      source.onended = () => playing.delete(source);
   }

   // When the student interrupts, stop speaking at once instead of finishing the queued audio.
   function stopPlayback() {
      for (const source of playing) {
         try {
            source.stop();
         } catch {
            // already finished
         }
      }
      playing.clear();
      nextPlayTime = 0;
   }

   function handleMessage(message: import('@google/genai').LiveServerMessage) {
      const content = message.serverContent;

      if (!content) return;

      if (content.interrupted) {
         stopPlayback();
         assembler.interrupted();
      }
      for (const part of content.modelTurn?.parts ?? []) {
         if (
            part.inlineData?.data &&
            part.inlineData.mimeType?.startsWith('audio/')
         ) {
            playChunk(part.inlineData.data);
         }
      }
      if (content.inputTranscription?.text)
         assembler.input(content.inputTranscription.text);
      if (content.outputTranscription?.text)
         assembler.output(content.outputTranscription.text);
      if (content.turnComplete) assembler.turnComplete();
   }

   return {
      onTurn: (handler) => (turnHandler = handler),
      onPartialCaption: (handler) => (captionHandler = handler),
      onStatus: (handler) => (statusHandler = handler),

      async prepare() {
         stream = await navigator.mediaDevices.getUserMedia({
            audio: {
               echoCancellation: true,
               noiseSuppression: true,
               autoGainControl: true,
               channelCount: 1,
            },
         });
         inputCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
         outputCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
         examinerTap = outputCtx.createMediaStreamDestination();
         await Promise.all([inputCtx.resume(), outputCtx.resume()]);
      },

      async connect(token, connectOptions) {
         if (!stream || !inputCtx)
            throw new Error('Call prepare() before connect()');
         statusHandler('connecting');

         const { GoogleGenAI, Modality } = await import('@google/genai');
         const ai = new GoogleGenAI({
            apiKey: token,
            apiVersion: String(connectOptions.apiVersion ?? 'v1alpha'),
         });

         session = await ai.live.connect({
            model: String(connectOptions.model),
            // Must match what the server locked into the token; the instructions are not sent from here.
            config: {
               responseModalities: [Modality.AUDIO],
               inputAudioTranscription: {},
               outputAudioTranscription: {},
            },
            callbacks: {
               onopen: () => {
                  startMs = Date.now();
                  statusHandler('live');
               },
               onmessage: handleMessage,
               onerror: () => {
                  if (!closed) statusHandler('error');
               },
               onclose: () => {
                  if (!closed) statusHandler('closed');
               },
            },
         });

         const workletUrl = URL.createObjectURL(
            new Blob([WORKLET_CODE], { type: 'application/javascript' }),
         );
         await inputCtx.audioWorklet.addModule(workletUrl);
         URL.revokeObjectURL(workletUrl);

         micNode = new AudioWorkletNode(inputCtx, WORKLET_NAME);
         micNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
            if (muted || closed || !session) return;
            activity.feed(event.data, Date.now() - startMs);
            session.sendRealtimeInput({
               audio: {
                  data: int16ToBase64(floatToInt16(event.data)),
                  mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
               },
            });
         };
         inputCtx.createMediaStreamSource(stream).connect(micNode);

         // The examiner waits for the student unless it is nudged: this makes it greet first.
         session.sendRealtimeInput({ text: START_NUDGE });
      },

      startRecording() {
         if (!stream || !examinerTap) return;
         // The microphone and the examiner's voice go to the recorder only; the microphone is never played back.
         recorder = CallRecorder.start([stream, examinerTap.stream]);
      },

      async stopRecording() {
         const result = (await recorder?.stop()) ?? null;
         recorder = null;

         return result;
      },

      sendText(text) {
         session?.sendRealtimeInput({ text });
      },

      setMuted(value) {
         muted = value;
      },

      async disconnect() {
         if (closed) return;
         closed = true;
         void recorder?.stop(); // only matters if stopRecording() was not called first
         assembler.flush();
         stopPlayback();
         micNode?.disconnect();
         stream?.getTracks().forEach((track) => track.stop());
         session?.close();
         await Promise.allSettled([inputCtx?.close(), outputCtx?.close()]);
      },
   };
}
