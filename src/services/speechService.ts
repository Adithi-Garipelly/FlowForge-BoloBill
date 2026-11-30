import type { LanguageCode } from '../types/index.ts';

interface SpeechRecognitionResultEvent {
  results: {
    [index: number]: {
      [index: number]: { transcript: string; confidence: number };
      isFinal: boolean;
    };
    length: number;
  };
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionConstructor(): (new () => BrowserSpeechRecognition) | null {
  const win = window as unknown as Record<string, unknown>;
  const ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => BrowserSpeechRecognition) : null;
}

export function isBrowserSpeechSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakText(text: string, language: LanguageCode = 'en-IN'): void {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = language === 'auto' ? 'en-IN' : language;
    utterance.lang = targetLang;
    utterance.rate = 0.96;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.split('-')[0].toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().includes('in'));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis failures gracefully
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function startBrowserRecognition(params: {
  language: LanguageCode;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}): () => void {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor) {
    params.onError(
      'Browser Speech Recognition is not supported in this browser. Please type your command or use Chrome/Edge.'
    );
    return () => undefined;
  }

  const recognition = new Ctor();
  recognition.lang = params.language === 'auto' ? 'en-IN' : params.language;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalized = false;
  let lastTranscript = '';

  recognition.onresult = (event: SpeechRecognitionResultEvent) => {
    let interim = '';
    let finalText = '';
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? '';
      if (result.isFinal) {
        finalText += text + ' ';
      } else {
        interim += text + ' ';
      }
    }
    const combined = (finalText || interim).trim();
    if (combined) {
      lastTranscript = combined;
    }
    if (finalText.trim()) {
      finalized = true;
      params.onFinal(finalText.trim());
    } else if (interim.trim() && params.onInterim) {
      params.onInterim(interim.trim());
    }
  };

  recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
    const code = event.error;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      params.onError('Microphone permission denied. Please allow mic access or type the command below.');
    } else if (code === 'no-speech') {
      params.onError('No speech detected due to silence or background noise. Please tap the mic and speak clearly.');
    } else if (code === 'network') {
      params.onError('Speech recognition network unavailable. Please type the command below.');
    } else {
      params.onError(`Voice recognition issue (${code}). Please try again.`);
    }
  };

  recognition.onend = () => {
    if (!finalized && lastTranscript.trim()) {
      finalized = true;
      params.onFinal(lastTranscript.trim());
    }
    if (params.onEnd) {
      params.onEnd();
    }
  };

  try {
    recognition.start();
  } catch {
    params.onError('Could not start microphone listener. Please try again.');
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      recognition.abort();
    }
  };
}
