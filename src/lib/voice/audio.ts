// Audio helpers for the live call (browser and tests). The voice API wants microphone audio as
// 16-bit little-endian PCM at 16 kHz, and sends its answers as 16-bit PCM at 24 kHz.

export const INPUT_SAMPLE_RATE = 16000;
export const OUTPUT_SAMPLE_RATE = 24000;

export function floatToInt16(samples: Float32Array): Int16Array {
   const out = new Int16Array(samples.length);
   for (let i = 0; i < samples.length; i++) {
      // Clamp first: values just over +-1 would otherwise wrap around and crackle.
      const s = Math.max(-1, Math.min(1, samples[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
   }

   return out;
}

export function int16ToBase64(samples: Int16Array): string {
   const bytes = new Uint8Array(
      samples.buffer,
      samples.byteOffset,
      samples.byteLength,
   );
   let binary = '';
   // Chunked, because String.fromCharCode(...bigArray) overflows the call stack.
   for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
   }

   return btoa(binary);
}

export function base64ToFloat32(base64: string): Float32Array {
   const binary = atob(base64);
   const length = Math.floor(binary.length / 2);
   const out = new Float32Array(length);
   for (let i = 0; i < length; i++) {
      // Two bytes, little-endian, as a signed 16-bit integer.
      let value =
         binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);

      if (value >= 0x8000) value -= 0x10000;
      out[i] = value / 0x8000;
   }

   return out;
}
