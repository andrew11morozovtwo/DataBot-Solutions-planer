import { describe, expect, it } from 'vitest';
import { normalizeCommand, parseCommand, parseRecurrence, parseSchedule } from './parser';

const now = new Date(2026, 11, 2, 10, 30, 0);

describe('нормализация сообщений', () => {
  it.each([
    ['  ПРИВЕТ  ', 'привет'],
    ['Ёлка   Важна', 'елка важна'],
    ['  добавь\n\tзадачу   ', 'добавь задачу'],
    ['', ''],
  ])('нормализует %j', (input, expected) => {
    expect(normalizeCommand(input)).toBe(expected);
  });
});

describe('помощь, подтверждение и выбор', () => {
  it.each([
    ['помощь', 'help'],
    ['ЧТО ТЫ УМЕЕШЬ?', 'help'],
    ['справка', 'help'],
    ['да', 'confirm'],
    ['ПОДТВЕРЖДАЮ!', 'confirm'],
    ['удаляй', 'confirm'],
    ['нет', 'cancel'],
    ['не надо', 'cancel'],
    ['отмени', 'cancel'],
    ['1', 'selectTask'],
    ['12.', 'selectTask'],
  ])('распознаёт %s', (text, type) => {
    expect(parseCommand(text, now).type).toBe(type);
  });
});

describe('добавление задач', () => {
  it.each([
    ['добавь задачу Позвонить маме', 'Позвонить маме'],
    ['создай задачу: Купить молоко', 'Купить молоко'],
    ['создай новую задачу Прочитать книгу', 'Прочитать книгу'],
    ['напомни мне Проверить почту', 'Проверить почту'],
    ['напомни Забрать посылку', 'Забрать посылку'],
    ['добавь задачу Купить хлеб завтра', 'Купить хлеб'],
    ['добавь задачу Врач в 18:30', 'Врач'],
    ['добавь задачу Купить подарок высокий приоритет', 'Купить подарок'],
    ['добавь задачу Уборка категория Дом', 'Уборка'],
    ['добавь задачу Пить воду каждый день', 'Пить воду'],
    ['Добавь задачу Позвонить завтра в 10:30 категория Работа высокий приоритет', 'Позвонить'],
  ])('выделяет название из «%s»', (text, title) => {
    const command = parseCommand(text, now);
    expect(command.type).toBe('addTask');
    if (command.type === 'addTask') expect(command.title).toBe(title);
  });
  it('извлекает категорию и высокий приоритет', () => {
    const command = parseCommand('добавь задачу Позвонить категория Работа высокий приоритет', now);
    expect(command).toMatchObject({ type: 'addTask', categoryName: 'работа', priority: 'high' });
  });
  it('по умолчанию выбирает средний приоритет', () => {
    expect(parseCommand('добавь задачу Позвонить', now)).toMatchObject({ type: 'addTask', priority: 'medium' });
  });
  it('распознаёт низкий приоритет', () => {
    expect(parseCommand('добавь задачу Уборка низкий приоритет', now)).toMatchObject({ type: 'addTask', priority: 'low' });
  });
});

describe('даты и время', () => {
  it.each([
    ['сегодня', '2026-12-02'],
    ['завтра', '2026-12-03'],
    ['послезавтра', '2026-12-04'],
    ['в понедельник', '2026-12-07'],
    ['на воскресенье', '2026-12-06'],
    ['2 декабря', '2026-12-02'],
    ['15 декабря', '2026-12-15'],
    ['1 января', '2027-01-01'],
    ['через 2 дня', '2026-12-04'],
    ['через 15 минут', '2026-12-02'],
    ['через 3 часа', '2026-12-02'],
  ])('разбирает дату «%s»', (phrase, dueDate) => {
    expect(parseSchedule(phrase, now).dueDate).toBe(dueDate);
  });
  it.each([
    ['в 18:30', '18:30', '2026-12-02'],
    ['к 9:05', '09:05', '2026-12-03'],
    ['через 15 минут', '10:45', '2026-12-02'],
    ['через 3 часа', '13:30', '2026-12-02'],
    ['завтра в 08:15', '08:15', '2026-12-03'],
  ])('извлекает срок из «%s»', (phrase, dueTime, dueDate) => {
    expect(parseSchedule(phrase, now)).toMatchObject({ dueDate, dueTime });
  });
});

