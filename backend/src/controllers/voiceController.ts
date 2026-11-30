import type { Request, Response } from 'express';
import { HttpError } from '../middleware/errorHandler.ts';
import { getGeminiStatusNote, isGeminiConfigured } from '../services/geminiService.ts';
import { interpretVoiceTranscript } from '../services/voiceService.ts';
import { getWisprStatus, transcribeAudioWithWispr, warmupWispr } from '../services/wisprService.ts';

export function getVoiceStatus(_req: Request, res: Response): void {
  const wispr = getWisprStatus();
  res.json({
    wispr,
    geminiConfigured: isGeminiConfigured(),
    geminiNote: getGeminiStatusNote(),
    browserFallbackAvailable: true,
    supportedLanguages: [
      { code: 'en-IN', label: 'English (India)', wisprCode: 'en' },
      { code: 'te-IN', label: 'Telugu (తెలుగు)', wisprCode: 'te' },
      { code: 'hi-IN', label: 'Hindi (हिन्दी)', wisprCode: 'hi' },
      { code: 'auto', label: 'Mixed (Telugu / Hindi / English)', wisprCode: '' },
    ],
  });
}

export async function warmupWisprEndpoint(_req: Request, res: Response): Promise<void> {
  const warmed = await warmupWispr();
  res.json({ warmed, wispr: getWisprStatus() });
}

export async function transcribeVoiceAudio(req: Request, res: Response): Promise<void> {
  const { audioBase64, language, context } = req.body ?? {};
  if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
    throw new HttpError(400, 'audioBase64 WAV payload is required');
  }

  const status = getWisprStatus();
  if (!status.configured) {
    res.status(503).json({
      error: 'WISPR_API_KEY is not configured on the server. Use Browser Speech Recognition fallback.',
      fallback: true,
    });
    return;
  }

  try {
    const result = await transcribeAudioWithWispr({
      audioBase64: audioBase64.trim(),
      language: Array.isArray(language) ? language.filter((l) => typeof l === 'string' && l.length > 0) : undefined,
      context: context && typeof context === 'object' ? context : undefined,
    });
    res.json({
      provider: 'wispr_flow',
      ...result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Wispr Flow transcription failed';
    res.status(502).json({
      error: msg,
      fallback: true,
    });
  }
}

export async function interpretVoiceCommand(req: Request, res: Response): Promise<void> {
  const { transcript } = req.body ?? {};
  if (typeof transcript !== 'string' || !transcript.trim()) {
    throw new HttpError(400, 'Transcript text is required');
  }

  const interpretation = await interpretVoiceTranscript(transcript.trim());
  res.json(interpretation);
}
