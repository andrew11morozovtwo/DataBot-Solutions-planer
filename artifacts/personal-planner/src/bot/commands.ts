import type { Rating } from '@/domain/models';
import type { RecurrenceInput } from '@/domain/planning';

export type Priority = 'low' | 'medium' | 'high';
export type Schedule = { dueDate: string | null; dueTime: string | null };

export type Mutation =
  | { type: 'delete'; query: string }
  | { type: 'complete'; query: string }
  | { type: 'reschedule'; query: string; schedule: Schedule }
  | { type: 'priority'; query: string; priority: Priority }
  | { type: 'rename'; query: string; title: string };

export type Command =
  | { type: 'addTask'; title: string; schedule: Schedule; priority: Priority; categoryName: string | null; recurrence: RecurrenceInput | null }
  | { type: 'mutation'; mutation: Mutation }
  | { type: 'showTasks'; view: 'today' | 'tomorrow' | 'overdue' | 'search'; query?: string }
  | { type: 'saveMood'; mood: Rating; stress: Rating; note: string }
  | { type: 'workload' }
  | { type: 'help' }
  | { type: 'confirm' }
  | { type: 'cancel' }
  | { type: 'selectTask'; index: number }
  | { type: 'unknown'; original: string };

export interface ParsedSchedule extends Schedule {
  phrases: string[];
}
