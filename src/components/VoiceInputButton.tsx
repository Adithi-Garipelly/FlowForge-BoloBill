import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff } from 'lucide-react';
import { api } from '../services/api.ts';
import { startBrowserRecognition } from '../services/speechService.ts';
import { recordAndTranscribeWithWispr } from '../services/wisprService.ts';
import type { LanguageCode } from '../types/index.ts';

interface VoiceDictateButtonProps {
  language: LanguageCode;
  onTranscript: (text: string) => void;
  onError?: (msg: string) => void;
  label?: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

export function VoiceDictateButton({
  language,
  onTranscript,
  onError,
  label,
  title = 'Speak with Mic',
  compact = true,
  className = '',
}: VoiceDictateButtonProps) {
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wisprConfigured, setWisprConfigured] = useState(false);

  const stopBrowserRef = useRef<(() => void) | null>(null);
  const wisprSessionRef = useRef<{ stop: () => Promise<string>; cancel: () => void } | null>(null);

  useEffect(() => {
    api
      .getVoiceStatus()
      .then((s) => setWisprConfigured(Boolean(s.wispr?.configured)))
      .catch(() => setWisprConfigured(false));
  }, []);

  const handleToggle = async () => {
    if (listening) {
      if (wisprSessionRef.current) {
        const session = wisprSessionRef.current;
        wisprSessionRef.current = null;
        setListening(false);
        setBusy(true);
        try {
          const text = await session.stop();
          if (text.trim()) {
            onTranscript(text.trim());
          } else {
            onError?.('No speech detected. Try again.');
          }
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Wispr Flow failed');
        } finally {
          setBusy(false);
        }
        return;
      }
      if (stopBrowserRef.current) {
        stopBrowserRef.current();
        stopBrowserRef.current = null;
      }
      setListening(false);
      return;
    }

    if (wisprConfigured) {
      try {
        setListening(true);
        wisprSessionRef.current = await recordAndTranscribeWithWispr(language);
        return;
      } catch {
        wisprSessionRef.current = null;
        setListening(false);
      }
    }

    setListening(true);
    stopBrowserRef.current = startBrowserRecognition({
      language,
      onInterim: () => {},
      onFinal: (finalText) => {
        setListening(false);
        if (finalText.trim()) {
          onTranscript(finalText.trim());
        }
      },
      onError: (msg) => {
        setListening(false);
        onError?.(msg);
      },
      onEnd: () => setListening(false),
    });
  };

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy}
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
        listening
          ? 'bg-red-600 text-white hover:bg-red-700'
          : 'border border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:bg-blue-50 hover:text-blue-800'
      } ${compact ? 'h-9 px-2.5 text-xs' : 'h-11 px-3.5 text-sm'} ${className}`}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : listening ? (
        <MicOff className="h-4 w-4" />
      ) : (
        <Mic className="h-4 w-4" />
      )}
      {label && <span>{listening ? 'Stop' : busy ? '...' : label}</span>}
    </button>
  );
}

