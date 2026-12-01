import { useState } from 'react';
import { Search, SlidersHorizontal, X, AlertTriangle } from 'lucide-react';
import type { Category, Project, Task } from '@/domain/models';
import { emptyTaskFilters, type TaskFilters } from '@/domain/planning';
import { PRIORITY, STATUS } from './format';

export function FiltersBar({
  filters, onChange, categories, projects, saveError,
}: {
  filters: TaskFilters;
  onChange: (f: TaskFilters) => void;
  categories: Category[];
  projects: Project[];
  saveError: string | null;
}) {
  const active = (['status', 'priority', 'categoryId', 'projectId', 'from', 'to'] as const).filter((k) => filters[k]).length;
  const [open, setOpen] = useState(active > 0);
  const set = <K extends keyof TaskFilters>(k: K, v: TaskFilters[K]) => onChange({ ...filters, [k]: v });
  const any = active > 0 || filters.search !== '';

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Поиск по названию и описанию</span>
          <input
            className="input" type="search" placeholder="Найти задачу" value={filters.search}
            onChange={(e) => set('search', e.target.value)} data-testid="input-search"
          />
        </label>
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} aria-controls="filters-panel" onClick={() => setOpen((o) => !o)} data-testid="button-toggle-filters">
          <SlidersHorizontal size={15} aria-hidden="true" /> Фильтры {active > 0 && <span className="count">{active}</span>}
        </button>
        {any && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(emptyTaskFilters)} data-testid="button-clear-filters">
            <X size={15} aria-hidden="true" /> Сбросить
          </button>
        )}
      </div>
      {open && (
        <div id="filters-panel" className="card filters rise" role="group" aria-label="Фильтры задач">
          <label className="field"><span>Статус</span>
            <select className="select" value={filters.status} onChange={(e) => set('status', e.target.value as TaskFilters['status'])} data-testid="select-filter-status">
              <option value="">Любой</option>
              {(Object.keys(STATUS) as Task['status'][]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
            </select>
          </label>
          <label className="field"><span>Приоритет</span>
            <select className="select" value={filters.priority} onChange={(e) => set('priority', e.target.value as TaskFilters['priority'])} data-testid="select-filter-priority">
              <option value="">Любой</option>
              {(['high', 'medium', 'low'] as const).map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}
            </select>
          </label>
          <label className="field"><span>Категория</span>
            <select className="select" value={filters.categoryId} onChange={(e) => set('categoryId', e.target.value)} data-testid="select-filter-category">
              <option value="">Любая</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Проект</span>
            <select className="select" value={filters.projectId} onChange={(e) => set('projectId', e.target.value)} data-testid="select-filter-project">
              <option value="">Любой</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label className="field"><span>С даты</span>
            <input className="input" type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} data-testid="input-filter-from" />
          </label>
          <label className="field"><span>По дату</span>
            <input className="input" type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} data-testid="input-filter-to" />
          </label>
        </div>
      )}
      {saveError && (
        <div className="alert" role="status" style={{ marginBottom: 14 }} data-testid="text-filters-error">
          <AlertTriangle size={16} aria-hidden="true" /> Фильтры не сохранились: {saveError}
        </div>
      )}
    </>
  );
}
