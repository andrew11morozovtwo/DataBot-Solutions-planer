import type { Task, Project } from '@/domain/models';

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dayLabel(iso: string, today: string, tomorrow: string, yesterday: string): string {
  if (iso === today) return 'Сегодня';
  if (iso === tomorrow) return 'Завтра';
  if (iso === yesterday) return 'Вчера';
  return capital(parseISO(iso).toLocaleDateString('ru-RU', { weekday: 'long' }));
}

export function longDate(iso: string): string {
  return parseISO(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

export function shortDate(iso: string): string {
  const d = parseISO(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('ru-RU', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

export const STATUS: Record<Task['status'], string> = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
  postponed: 'Отложена',
};

export const PROJECT_STATUS: Record<Project['status'], string> = {
  new: 'Новый',
  in_progress: 'В работе',
  done: 'Завершён',
  postponed: 'Отложен',
};

export const PRIORITY: Record<Task['priority'], string> = {
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};

const PRIO_RANK: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };

export function compareTasks(a: Task, b: Task): number {
  const da = a.status === 'done' ? 1 : 0;
  const db = b.status === 'done' ? 1 : 0;
  if (da !== db) return da - db;
  const ta = a.dueTime ?? '99:99';
  const tb = b.dueTime ?? '99:99';
  if (ta !== tb) return ta < tb ? -1 : 1;
  if (PRIO_RANK[a.priority] !== PRIO_RANK[b.priority]) return PRIO_RANK[a.priority] - PRIO_RANK[b.priority];
  return a.createdAt < b.createdAt ? -1 : 1;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
