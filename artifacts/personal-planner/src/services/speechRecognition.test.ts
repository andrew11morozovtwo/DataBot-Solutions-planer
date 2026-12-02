import { describe, expect, it, vi } from 'vitest';
import {
  createRussianRecognition, finalTranscript, recognitionConstructor,
  type SpeechRecognitionLike, type SpeechRecognitionResultEvent,
} from './speechRecognition';

class FakeRecognition implements SpeechRecognitionLike {
  lang = '';
  continuous = true;
  interimResults = true;
  maxAlternatives = 5;
  onresult: SpeechRecognitionLike['onresult'] = null;
  onerror: SpeechRecognitionLike['onerror'] = null;
  onend: SpeechRecognitionLike['onend'] = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
}

describe('распознавание речи браузером', () => {
  it('поддерживает стандартное имя API', () => {
    expect(recognitionConstructor({ SpeechRecognition: FakeRecognition })).toBe(FakeRecognition);
  });

  it('поддерживает префикс WebKit', () => {
    expect(recognitionConstructor({ webkitSpeechRecognition: FakeRecognition })).toBe(FakeRecognition);
  });

  it('возвращает null, если API отсутствует', () => {
    expect(recognitionConstructor({})).toBeNull();
    expect(createRussianRecognition({})).toBeNull();
  });

  it('настраивает API на русскую речь и один финальный результат', () => {
    const recognition = createRussianRecognition({ SpeechRecognition: FakeRecognition });
    expect(recognition).toMatchObject({
      lang: 'ru-RU', continuous: false, interimResults: false, maxAlternatives: 1,
    });
  });

  it('объединяет только финальные фрагменты распознавания', () => {
    const results = [
      { isFinal: false, 0: { transcript: 'черновик' } },
      { isFinal: true, 0: { transcript: 'Добавь задачу' } },
      { isFinal: true, 0: { transcript: 'купить хлеб' } },
    ];
    const event = { resultIndex: 1, results } as unknown as SpeechRecognitionResultEvent;
    expect(finalTranscript(event)).toBe('Добавь задачу купить хлеб');
  });

  it('не возвращает пустой или промежуточный текст', () => {
    const event = {
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: 'черновик' } }],
    } as unknown as SpeechRecognitionResultEvent;
    expect(finalTranscript(event)).toBe('');
  });
});
