import type { Settings, Task } from '@/domain/models';

export function russianVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('ru'));
}

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function speak(text: string, settings: Pick<Settings, 'voiceURI' | 'voiceVolume' | 'voiceRate'>): boolean {
  if (!speechAvailable()) return false;
  const voice = russianVoices().find((item) => item.voiceURI === settings.voiceURI) ?? russianVoices()[0];
  if (!voice) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ru-RU';
    utterance.voice = voice;
    utterance.volume = Math.max(0, Math.min(1, settings.voiceVolume));
    utterance.rate = Math.max(0.5, Math.min(2, settings.voiceRate));
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function speakReminder(task: Task, settings: Pick<Settings, 'voiceURI' | 'voiceVolume' | 'voiceRate'>): boolean {
  const time = task.dueTime ?? '09:00';
  return speak(`Напоминание: ${task.title}, ${time}.`, settings);
}
