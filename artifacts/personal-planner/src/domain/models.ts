/** Дата календаря YYYY-MM-DD и местное время HH:mm хранятся отдельно. */
export type ISODate = string;
export type LocalTime = string;
export type ISODateTime = string;
export type Theme = 'light' | 'dark' | 'system';

export interface Task {
  id: string;
  title: string;
  description: string;
  dueDate: ISODate | null;
  dueTime: LocalTime | null;
  priority: 'low' | 'medium' | 'high';
  categoryId: string | null;
  status: 'new' | 'in_progress' | 'done' | 'postponed';
  projectId: string | null;
  recurrenceId: string | null;
  completedAt: ISODateTime | null;
  createdAt: ISODateTime;
  /** Исходный день экземпляра: не меняется при переносе. */
  occurrenceDate?: ISODate;
}

export interface RecurrenceRule {
  id: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  /** ISO: понедельник = 1, воскресенье = 7. */
  daysOfWeek: number[];
  interval: number;
  endType: 'never' | 'date' | 'count';
  endDate: ISODate | null;
  count: number | null;
  /** Снимок серии. Изменение экземпляра не изменяет остальные задачи. */
  startDate?: ISODate;
  template?: Task;
  excludedDates?: ISODate[];
}

export interface Category { id: string; name: string; color: string }
export interface Project {
  id: string;
  title: string;
  description: string;
  deadline: ISODate | null;
  status: 'new' | 'in_progress' | 'done' | 'postponed';
}
export interface Reminder {
  id: string;
  taskId: string;
  remindAt: ISODateTime;
  offsetMinutes: number;
  fired: boolean;
}
export type Rating = 1 | 2 | 3 | 4 | 5;
export interface MoodEntry {
  date: ISODate;
  mood: Rating;
  stress: Rating;
  note: string;
}
export interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  createdAt: ISODateTime;
}
export interface Settings {
  id: 'app';
  theme: Theme;
  voiceEnabled: boolean;
  voiceVolume: number;
  voiceRate: number;
  voiceURI: string | null;
  notificationsEnabled: boolean;
  executeImmediately: boolean;
  moodReminderTime: LocalTime | null;
  onboardingCompleted: boolean;
  taskFilters?: import('./planning').TaskFilters;
}
