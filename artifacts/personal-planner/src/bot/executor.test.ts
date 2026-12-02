import { describe, expect, it, vi } from 'vitest';
import type { Category, MoodEntry, Task } from '../domain/models';
import type { TaskInput } from '../domain/planning';
import { executeCommand, type BotRepository } from './executor';
import { parseCommand } from './parser';

const now = new Date(2026, 11, 2, 10, 30, 0);

function makeTask(id: string, title: string, dueDate: string | null = '2026-12-02', status: Task['status'] = 'new'): Task {
  return {
    id, title, description: '', dueDate, dueTime: '12:00', priority: 'medium', categoryId: null,
    status, projectId: null, recurrenceId: null, completedAt: null, createdAt: '2026-12-01T09:00:00+03:00',
  };
}

function harness(seed: Task[] = []) {
  const tasks = [...seed];
  const categories: Category[] = [{ id: 'home', name: 'Дом', color: '#008866' }];
  const messages: string[] = [];
  const moodEntries: MoodEntry[] = [];
  const taskRepo = {
    list: vi.fn(async () => [...tasks]),
    add: vi.fn(async (input: TaskInput, recurrence?: unknown) => {
      const task: Task = {
        ...input, id: `task-${tasks.length + 1}`, recurrenceId: recurrence ? 'series-1' : null,
        completedAt: null, createdAt: '2026-12-02T10:30:00+03:00',
      };
      tasks.push(task);
      return task;
    }),
    edit: vi.fn(async (id: string, input: TaskInput) => {
      const index = tasks.findIndex((task) => task.id === id);
      if (index < 0) throw new Error('Задача уже удалена.');
      const updated = { ...tasks[index]!, ...input };
      tasks[index] = updated;
      return updated;
    }),
    toggleDone: vi.fn(async (id: string) => {
      const task = tasks.find((item) => item.id === id);
      if (!task) throw new Error('Задача уже удалена.');
      task.status = task.status === 'done' ? 'new' : 'done';
      return task;
    }),
    remove: vi.fn(async (id: string) => {
      const index = tasks.findIndex((task) => task.id === id);
      if (index >= 0) tasks.splice(index, 1);
    }),
  };
  const repo: BotRepository = {
    tasks: taskRepo,
    categories: { list: vi.fn(async () => categories) },
    moodEntries: { save: vi.fn(async (entry: MoodEntry) => { moodEntries.push(entry); return entry; }) },
  };
  return { repo, tasks, categories, messages, moodEntries, taskRepo };
}

async function run(text: string, repo: BotRepository, pending: Parameters<typeof executeCommand>[2] = null) {
  return executeCommand(parseCommand(text, now), repo, pending, now);
}

