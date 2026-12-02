export interface SpeechRecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

export interface SpeechRecognitionResultEvent extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

export interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}
export type SpeechRecognitionScope = Pick<Window, 'SpeechRecognition' | 'webkitSpeechRecognition'>;

export function recognitionConstructor(scope: SpeechRecognitionScope): SpeechRecognitionConstructor | null {
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function createRussianRecognition(scope: SpeechRecognitionScope): SpeechRecognitionLike | null {
  const Constructor = recognitionConstructor(scope);
  if (!Constructor) return null;
  const recognition = new Constructor();
  recognition.lang = 'ru-RU';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  return recognition;
}

export function finalTranscript(event: SpeechRecognitionResultEvent): string {
  const phrases: string[] = [];
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    if (result?.isFinal) phrases.push(result[0].transcript.trim());
  }
  return phrases.filter(Boolean).join(' ').trim();
}
