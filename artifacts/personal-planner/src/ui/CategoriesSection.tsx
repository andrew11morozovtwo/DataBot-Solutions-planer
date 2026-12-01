import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Tag, AlertTriangle } from 'lucide-react';
import { repository } from '@/db/repository';
import type { Category } from '@/domain/models';
import { ConfirmDialog } from './ConfirmDialog';
import { ListSkeleton, LoadError } from './Common';
import { usePlannerData } from './usePlannerData';
import { errMsg, newId } from './format';

const PALETTE = ['#1f7a63', '#326a9e', '#b3403d', '#c58a1c', '#7a5aa6', '#2f8f9d'];

function CategoryRow({ cat, onDelete, reload }: { cat: Category; onDelete: () => void; reload: () => Promise<void> }) {
  const [name, setName] = useState(cat.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: Category) => {
    if (pending) return;
    if (next.name === cat.name && next.color === cat.color) return;
    setPending(true);
    setError(null);
    try {
      await repository.categories.save(next);
      await reload();
    } catch (e) {
      setError(errMsg(e));
      setName(cat.name);
    } finally {
      setPending(false);
    }
  };

  return (
    <li className="catrow" data-testid={`row-category-${cat.id}`}>
      <input type="color" className="swatch" value={cat.color} aria-label={`Цвет категории ${cat.name}`} disabled={pending}
        onChange={(e) => void save({ ...cat, color: e.target.value })} data-testid={`input-category-color-${cat.id}`} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <input className="input" value={name} aria-label="Название категории" disabled={pending}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void save({ ...cat, name: name.trim() })}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setName(cat.name); }}
          data-testid={`input-category-name-${cat.id}`} />
        {error && <div style={{ color: 'var(--danger)', fontSize: 13, marginTop: 4 }} role="alert">{error}</div>}
      </div>
      <button type="button" className="icon-btn danger" onClick={onDelete} aria-label={`Удалить категорию ${cat.name}`} data-testid={`button-delete-category-${cat.id}`}>
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </li>
  );
}

export function CategoriesSection() {
  const { data, reload, retry } = usePlannerData();
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await repository.categories.create({ id: newId(), name: name.trim(), color });
      setName('');
      setColor(PALETTE[(PALETTE.indexOf(color) + 1) % PALETTE.length]);
      await reload();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setPending(false);
    }
  };

  const linked = deleting && data.kind === 'ready' ? data.tasks.filter((t) => t.categoryId === deleting.id).length : 0;

  return (
    <section className="card pad rise" style={{ animationDelay: '90ms', marginBottom: 16 }} aria-labelledby="cat-h">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <Tag size={20} color="var(--link)" aria-hidden="true" />
        <h2 id="cat-h" style={{ fontSize: 18, fontWeight: 700 }}>Категории</h2>
      </div>
      <p className="page-lead" style={{ marginTop: 4, fontSize: 14 }}>Цветные метки для задач: дом, работа, здоровье — как вам удобно.</p>

      <form onSubmit={create} style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        <input type="color" className="swatch" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Цвет новой категории" data-testid="input-new-category-color" />
        <input className="input" style={{ flex: '1 1 180px', width: 'auto' }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Новая категория" aria-label="Название новой категории" data-testid="input-new-category-name" />
        <button type="submit" className="btn btn-cta" disabled={pending} data-testid="button-add-category">
          <Plus size={16} aria-hidden="true" /> {pending ? 'Добавляем…' : 'Добавить'}
        </button>
      </form>
      {error && <div className="alert" role="alert" style={{ marginTop: 10 }} data-testid="text-category-error"><AlertTriangle size={16} aria-hidden="true" /> {error}</div>}

      <div style={{ marginTop: 14 }}>
        {data.kind === 'loading' && <ListSkeleton rows={2} />}
        {data.kind === 'error' && <LoadError message={data.message} onRetry={retry} />}
        {data.kind === 'ready' && data.categories.length === 0 && (
          <p style={{ color: 'var(--muted)', fontSize: 14, margin: 0 }} data-testid="empty-categories">Категорий пока нет.</p>
        )}
        {data.kind === 'ready' && data.categories.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {[...data.categories].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map((c) => (
              <CategoryRow key={`${c.id}-${c.name}`} cat={c} reload={reload} onDelete={() => setDeleting(c)} />
            ))}
          </ul>
        )}
      </div>

      {deleting && (
        <ConfirmDialog title="Удалить категорию?" confirmLabel="Удалить" onClose={() => setDeleting(null)}
          onConfirm={async () => { await repository.categories.remove(deleting.id); await reload(); }}>
          <p style={{ margin: 0 }}><b style={{ color: 'var(--text)' }}>{deleting.name}</b></p>
          <p style={{ margin: 0 }}>
            {linked > 0 ? `У ${linked} задач метка снимется, сами задачи останутся.` : 'Задачи не удалятся — у них просто пропадёт эта метка.'}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
