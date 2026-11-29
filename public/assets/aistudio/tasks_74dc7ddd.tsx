import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Task } from '../lib/db';

const CATEGORIES: { key: Task['category']; label: string; emoji: string; color: string }[] = [
  { key: 'body',    label: 'Body',    emoji: '💪', color: '#f97316' },
  { key: 'mind',    label: 'Mind',    emoji: '🧠', color: '#3b82f6' },
  { key: 'craft',   label: 'Craft',   emoji: '🎯', color: '#a855f7' },
  { key: 'order',   label: 'Order',   emoji: '🧹', color: '#22c55e' },
  { key: 'reflect', label: 'Reflect', emoji: '🌙', color: '#eab308' },
];

type Filter = 'all' | 'active' | 'done';

export function Tasks() {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Task['category']>('craft');
  const [filter, setFilter] = useState<Filter>('all');

  const tasks = useLiveQuery(async () => {
    const all = await db.tasks.orderBy('createdAt').reverse().toArray();
    if (filter === 'active') return all.filter(t => !t.completed);
    if (filter === 'done') return all.filter(t => t.completed);
    return all;
  }, [filter]);

  const nextActive = useLiveQuery(async () => {
    return db.tasks.filter(t => !t.completed).first();
  }, []);

  const activeCount = useLiveQuery(
    () => db.tasks.filter(t => !t.completed).count(),
    []
  );

  const handleAdd = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    await db.tasks.add({
      title: trimmed,
      category,
      completed: false,
      createdAt: Date.now(),
    } as Task);
    setTitle('');
  };

  const handleToggle = async (task: Task) => {
    await db.tasks.update(task.id, {
      completed: !task.completed,
      completedAt: task.completed ? undefined : Date.now(),
    });
  };

  const handleDelete = async (id: number) => {
    await db.tasks.delete(id);
  };

  return (
    <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
      {/* Mascot speech bubble */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        background: '#1e293b', borderRadius: 20, padding: 14, marginBottom: 16,
      }}>
        <div style={{ fontSize: 36 }}>🌸</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>
            {nextActive
              ? `Next up: ${activeCount ?? 0} task${activeCount === 1 ? '' : 's'} left`
              : 'All clear ✨'}
          </div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>
            {nextActive ? nextActive.title : 'Take a breath — nothing pending.'}
          </div>
        </div>
      </div>

      {/* Add task */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
          placeholder="What needs to happen?"
          style={{
            flex: 1, padding: 12, borderRadius: 12,
            background: '#1e293b', color: '#fff',
            border: '1px solid #334155', fontSize: 14,
          }}
        />
        <button
          onClick={handleAdd}
          style={{
            background: '#22c55e', color: '#0f0f1a',
            borderRadius: 12, padding: '0 16px',
            fontWeight: 700, fontSize: 14,
          }}
        >
          Add
        </button>
      </div>

      {/* Category picker */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {CATEGORIES.map(c => {
          const isActive = category === c.key;
          return (
            <button
              key={c.key}
              onClick={() => setCategory(c.key)}
              style={{
                padding: '6px 12px', borderRadius: 999,
                fontSize: 12, fontWeight: 600,
                background: isActive ? c.color : '#1e293b',
                color: isActive ? '#0f0f1a' : '#94a3b8',
                border: `1px solid ${isActive ? c.color : '#334155'}`,
              }}
            >
              {c.emoji} {c.label}
            </button>
          );
        })}
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
        {(['all', 'active', 'done'] as Filter[]).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '6px 14px', borderRadius: 8, fontSize: 12,
              textTransform: 'capitalize',
              color: filter === f ? '#22c55e' : '#64748b',
              background: filter === f ? '#1e293b' : 'transparent',
              fontWeight: filter === f ? 700 : 400,
            }}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Task list */}
      {tasks && tasks.length === 0 && (
        <p style={{ color: '#475569', fontSize: 13, textAlign: 'center', marginTop: 24 }}>
          {filter === 'done' ? 'Nothing completed yet.' : 'No tasks yet — add one above.'}
        </p>
      )}

      {tasks?.map(task => {
        const cat = CATEGORIES.find(c => c.key === task.category)!;
        return (
          <div
            key={task.id}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: 12, background: '#1e293b',
              borderRadius: 12, marginBottom: 8,
              opacity: task.completed ? 0.55 : 1,
            }}
          >
            <button
              onClick={() => handleToggle(task)}
              style={{
                width: 24, height: 24, borderRadius: 6,
                border: `2px solid ${task.completed ? '#22c55e' : '#475569'}`,
                background: task.completed ? '#22c55e' : 'transparent',
                color: '#0f0f1a', fontSize: 14, fontWeight: 900,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}
              aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
            >
              {task.completed ? '✓' : ''}
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 14, fontWeight: 500,
                textDecoration: task.completed ? 'line-through' : 'none',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {task.title}
              </div>
              <div style={{ fontSize: 11, color: cat.color }}>
                {cat.emoji} {cat.label}
              </div>
            </div>
            <button
              onClick={() => handleDelete(task.id)}
              style={{ color: '#ef4444', fontSize: 18, padding: 4 }}
              aria-label="Delete"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}