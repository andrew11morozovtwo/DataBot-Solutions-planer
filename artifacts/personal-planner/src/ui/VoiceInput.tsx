import { Mic, MicOff } from 'lucide-react';
import { useSpeechInput } from '@/services/useSpeechInput';

export function VoiceInput({
  onTranscript, testid,
}: {
  onTranscript: (text: string) => void;
  testid: string;
}) {
  const voice = useSpeechInput(onTranscript);
  return (
    <div className="voice-input" data-testid={testid}>
      {voice.canUse && (
        <button
          type="button"
          className={`btn btn-sm ${voice.listening ? 'btn-cta' : 'btn-ghost'}`}
          onClick={voice.listening ? voice.stop : voice.start}
          aria-pressed={voice.listening}
          data-testid={`${testid}-button`}
        >
          {voice.listening ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
          {voice.listening ? 'Остановить' : 'Диктовать'}
        </button>
      )}
      {voice.message && <span className="voice-message" role="status">{voice.message}</span>}
      {voice.canUse && (
        <p className="voice-privacy">
          Распознавание выполняет браузер; аудио может обрабатываться его службой.
        </p>
      )}
    </div>
  );
}