describe('исполнитель команд чат-бота', () => {
  it('возвращает заданный ответ на неизвестный текст', async () => {
    const { repo } = harness();
    expect((await run('привет', repo)).reply).toBe('Я Вас не понял. Напишите «помощь», чтобы увидеть команды');
  });
  it('показывает список команд помощи', async () => {
    const { repo } = harness();
    expect((await run('помощь', repo)).reply).toContain('Добавить:');
  });
  it('создаёт задачу без срока', async () => {
    const { repo, taskRepo, tasks } = harness();
    const result = await run('добавь задачу Купить хлеб', repo);
    expect(result.reply).toContain('Добавил задачу «Купить хлеб»');
    expect(tasks[0]?.dueDate).toBeNull();
    expect(taskRepo.add).toHaveBeenCalledOnce();
  });
  it('создаёт задачу с категорией и приоритетом', async () => {
    const { repo, tasks } = harness();
    await run('добавь задачу Пропылесосить завтра категория Дом высокий приоритет', repo);
    expect(tasks[0]).toMatchObject({ title: 'Пропылесосить', dueDate: '2026-12-03', categoryId: 'home', priority: 'high' });
  });
  it('не создаёт задачу при неизвестной категории', async () => {
    const { repo, taskRepo, tasks } = harness();
    const result = await run('добавь задачу Позвонить категория Офис', repo);
    expect(result.reply).toContain('Не нашёл категорию');
    expect(taskRepo.add).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(0);
  });
  it('создаёт повторяющуюся задачу с датой начала по умолчанию', async () => {
    const { repo, tasks, taskRepo } = harness();
    await run('напомни пить воду каждый день', repo);
    expect(tasks[0]?.dueDate).toBe('2026-12-02');
    expect(taskRepo.add).toHaveBeenCalledWith(expect.objectContaining({ title: 'пить воду', dueDate: '2026-12-02' }), expect.objectContaining({ frequency: 'daily' }));
  });
  it('показывает задачи на сегодня', async () => {
    const { repo } = harness([makeTask('1', 'Сегодня'), makeTask('2', 'Завтра', '2026-12-03')]);
    expect((await run('что у меня на сегодня', repo)).reply).toContain('1. Сегодня');
    expect((await run('что у меня на сегодня', repo)).reply).not.toContain('Завтра');
  });
  it('показывает задачи на завтра', async () => {
    const { repo } = harness([makeTask('1', 'Завтра', '2026-12-03')]);
    expect((await run('задачи на завтра', repo)).reply).toContain('Завтра');
  });
  it('исключает выполненные из списка просроченных', async () => {
    const { repo } = harness([
      makeTask('1', 'Просрочено', '2026-12-01'),
      makeTask('2', 'Готово', '2026-12-01', 'done'),
    ]);
    const reply = (await run('покажи просроченные задачи', repo)).reply;
    expect(reply).toContain('Просрочено');
    expect(reply).not.toContain('Готово');
  });
  it('ищет по названию и описанию без учёта регистра', async () => {
    const task = { ...makeTask('1', 'Документы'), description: 'Проверить паспорт' };
    const { repo } = harness([task]);
    expect((await run('найди паспорт', repo)).reply).toContain('Документы');
  });
  it('просит подтверждение перед удалением единственной задачи', async () => {
    const { repo } = harness([makeTask('1', 'Позвонить')]);
    const result = await run('удали задачу Позвонить', repo);
    expect(result.pending).toMatchObject({ type: 'confirmDelete', task: { id: '1' } });
    expect(result.reply).toContain('Ответьте «да» или «нет»');
  });
  it('удаляет только после подтверждения', async () => {
    const { repo, taskRepo, tasks } = harness([makeTask('1', 'Позвонить')]);
    const first = await run('удали задачу Позвонить', repo);
    const result = await run('да', repo, first.pending);
    expect(result.reply).toContain('Удалил задачу');
    expect(taskRepo.remove).toHaveBeenCalledWith('1');
    expect(tasks).toHaveLength(0);
  });
  it('оставляет задачу при отмене удаления', async () => {
    const { repo, taskRepo, tasks } = harness([makeTask('1', 'Позвонить')]);
    const first = await run('удали задачу Позвонить', repo);
    const result = await run('нет', repo, first.pending);
    expect(result.reply).toContain('Не удалял');
    expect(taskRepo.remove).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(1);
  });
  it('просит выбрать совпадение, а затем подтвердить удаление', async () => {
    const { repo, tasks } = harness([makeTask('1', 'Позвонить маме'), makeTask('2', 'Позвонить врачу')]);
    const first = await run('удали Позвонить', repo);
    expect(first.pending?.type).toBe('chooseTask');
    const selected = await run('1', repo, first.pending);
    expect(selected.pending).toMatchObject({ type: 'confirmDelete', task: { id: '2' } });
    await run('да', repo, selected.pending);
    expect(tasks.map((task) => task.id)).toEqual(['1']);
  });
  it('не теряет выбор при неверном номере', async () => {
    const { repo } = harness([makeTask('1', 'Позвонить маме'), makeTask('2', 'Позвонить врачу')]);
    const first = await run('удали Позвонить', repo);
    const result = await run('9', repo, first.pending);
    expect(result.pending?.type).toBe('chooseTask');
    expect(result.reply).toContain('от 1 до 2');
  });
  it('позволяет переименовать задачу', async () => {
    const { repo, tasks } = harness([makeTask('1', 'Позвонить')]);
    await run('переименуй Позвонить в Позвонить врачу', repo);
    expect(tasks[0]?.title).toBe('Позвонить врачу');
  });
  it('изменяет приоритет задачи', async () => {
    const { repo, tasks } = harness([makeTask('1', 'Позвонить')]);
    await run('поставь высокий приоритет задаче Позвонить', repo);
    expect(tasks[0]?.priority).toBe('high');
  });
  it('переносит задачу и сохраняет исходное время при отсутствии нового', async () => {
    const { repo, tasks } = harness([makeTask('1', 'Позвонить')]);
    await run('перенеси Позвонить на завтра', repo);
    expect(tasks[0]).toMatchObject({ dueDate: '2026-12-03', dueTime: '12:00' });
  });
  it('отмечает задачу выполненной', async () => {
    const { repo, tasks } = harness([makeTask('1', 'Позвонить')]);
    await run('отметь выполненной Позвонить', repo);
    expect(tasks[0]?.status).toBe('done');
  });
  it('не переключает уже выполненную задачу обратно', async () => {
    const { repo, taskRepo } = harness([makeTask('1', 'Позвонить', '2026-12-02', 'done')]);
    expect((await run('выполнено Позвонить', repo)).reply).toContain('уже выполнена');
    expect(taskRepo.toggleDone).not.toHaveBeenCalled();
  });
  it('сохраняет настроение и стресс на локальную дату', async () => {
    const { repo, moodEntries } = harness();
    await run('настроение 4 стресс 2 хороший день', repo);
    expect(moodEntries).toEqual([{ date: '2026-12-02', mood: 4, stress: 2, note: 'хороший день' }]);
  });
  it('показывает краткий подсчёт дневной нагрузки', async () => {
    const { repo } = harness([
      makeTask('1', 'Открытая'), makeTask('2', 'Готово', '2026-12-02', 'done'),
    ]);
    const reply = (await run('как мне сегодня с нагрузкой', repo)).reply;
    expect(reply).toContain('2 задач');
    expect(reply).toContain('1 ещё предстоит');
  });
  it('возвращает сообщение об ошибке repository без аварийного отказа чата', async () => {
    const { repo, taskRepo } = harness([makeTask('1', 'Позвонить')]);
    taskRepo.toggleDone = vi.fn(async () => { throw new Error('Хранилище недоступно'); });
    const result = await run('отметь выполненной Позвонить', repo);
    expect(result.reply).toContain('Не удалось выполнить команду: Хранилище недоступно');
  });
  it('не просит подтверждать выбор задачи без активного списка', async () => {
    const { repo } = harness();
    expect((await run('2', repo)).reply).toBe('Сначала выберите задачу из списка.');
  });
  it('показывает ошибку при ответе не да/нет для удаления', async () => {
    const { repo } = harness([makeTask('1', 'Позвонить')]);
    const first = await run('удали Позвонить', repo);
    expect((await run('может быть', repo, first.pending)).reply).toContain('Ответьте «да»');
  });
});
