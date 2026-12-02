import { useState } from 'react';
import type { Rating } from '@/domain/models';
import { dailyRecommendation, buildStateTrend, summarizeTasks } from '@/domain/state';
import { repository } from '@/db/repository';
import { useTodayISO } from './Common';
import { errMsg } from './format';
import { useStateData } from './useStateData';
import { StatePageView } from './StatePageView';

export function StatePage() {
  const today = useTodayISO();
  const { data, reload, retry } = useStateData();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const ready = data.kind === 'ready';
  const entries = ready ? data.entries : [];
  const tasks = ready ? data.tasks : [];
  const todayEntry = entries.find((entry) => entry.date === today) ?? null;
  const summary = summarizeTasks(tasks, today);
  const trend = ready ? buildStateTrend(entries, tasks, today, 14) : [];
  const recommendation = ready
    ? dailyRecommendation(todayEntry, summary)
    : data.kind === 'loading'
      ? 'Загружаем записи о состоянии и ваши задачи…'
      : 'Не удалось загрузить данные для рекомендации. Повторите загрузку.';

  const saveEntry = async (mood: Rating, stress: Rating, note: string) => {
    setSaving(true);
    setSaveError(null);
    try {
      await repository.moodEntries.save({ date: today, mood, stress, note });
      await reload();
    } catch (cause) {
      setSaveError(errMsg(cause));
      throw cause;
    } finally {
      setSaving(false);
    }
  };

  return (
    <StatePageView
      today={today}
      todayEntry={todayEntry}
      trend={trend}
      summary={summary}
      recommendation={recommendation}
      loading={data.kind === 'loading'}
      saving={saving}
      error={data.kind === 'error' ? data.message : null}
      saveError={saveError}
      onSave={saveEntry}
      onRetry={retry}
    />
  );
}
