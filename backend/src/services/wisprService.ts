/**
 * Wispr Flow REST API Adapter
 * Official endpoints documented by Wispr Flow:
 * - Transcription: POST https://platform-api.wisprflow.ai/api/v1/dash/api
 * - Warmup: GET https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash
 *
 * Authentication: Authorization: Bearer <WISPR_API_KEY>
 * Audio requirement: Base64-encoded single-channel 16kHz PCM .wav
 */

const WISPR_API_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api';
const WISPR_WARMUP_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash';

export interface WisprStatus {
  configured: boolean;
  provider: 'wispr_flow' | 'browser_fallback';
  endpoint: string;
  message: string;
}

export interface WisprTranscribeResponse {
  id: string;
  text: string;
  detected_language?: string;
  total_time?: number;
  generated_tokens?: number;
}

export function isWisprConfigured(): boolean {
  const key = process.env.WISPR_API_KEY?.trim();
  return Boolean(key && key.length > 0);
}

export function getWisprStatus(): WisprStatus {
  const configured = isWisprConfigured();
  return {
    configured,
    provider: configured ? 'wispr_flow' : 'browser_fallback',
    endpoint: WISPR_API_URL,
    message: configured
      ? 'Wispr Flow backend transcription is active with browser Speech Recognition fallback.'
      : 'WISPR_API_KEY is not set; using Browser Speech Recognition fallback.',
  };
}

export async function warmupWispr(): Promise<boolean> {
  const apiKey = process.env.WISPR_API_KEY?.trim();
  if (!apiKey) {
    return false;
  }
  try {
    const response = await fetch(WISPR_WARMUP_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function transcribeAudioWithWispr(params: {
  audioBase64: string;
  language?: string[];
  context?: {
    before_text?: string;
    after_text?: string;
    selected_text?: string;
  };
}): Promise<WisprTranscribeResponse> {
  const apiKey = process.env.WISPR_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('WISPR_API_KEY is not configured');
  }

  const payload: {
    audio: string;
    language?: string[];
    context?: {
      before_text?: string;
      after_text?: string;
      selected_text?: string;
    };
  } = {
    audio: params.audioBase64,
  };

  if (params.language && params.language.length > 0) {
    payload.language = params.language;
  }
  if (params.context) {
    payload.context = params.context;
  }

  const response = await fetch(WISPR_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    let detail = `Wispr Flow API returned HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { detail?: string };
      if (errJson?.detail) {
        detail = errJson.detail;
      }
    } catch {
      // Ignore JSON parse failure on error body
    }
    throw new Error(detail);
  }

  const data = (await response.json()) as WisprTranscribeResponse;
  return data;
}