describe('повторения', () => {
  it.each([
    ['каждый день', 'daily', 1, []],
    ['ежедневно', 'daily', 1, []],
    ['каждые 3 дня', 'daily', 3, []],
    ['каждую неделю', 'weekly', 1, [3]],
    ['еженедельно', 'weekly', 1, [3]],
    ['по понедельникам', 'weekly', 1, [1]],
    ['по понедельникам и пятницам', 'weekly', 1, [1, 5]],
    ['каждые 2 недели по вторникам', 'weekly', 2, [2]],
    ['каждый месяц', 'monthly', 1, []],
    ['ежемесячно', 'monthly', 1, []],
    ['каждые 2 месяца', 'monthly', 2, []],
  ])('разбирает правило «%s»', (text, frequency, interval, daysOfWeek) => {
    const result = parseRecurrence(text, null, now);
    expect(result.recurrence).toMatchObject({ frequency, interval, daysOfWeek });
  });
});

describe('изменение задач', () => {
  it.each([
    ['удали задачу Купить молоко', 'delete'],
    ['убери Позвонить маме', 'delete'],
    ['отметь выполненной Купить молоко', 'complete'],
    ['пометь задачу выполненной Проверить почту', 'complete'],
    ['выполнено Позвонить', 'complete'],
  ])('распознаёт «%s»', (text, type) => {
    const command = parseCommand(text, now);
    expect(command).toMatchObject({ type: 'mutation', mutation: { type } });
  });
  it('разбирает переименование', () => {
    expect(parseCommand('переименуй задачу Купить хлеб в Купить зерновой хлеб', now))
      .toMatchObject({ type: 'mutation', mutation: { type: 'rename', query: 'Купить хлеб', title: 'Купить зерновой хлеб' } });
  });
  it.each([
    ['поставь высокий приоритет задаче Купить хлеб', 'high'],
    ['установи средний приоритет Позвонить', 'medium'],
    ['измени низкий приоритет задаче Уборка', 'low'],
  ])('меняет приоритет через «%s»', (text, priority) => {
    expect(parseCommand(text, now)).toMatchObject({ type: 'mutation', mutation: { type: 'priority', priority } });
  });
  it('разбирает перенос на завтра с сохранением времени, если оно уже есть', () => {
    expect(parseCommand('перенеси Позвонить врачу на завтра в 16:00', now))
      .toMatchObject({ type: 'mutation', mutation: { type: 'reschedule', query: 'Позвонить врачу', schedule: { dueDate: '2026-12-03', dueTime: '16:00' } } });
  });
  it('разбирает перенос на день недели', () => {
    expect(parseCommand('перенеси Позвонить на пятницу', now))
      .toMatchObject({ type: 'mutation', mutation: { type: 'reschedule', query: 'Позвонить', schedule: { dueDate: '2026-12-04' } } });
  });
});

describe('списки, поиск, состояние и нагрузка', () => {
  it.each([
    ['что у меня на сегодня', 'today'],
    ['покажи задачи на сегодня', 'today'],
    ['что у меня на завтра', 'tomorrow'],
    ['задачи на завтра', 'tomorrow'],
    ['покажи просроченные задачи', 'overdue'],
    ['список опоздавших дел', 'overdue'],
    ['найди Позвонить', 'search'],
    ['поиск Купить хлеб', 'search'],
  ])('распознаёт запрос «%s»', (text, view) => {
    expect(parseCommand(text, now)).toMatchObject({ type: 'showTasks', view });
  });
  it.each([
    ['настроение 4 стресс 2', 4, 2, ''],
    ['настроение 1 стресс 5 усталость', 1, 5, 'усталость'],
    ['НАСТРОЕНИЕ 3 СТРЕСС 4 заметка', 3, 4, 'заметка'],
  ])('сохраняет оценку «%s»', (text, mood, stress, note) => {
    expect(parseCommand(text, now)).toMatchObject({ type: 'saveMood', mood, stress, note });
  });
  it.each([
    ['как мне сегодня с нагрузкой', 'workload'],
    ['что у меня сегодня с нагрузкой?', 'workload'],
  ])('распознаёт оценку нагрузки «%s»', (text, type) => {
    expect(parseCommand(text, now).type).toBe(type);
  });
});

describe('неизвестные команды', () => {
  it.each([
    'привет',
    'удоли задачу молоко',
    'покажи задачки',
    'сделай мне хорошо',
    'перенеси встречу когда-нибудь',
    'настроение 6 стресс 2',
    'настроение 3 стресс 0',
    '!!!',
    '123 abc',
  ])('не угадывает незнакомую команду «%s»', (text) => {
    expect(parseCommand(text, now)).toMatchObject({ type: 'unknown', original: text });
  });
});
