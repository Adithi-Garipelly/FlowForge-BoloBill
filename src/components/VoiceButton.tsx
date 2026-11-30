import { useState } from 'react';
import { Mic, MicOff, Send, Volume2 } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import type { LanguageCode, VoiceStatus } from '../types/index.ts';

interface VoiceButtonProps {
  isListening: boolean;
  isProcessing: boolean;
  interimText: string;
  lastTranscript: string;
  lastReply: string;
  error: string | null;
  voiceStatus: VoiceStatus | null;
  language: LanguageCode;
  onToggleListening: () => void;
  onSubmitText: (text: string) => void;
  onReplaySpeech: (text: string) => void;
  suggestions?: string[];
  title?: string;
  subtitle?: string;
}

const DEFAULT_SUGGESTIONS = [
  'Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts',
  'Rendu bundles wire add cheyyi',
  'Teen fan add karo',
  'Ramesh paid 5,000 rupees',
  'Who owes us money?',
];

export function VoiceButton({
  isListening,
  isProcessing,
  interimText,
  lastTranscript,
  lastReply,
  error,
  voiceStatus,
  onToggleListening,
  onSubmitText,
  onReplaySpeech,
  suggestions = DEFAULT_SUGGESTIONS,
  title,
  subtitle,
}: VoiceButtonProps) {
  const { t } = useI18n();
  const [typedCommand, setTypedCommand] = useState('');
  const resolvedTitle = title || t('voice_default_title');
  const resolvedSubtitle = subtitle || t('voice_default_subtitle');

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedCommand.trim() || isProcessing) return;
    onSubmitText(typedCommand.trim());
    setTypedCommand('');
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4 sm:items-center">
          <button
            type="button"
            onClick={onToggleListening}
            disabled={isProcessing}
            className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              isListening
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-700 hover:bg-blue-800'
            } disabled:opacity-60`}
            aria-label={isListening ? 'Stop listening' : 'Start speaking'}
          >
            {isListening ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            <span className="mt-1 text-xs font-semibold">
              {isListening ? t('voice_stop') : isProcessing ? t('voice_wait') : t('voice_speak')}
            </span>
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">{resolvedTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{resolvedSubtitle}</p>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="flex w-full max-w-xl items-center gap-2">
          <input
            type="text"
            value={typedCommand}
            onChange={(e) => setTypedCommand(e.target.value)}
            placeholder={t('voice_placeholder')}
            className="h-12 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!typedCommand.trim() || isProcessing}
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            <span>{t('voice_run')}</span>
          </button>
        </form>
      </div>

      {(isListening || interimText || lastTranscript || lastReply || error) && (
        <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
          {isListening && (
            <div className="rounded-lg bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-900">
              {t('voice_listening')} {interimText ? `"${interimText}"` : t('voice_speak_clearly')}
            </div>
          )}

          {lastTranscript && (
            <div className="text-sm text-slate-700">
              <span className="font-semibold text-slate-900">{t('voice_heard')}</span> “{lastTranscript}”
            </div>
          )}

          {lastReply && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-slate-800">
              <span>{lastReply}</span>
              <button
                type="button"
                onClick={() => onReplaySpeech(lastReply)}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t('voice_replay')}</span>
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800">
              {error}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <span className="text-xs font-medium text-slate-500">{t('voice_quick_examples')}</span>
        {suggestions.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => onSubmitText(sample)}
            disabled={isProcessing}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
          >
            {sample}
          </button>
        ))}
      </div>
    </section>
  );
}
