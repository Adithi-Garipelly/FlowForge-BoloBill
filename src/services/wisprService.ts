import type { LanguageCode } from '../types/index.ts';
import { api } from './api.ts';

function encode16kMonoWavBase64(chunks: Float32Array[], sourceSampleRate: number): string {
  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Downsample to 16kHz mono PCM as required by Wispr Flow API
  const targetRate = 16000;
  const ratio = sourceSampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(merged.length / ratio));
  const pcm16 = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const idx = Math.min(merged.length - 1, Math.floor(i * ratio));
    const sample = Math.max(-1, Math.min(1, merged[idx]));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  const buffer = new ArrayBuffer(44 + pcm16.length * 2);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm16.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format 1 = PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcm16.length * 2, true);

  let byteOffset = 44;
  for (let i = 0; i < pcm16.length; i++) {
    view.setInt16(byteOffset, pcm16[i], true);
    byteOffset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function recordAndTranscribeWithWispr(
  language: LanguageCode,
  onStatusUpdate?: (msg: string) => void
): Promise<{ stop: () => Promise<string>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const audioCtx = new AudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];

  processor.onaudioprocess = (ev) => {
    const input = ev.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  const cleanup = () => {
    try {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void audioCtx.close();
    } catch {
      // Ignore cleanup errors
    }
  };

  return {
    cancel: () => {
      cleanup();
    },
    stop: async () => {
      const sampleRate = audioCtx.sampleRate;
      cleanup();
      onStatusUpdate?.('Transcribing with Wispr Flow...');
      const wavBase64 = encode16kMonoWavBase64(chunks, sampleRate);
      const langMap: Record<LanguageCode, string[]> = {
        'en-IN': ['en'],
        'te-IN': ['te'],
        'hi-IN': ['hi'],
        auto: [],
      };
      const res = await api.transcribeWithWispr({
        audioBase64: wavBase64,
        language: langMap[language],
        context: { before_text: 'Manisha Electricals bill estimate: ' },
      });
      return res.text;
    },
  };
}
