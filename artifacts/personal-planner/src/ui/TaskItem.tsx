import { Check, Clock, Pencil, Trash2, Repeat, FolderKanban, CalendarDays } from 'lucide-react';
import type { Category, Project, Task } from '@/domain/models';
import { PRIORITY, STATUS, shortDate } from './format';

export function TaskItem({
  task, category, project, today, showDate, busy, onToggle, onEdit, onDelete,
}: {
  task: Task;
  category?: Category;
  project?: Project;
  today: string;
  showDate?: boolean;
  busy?: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const done = task.status === 'done';
  const late = !done && !!task.dueDate && task.dueDate < today;
  return (
    <li className={`task ${done ? 'done' : ''}`} data-testid={`row-task-${task.id}`}>
      <button
        type="button"
        className="check"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Вернуть в работу: ${task.title}` : `Отметить выполненной: ${task.title}`}
        onClick={onToggle}
        disabled={busy}
        data-testid={`button-toggle-${task.id}`}
      >
        <Check size={15} strokeWidth={3} aria-hidden="true" />
      </button>
      <button type="button" className="body" onClick={onEdit} aria-label={`Открыть задачу: ${task.title}`} data-testid={`button-open-${task.id}`}>
        <div className="title" data-testid={`text-task-title-${task.id}`}>{task.title}</div>
        {task.description && <div className="desc">{task.description}</div>}
        <div className="meta">
          <span title={`Приоритет: ${PRIORITY[task.priority]}`}>
            <i className={`prio ${task.priority}`} aria-hidden="true" /> {PRIORITY[task.priority]}
          </span>
          {(showDate || late) && task.dueDate && (
            <span className={late ? 'chip late' : ''}><CalendarDays size={12} aria-hidden="true" /> {shortDate(task.dueDate)}</span>
          )}
          {task.dueTime && <span><Clock size={12} aria-hidden="true" /> {task.dueTime}</span>}
          {task.status !== 'new' && task.status !== 'done' && <span>{STATUS[task.status]}</span>}
          {category && <span className="chip"><i style={{ background: category.color }} aria-hidden="true" />{category.name}</span>}
          {project && <span><FolderKanban size={12} aria-hidden="true" /> {project.title}</span>}
          {task.recurrenceId && <span title="Повторяющаяся"><Repeat size={12} aria-hidden="true" /> повтор</span>}
        </div>
      </button>
      <div className="actions">
        <button type="button" className="icon-btn" onClick={onEdit} aria-label="Изменить" data-testid={`button-edit-${task.id}`}>
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn danger" onClick={onDelete} aria-label="Удалить" data-testid={`button-delete-${task.id}`}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
