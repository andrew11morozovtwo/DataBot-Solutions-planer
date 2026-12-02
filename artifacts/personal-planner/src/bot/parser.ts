import { localISODate, localISOTime } from '../domain/dates';
import { addDays, dateObject } from '../domain/planning';
import type { RecurrenceInput } from '../domain/planning';
import type { Command, Mutation, ParsedSchedule, Priority } from './commands';

export function normalizeCommand(text: string): string {
  return text.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

const WEEKDAYS = [
  { pattern: /^(?:понедельник|понедельника|понедельнику|понедельникам|понедельники)/, day: 1 },
  { pattern: /^(?:вторник|вторника|вторнику|вторникам|вторники)/, day: 2 },
  { pattern: /^(?:среда|среду|среды|среде|средам|среды)/, day: 3 },
  { pattern: /^(?:четверг|четверга|четвергу|четвергам|четверги)/, day: 4 },
  { pattern: /^(?:пятница|пятницу|пятницы|пятнице|пятницам)/, day: 5 },
  { pattern: /^(?:суббота|субботу|субботы|субботе|субботам)/, day: 6 },
  { pattern: /^(?:воскресенье|воскресенья|воскресенью|воскресеньям)/, day: 7 },
];

function weekdayNumber(value: string): number | null {
  return WEEKDAYS.find((weekday) => weekday.pattern.test(value))?.day ?? null;
}

const MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const monthPattern = MONTHS.join('|');

function nextWeekday(now: Date, target: number): string {
  const current = (now.getDay() + 6) % 7 + 1;
  return addDays(localISODate(now), (target - current + 7) % 7);
}

function parsedSchedule(date: string | null, time: string | null, phrases: string[]): ParsedSchedule {
  return { dueDate: date, dueTime: time, phrases };
}

/** Извлекает одну дату/время из фразы, не обращаясь к сети и не исправляя опечатки. */
export function parseSchedule(text: string, now = new Date()): ParsedSchedule {
  let rest = normalizeCommand(text);
  const phrases: string[] = [];
  let dueDate: string | null = null;
  let dueTime: string | null = null;

  const relative = rest.match(/(?<![\p{L}\p{N}])через\s+(\d{1,5})\s+(минут[\p{L}]*|час[\p{L}]*|дн[\p{L}]*)(?![\p{L}\p{N}])/u);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2]!;
    if (amount > 0 && amount <= 10000) {
      const date = new Date(now);
      if (unit.startsWith('минут')) {
        date.setMinutes(date.getMinutes() + amount);
        dueTime = localISOTime(date);
      } else if (unit.startsWith('час')) {
        date.setHours(date.getHours() + amount);
        dueTime = localISOTime(date);
      } else {
        date.setDate(date.getDate() + amount);
      }
      dueDate = localISODate(date);
      phrases.push(relative[0]);
      rest = rest.replace(relative[0], ' ');
    }
  }

  if (!dueDate) {
    const monthDate = rest.match(new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2})\\s+(${monthPattern})(?![\\p{L}\\p{N}])`, 'u'));
    if (monthDate) {
      const day = Number(monthDate[1]);
      const month = MONTHS.indexOf(monthDate[2]!);
      const today = localISODate(now);
      let year = now.getFullYear();
      let value = new Date(year, month, day);
      if (value.getMonth() !== month || value.getDate() !== day) {
        phrases.push(monthDate[0]);
      } else {
        if (localISODate(value) < today) {
          year += 1;
          value = new Date(year, month, day);
        }
        dueDate = localISODate(value);
        phrases.push(monthDate[0]);
      }
      rest = rest.replace(monthDate[0], ' ');
    }
  }

  if (!dueDate) {
    const relativeDay = rest.match(/(?<![\p{L}\p{N}])(послезавтра|завтра|сегодня)(?![\p{L}\p{N}])/u);
    if (relativeDay) {
      dueDate = addDays(localISODate(now), relativeDay[1] === 'послезавтра' ? 2 : relativeDay[1] === 'завтра' ? 1 : 0);
      phrases.push(relativeDay[0]);
      rest = rest.replace(relativeDay[0], ' ');
    }
  }

  if (!dueDate) {
    const weekdayPhrase = rest.match(/(?:(?:в|на)\s+)?(понедельник[\p{L}]*|вторник[\p{L}]*|сред[\p{L}]*|четверг[\p{L}]*|пятниц[\p{L}]*|суббот[\p{L}]*|воскресень[\p{L}]*)/u);
    if (weekdayPhrase) {
      const standalone = rest.trim() === weekdayPhrase[1];
      const hasPreposition = /^(?:в|на)\s/u.test(weekdayPhrase[0]);
      const weekday = hasPreposition || standalone ? weekdayNumber(weekdayPhrase[1]!) : null;
      if (weekday) {
        dueDate = nextWeekday(now, weekday);
        phrases.push(weekdayPhrase[0]);
        rest = rest.replace(weekdayPhrase[0], ' ');
      }
    }
  }

  const timePhrase = rest.match(/(?<![\p{L}\p{N}])(?:в|к)\s*(\d{1,2}):([0-5]\d)(?!\d)/u);
  if (timePhrase && Number(timePhrase[1]) <= 23) {
    dueTime = `${String(Number(timePhrase[1])).padStart(2, '0')}:${timePhrase[2]}`;
    if (!dueDate) {
      dueDate = localISODate(now);
      if (dueTime < localISOTime(now)) dueDate = addDays(dueDate, 1);
    }
    phrases.push(timePhrase[0]);
  }
  return parsedSchedule(dueDate, dueTime, phrases);
}

const DAILY = /(?<![\p{L}\p{N}])(?:каждый\s+день|каждые\s+дни|ежедневно)(?![\p{L}\p{N}])/gu;
const DAILY_INTERVAL = /(?<![\p{L}\p{N}])каждые\s+(\d{1,3})\s+дн[\p{L}]*(?![\p{L}\p{N}])/gu;
const WEEKLY_INTERVAL = /(?<![\p{L}\p{N}])каждые\s+(\d{1,3})\s+недел[\p{L}]*(?![\p{L}\p{N}])/gu;
const MONTHLY_INTERVAL = /(?<![\p{L}\p{N}])каждые\s+(\d{1,3})\s+месяц[\p{L}]*(?![\p{L}\p{N}])/gu;
const WEEKDAY_TOKEN = /понедельник[\p{L}]*|вторник[\p{L}]*|сред[\p{L}]*|четверг[\p{L}]*|пятниц[\p{L}]*|суббот[\p{L}]*|воскресень[\p{L}]*/gu;
const WEEKDAY_PATTERN = '(?:понедельник[\\p{L}]*|вторник[\\p{L}]*|сред[\\p{L}]*|четверг[\\p{L}]*|пятниц[\\p{L}]*|суббот[\\p{L}]*|воскресень[\\p{L}]*)';
const WEEKLY_DAYS = new RegExp(`(?<![\\p{L}\\p{N}])по\\s+${WEEKDAY_PATTERN}(?:(?:\\s+и\\s+|,\\s*)${WEEKDAY_PATTERN})*`, 'gu');

export interface ParsedRecurrence {
  recurrence: RecurrenceInput | null;
  phrases: string[];
}

export function parseRecurrence(text: string, startDate: string | null, now = new Date()): ParsedRecurrence {
  const normalized = normalizeCommand(text);
  let recurrence: RecurrenceInput | null = null;
  const phrases: string[] = [];
  const weeklyDayPhrases = [...normalized.matchAll(WEEKLY_DAYS)].map((match) => match[0]);
  const dayValues = weeklyDayPhrases.flatMap((phrase) =>
    [...phrase.matchAll(WEEKDAY_TOKEN)].map((match) => weekdayNumber(match[0])).filter((day): day is number => day !== null),
  );
  const uniqueDays = [...new Set(dayValues)].sort((a, b) => a - b);

  const dailyInterval = DAILY_INTERVAL.exec(normalized);
  DAILY_INTERVAL.lastIndex = 0;
  if (dailyInterval) {
    recurrence = { frequency: 'daily', daysOfWeek: [], interval: Number(dailyInterval[1]), endType: 'never', endDate: null, count: null };
    phrases.push(dailyInterval[0]);
  } else if (DAILY.test(normalized)) {
    DAILY.lastIndex = 0;
    recurrence = { frequency: 'daily', daysOfWeek: [], interval: 1, endType: 'never', endDate: null, count: null };
    phrases.push(...[...normalized.matchAll(DAILY)].map((match) => match[0]));
    DAILY.lastIndex = 0;
  } else {
    DAILY.lastIndex = 0;
  }

  if (!recurrence) {
    const weeklyInterval = WEEKLY_INTERVAL.exec(normalized);
    WEEKLY_INTERVAL.lastIndex = 0;
    const weekly = /(?<![\p{L}\p{N}])(?:каждую\s+неделю|еженедельно)(?![\p{L}\p{N}])/u.exec(normalized);
    if (weeklyDayPhrases.length || weeklyInterval || weekly) {
      const day = startDate ? ((dateObject(startDate).getDay() + 6) % 7) + 1 : ((now.getDay() + 6) % 7) + 1;
      recurrence = {
        frequency: 'weekly',
        daysOfWeek: uniqueDays.length ? uniqueDays : [day],
        interval: weeklyInterval ? Number(weeklyInterval[1]) : 1,
        endType: 'never', endDate: null, count: null,
      };
      phrases.push(...weeklyDayPhrases);
      if (weeklyInterval) phrases.push(weeklyInterval[0]);
      if (weekly) phrases.push(weekly[0]);
    }
  }

  if (!recurrence) {
    const monthlyInterval = MONTHLY_INTERVAL.exec(normalized);
    MONTHLY_INTERVAL.lastIndex = 0;
    const monthly = /(?<![\p{L}\p{N}])(?:каждый\s+месяц|ежемесячно)(?![\p{L}\p{N}])/u.exec(normalized);
    if (monthlyInterval || monthly) {
      recurrence = {
        frequency: 'monthly', daysOfWeek: [], interval: monthlyInterval ? Number(monthlyInterval[1]) : 1,
        endType: 'never', endDate: null, count: null,
      };
      if (monthlyInterval) phrases.push(monthlyInterval[0]);
      if (monthly) phrases.push(monthly[0]);
    }
  }

  return { recurrence, phrases };
}

function normalizedPriority(value: string | undefined): Priority {
  if (value?.startsWith('высок')) return 'high';
  if (value?.startsWith('низк')) return 'low';
  return 'medium';
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removePhrase(source: string, phrase: string): string {
  const pattern = phrase.split(/\s+/).map((word) =>
    [...word].map((char) => char === 'е' ? '[её]' : escapeRegex(char)).join(''),
  ).join('\\s+');
  return source.replace(new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu'), ' ');
}

function cleanTitle(source: string): string {
  return source
    .replace(/[«»"'“”]/g, ' ')
    .replace(/^[\s,.;:—–-]+|[\s,.;:—–-]+$/g, '')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/[,.;]\s*[,.;]+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function commandPrefix(text: string): string {
  return text.replace(/^\s*(?:(?:добавь|создай)\s+(?:новую\s+)?задачу|напомни(?:\s+мне)?)\s*[:—-]?\s*/iu, '');
}

function addTask(text: string, now: Date): Command {
  let title = commandPrefix(text);
  const normalized = normalizeCommand(title);
  const schedule = parseSchedule(normalized, now);
  const recurrence = parseRecurrence(normalized, schedule.dueDate, now);
  const category = normalized.match(/(?<![\p{L}\p{N}])категория\s+([\p{L}\p{M}-]+)/u);
  const priority = normalized.match(/(?<![\p{L}\p{N}])(?:высок[\p{L}]*|средн[\p{L}]*|низк[\p{L}]*)\s+приоритет|(?<![\p{L}\p{N}])приоритет\s+(?:высок[\p{L}]*|средн[\p{L}]*|низк[\p{L}]*)/u);
  const priorityWord = priority?.[0].match(/высок\w*|средн\w*|низк\w*/u)?.[0];

  for (const phrase of [...recurrence.phrases, ...schedule.phrases]) title = removePhrase(title, phrase);
  if (category) title = removePhrase(title, category[0]);
  if (priority) title = removePhrase(title, priority[0]);
  return {
    type: 'addTask',
    title: cleanTitle(title),
    schedule: { dueDate: schedule.dueDate, dueTime: schedule.dueTime },
    priority: normalizedPriority(priorityWord),
    categoryName: category?.[1] ?? null,
    recurrence: recurrence.recurrence,
  };
}

function stripTaskPrefix(text: string): string {
  return cleanTitle(text.replace(/^\s*(?:задачу|задача)\s+/iu, ''));
}

function scheduleSplit(text: string, now: Date): { query: string; schedule: ParsedSchedule } | null {
  const positions = [...text.matchAll(/\s+на\s+/giu)];
  for (const match of positions.reverse()) {
    const index = match.index ?? -1;
    if (index < 0) continue;
    const query = stripTaskPrefix(text.slice(0, index));
    const scheduleText = text.slice(index + match[0].length);
    const schedule = parseSchedule(scheduleText, now);
    if (query && schedule.dueDate) return { query, schedule };
  }
  return null;
}

function splitRename(text: string): { query: string; title: string } | null {
  const rest = text.replace(/^\s*переименуй\s+(?:задачу\s+)?/iu, '');
  const matches = [...rest.matchAll(/\s+в\s+/giu)];
  const delimiter = matches.at(-1);
  if (!delimiter || delimiter.index === undefined) return null;
  const query = stripTaskPrefix(rest.slice(0, delimiter.index));
  const title = cleanTitle(rest.slice(delimiter.index + delimiter[0].length));
  return query && title ? { query, title } : null;
}

const PRIORITIES: Array<{ pattern: RegExp; priority: Priority }> = [
  { pattern: /высок[\p{L}]*/u, priority: 'high' },
  { pattern: /средн[\p{L}]*/u, priority: 'medium' },
  { pattern: /низк[\p{L}]*/u, priority: 'low' },
];

function parseMutation(text: string, now: Date): Mutation | null {
  const normalized = normalizeCommand(text);
  const deleteMatch = normalized.match(/^(?:удали|убери)\s+(?:задачу\s+)?(.+)$/u);
  if (deleteMatch) return { type: 'delete', query: cleanTitle(deleteMatch[1]!) };

  const renameMatch = normalized.match(/^переименуй\s+.+$/u);
  if (renameMatch) {
    const split = splitRename(text);
    if (split) return { type: 'rename', ...split };
  }

  const priorityMatch = normalized.match(/^(?:поставь|установи|измени)\s+(высок[\p{L}]*|средн[\p{L}]*|низк[\p{L}]*)\s+приоритет\s+(?:задаче\s+)?(.+)$/u);
  if (priorityMatch) {
    return {
      type: 'priority',
      priority: PRIORITIES.find((item) => item.pattern.test(priorityMatch[1]!))!.priority,
      query: cleanTitle(priorityMatch[2]!),
    };
  }

  const rescheduleMatch = normalized.match(/^перенеси\s+(.+)$/u);
  if (rescheduleMatch) {
    const split = scheduleSplit(text.replace(/^\s*перенеси\s+/iu, ''), now);
    if (split) return { type: 'reschedule', query: split.query, schedule: split.schedule };
  }

  const completeMatch = normalized.match(/^(?:отметь|пометь)\s+(?:задачу\s+)?(?:выполненной?\s+)?(.+)$/u);
  if (completeMatch) return { type: 'complete', query: cleanTitle(completeMatch[1]!) };
  const completedMatch = normalized.match(/^выполнено\s+(.+)$/u);
  if (completedMatch) return { type: 'complete', query: cleanTitle(completedMatch[1]!) };
  return null;
}

export function parseCommand(text: string, now = new Date()): Command {
  const normalized = normalizeCommand(text);
  if (!normalized) return { type: 'unknown', original: text };
  if (/^(?:помощь|что ты умеешь|справка)[!.?]*$/u.test(normalized)) return { type: 'help' };
  if (/^(?:да|подтверждаю|подтвердить|удаляй)[!.?]*$/u.test(normalized)) return { type: 'confirm' };
  if (/^(?:нет|не надо|отмена|отмени)[!.?]*$/u.test(normalized)) return { type: 'cancel' };
  const selection = normalized.match(/^(\d{1,2})[.)]?$/u);
  if (selection) return { type: 'selectTask', index: Number(selection[1]) };

  if (/(?<![\p{L}\p{N}])(?:просроченн[\p{L}]*|опоздавш[\p{L}]*)(?![\p{L}\p{N}])/u.test(normalized) && /^(?:покажи|что|список)(?:\s|$)/u.test(normalized)) {
    return { type: 'showTasks', view: 'overdue' };
  }
  if (/^(?:что у меня|как мне)\s+сегодня\s+с\s+нагрузкой[?!.]*$/u.test(normalized)) return { type: 'workload' };
  if (/^(?:что|покажи|список|задачи)(?:\s|$).*завтра/u.test(normalized)) return { type: 'showTasks', view: 'tomorrow' };
  if (/^(?:что|покажи|список|задачи)(?:\s|$).*сегодня/u.test(normalized)) return { type: 'showTasks', view: 'today' };
  const mood = normalized.match(/^настроение\s+([1-5])\s+стресс\s+([1-5])(?:\s+(.+))?$/u);
  if (mood) {
    return { type: 'saveMood', mood: Number(mood[1]) as 1 | 2 | 3 | 4 | 5, stress: Number(mood[2]) as 1 | 2 | 3 | 4 | 5, note: mood[3] ?? '' };
  }
  const search = normalized.match(/^(?:найди|найти|поиск)\s+(.+)$/u);
  if (search) return { type: 'showTasks', view: 'search', query: cleanTitle(search[1]!) };

  const mutation = parseMutation(text, now);
  if (mutation) return { type: 'mutation', mutation };

  if (/^(?:добавь|создай)\s+(?:новую\s+)?задачу(?:\s|:|$)/u.test(normalized) || /^напомни(?:\s+мне)?(?:\s|$)/u.test(normalized)) {
    return addTask(text, now);
  }
  return { type: 'unknown', original: text };
}
