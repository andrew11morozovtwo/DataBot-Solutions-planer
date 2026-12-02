import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createRussianRecognition, finalTranscript, recognitionConstructor,
  type SpeechRecognitionLike,
} from './speechRecognition';

function initialMessage(supported: boolean, online: boolean): string {
  if (!supported) return 'Голосовой ввод доступен в Chrome или Edge с поддержкой распознавания речи.';
  if (!online) return 'Для распознавания речи подключитесь к интернету.';
  return '';
}

export function useSpeechInput(onTranscript: (text: string) => void) {
  const supported = typeof window !== 'undefined' && !!recognitionConstructor(window);
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [blocked, setBlocked] = useState<'permission' | 'microphone' | 'network' | null>(null);
  const [message, setMessage] = useState(() => initialMessage(supported, typeof navigator === 'undefined' || navigator.onLine));
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(onTranscript);
  callbackRef.current = onTranscript;

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      setBlocked((current) => current === 'network' ? null : current);
      setMessage('');
    };
    const onOffline = () => {
      setOnline(false);
      setBlocked('network');
      const current = recognitionRef.current;
      recognitionRef.current = null;
      current?.abort();
      setListening(false);
      setMessage('Для распознавания речи требуется интернет. Запись остановлена.');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      const current = recognitionRef.current;
      recognitionRef.current = null;
      if (current) {
        current.onresult = null;
        current.onerror = null;
        current.onend = null;
        current.abort();
      }
    };
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!supported || !online || blocked) return;
    setMessage('');
    const recognition = createRussianRecognition(window);
    if (!recognition) return;
    recognitionRef.current?.abort();
    recognitionRef.current = recognition;
    recognition.onresult = (event) => {
      const transcript = finalTranscript(event);
      if (transcript) callbackRef.current(transcript);
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setBlocked('permission');
      } else if (event.error === 'audio-capture') {
        setBlocked('microphone');
      } else if (event.error === 'network') {
        setBlocked('network');
        setMessage(navigator.onLine
          ? 'Не удалось подключиться к службе распознавания. Проверьте интернет и обновите страницу.'
          : 'Для распознавания речи требуется интернет.');
      } else if (event.error === 'no-speech') {
        setMessage('Речь не распознана. Попробуйте ещё раз.');
      } else if (event.error !== 'aborted') {
        setMessage('Не удалось распознать речь. Проверьте микрофон и попробуйте снова.');
      }
    };
    recognition.onend = () => {
      setListening(false);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
    };
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setMessage('Не удалось запустить микрофон. Попробуйте ещё раз.');
      recognitionRef.current = null;
    }
  }, [blocked, online, supported]);

  const canUse = supported && online && !blocked;
  const blockedMessage = blocked === 'permission'
    ? 'Разрешите доступ к микрофону в настройках браузера, затем обновите страницу.'
    : blocked === 'microphone'
      ? 'Микрофон не найден или недоступен. Подключите микрофон и обновите страницу.'
      : blocked === 'network'
        ? 'Голосовой ввод требует интернет-подключения. После восстановления подключения попробуйте снова.'
        : '';
  return {
    canUse,
    listening,
    message: blockedMessage || message || initialMessage(supported, online),
    start,
    stop,
  };
}
