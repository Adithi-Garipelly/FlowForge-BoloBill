import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode, VoiceInterpretResponse, VoiceStatus } from '../types/index.ts';
import { api } from '../services/api.ts';
import { interpretCommand } from '../services/parserService.ts';
import { speakText, startBrowserRecognition } from '../services/speechService.ts';
import { recordAndTranscribeWithWispr } from '../services/wisprService.ts';

export function useVoiceAssistant(
  language: LanguageCode,
  onResult: (result: VoiceInterpretResponse, transcript: string) => void
) {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastReply, setLastReply] = useState('');
  const [error, setError] = useState<string | null>(null);

  const stopBrowserRef = useRef<(() => void) | null>(null);
  const wisprSessionRef = useRef<{ stop: () => Promise<string>; cancel: () => void } | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    api
      .getVoiceStatus()
      .then(setVoiceStatus)
      .catch(() => {
        setVoiceStatus({
          wispr: {
            configured: false,
            provider: 'browser_fallback',
            endpoint: 'https://platform-api.wisprflow.ai/api/v1/dash/api',
            message: 'Browser Speech Recognition active.',
          },
          geminiConfigured: false,
          browserFallbackAvailable: true,
        });
      });
  }, []);

  const processTranscript = useCallback(
    async (transcript: string, speakReply = true) => {
      const clean = transcript.trim();
      if (!clean) return;
      setLastTranscript(clean);
      setIsProcessing(true);
      setError(null);
      try {
        const res = await interpretCommand(clean);
        setLastReply(res.spokenReply);
        if (speakReply && res.spokenReply) {
          speakText(res.spokenReply, language);
        }
        onResultRef.current(res, clean);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to interpret voice command';
        setError(msg);
      } finally {
        setIsProcessing(false);
      }
    },
    [language]
  );

  const startListeningWithBrowser = useCallback(() => {
    setError(null);
    setInterimText('');
    setIsListening(true);

    stopBrowserRef.current = startBrowserRecognition({
      language,
      onInterim: (text) => setInterimText(text),
      onFinal: (finalText) => {
        setIsListening(false);
        setInterimText('');
        void processTranscript(finalText, true);
      },
      onError: (msg) => {
        setIsListening(false);
        setInterimText('');
        setError(msg);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  }, [language, processTranscript]);

  const toggleListening = useCallback(async () => {
    if (isListening) {
      // Stop active session
      if (wisprSessionRef.current) {
        const session = wisprSessionRef.current;
        wisprSessionRef.current = null;
        setIsListening(false);
        setIsProcessing(true);
        try {
          const text = await session.stop();
          setInterimText('');
          if (text.trim()) {
            await processTranscript(text, true);
          } else {
            setError('No speech detected. Please speak clearly and try again.');
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Voice transcription unavailable';
          setError(`${msg}. Tap mic again or type your command.`);
          setIsProcessing(false);
        }
        return;
      }

      if (stopBrowserRef.current) {
        stopBrowserRef.current();
        stopBrowserRef.current = null;
      }
      setIsListening(false);
      return;
    }

    // Start listening: try Wispr Flow if backend reports configured, else Browser Speech Recognition
    if (voiceStatus?.wispr.configured) {
      try {
        setError(null);
        setInterimText('Recording audio... Tap mic again when done.');
        setIsListening(true);
        wisprSessionRef.current = await recordAndTranscribeWithWispr(language, (msg) =>
          setInterimText(msg)
        );
        return;
      } catch {
        wisprSessionRef.current = null;
        setIsListening(false);
        setInterimText('');
        // Fall back seamlessly to Browser Speech Recognition
      }
    }

    startListeningWithBrowser();
  }, [isListening, voiceStatus, language, processTranscript, startListeningWithBrowser]);

  const speak = useCallback(
    (text: string) => {
      setLastReply(text);
      speakText(text, language);
    },
    [language]
  );

  return {
    voiceStatus,
    isListening,
    isProcessing,
    interimText,
    lastTranscript,
    lastReply,
    error,
    setError,
    toggleListening,
    processTranscript,
    speak,
  };
}
