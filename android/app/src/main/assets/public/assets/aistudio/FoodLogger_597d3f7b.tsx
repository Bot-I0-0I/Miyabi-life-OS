import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Food } from '../lib/db';
import { MacroRing } from './MacroRing';

const TARGETS = { calories: 2000, protein: 120, carbs: 250, fat: 65 };

export function FoodLogger() {
  const [search, setSearch] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const logs = useLiveQuery(async () => {
    const entries = await db.foodLogs.where('date').equals(today).toArray();
    if (entries.length === 0) return [];
    const foodIds = [...new Set(entries.map(e => e.foodId))];
    const foods = await db.foods.where('id').anyOf(foodIds).toArray();
    return entries
      .map(entry => ({
        ...entry,
        food: foods.find(f => f.id === entry.foodId),
      }))
      .filter((e): e is typeof e & { food: Food } => !!e.food);
  }, [today]);

  const results = useLiveQuery(async () => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    return db.foods.filter(f => f.name.toLowerCase().includes(q)).limit(12).toArray();
  }, [search]);

  const totals = logs?.reduce(
    (acc, log) => ({
      calories: acc.calories + log.food.calories * log.servings,
      protein: acc.protein + log.food.protein * log.servings,
      carbs: acc.carbs + log.food.carbs * log.servings,
      fat: acc.fat + log.food.fat * log.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  ) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  const handleLog = async (food: Food) => {
    await db.foodLogs.add({
      date: today,
      foodId: food.id,
      servings: 1,
      mealType: 'lunch',
    } as any);
    setSearch('');
  };

  const handleDelete = async (id: number) => {
    await db.foodLogs.delete(id);
  };

  return (
    <div style={{ padding: 16, paddingBottom: 100, maxWidth: 500, margin: '0 auto' }}>
      {/* Daily Summary */}
      <div style={{
        background: '#1e293b', borderRadius: 20, padding: 16,
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8
      }}>
        <MacroRing label="Calories" current={totals.calories} target={TARGETS.calories} unit="" color="#f97316" />
        <MacroRing label="Protein" current={totals.protein} target={TARGETS.protein} unit="g" color="#22c55e" />
        <MacroRing label="Carbs" current={totals.carbs} target={TARGETS.carbs} unit="g" color="#3b82f6" />
        <MacroRing label="Fat" current={totals.fat} target={TARGETS.fat} unit="g" color="#eab308" />
      </div>

      {/* Search */}
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search food..."
        style={{
          width: '100%', padding: 14, marginTop: 16, borderRadius: 12,
          background: '#1e293b', color: '#fff', border: '1px solid #334155',
          fontSize: 15,
        }}
      />

      {/* Search Results */}
      {results && results.length > 0 && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {results.map(food => (
            <button
              key={food.id}
              onClick={() => handleLog(food)}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: 12, background: '#1e293b', borderRadius: 10,
                textAlign: 'left', width: '100%',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{food.name}</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  {food.servingSize} · {food.calories} kcal · P{food.protein} C{food.carbs} F{food.fat}
                </div>
              </div>
              <span style={{ color: '#22c55e', fontSize: 13, fontWeight: 600 }}>+ Add</span>
            </button>
          ))}
        </div>
      )}

      {/* Today's Logs */}
      <div style={{ marginTop: 24 }}>
        <h3 style={{
          color: '#94a3b8', fontSize: 12, textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 8,
        }}>
          Today's Log
        </h3>
        {logs && logs.length === 0 && (
          <p style={{ color: '#475569', fontSize: 13 }}>
            Nothing logged yet. Search above to start.
          </p>
        )}
        {logs?.map(log => (
          <div
            key={log.id}
            style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '10px 0', borderBottom: '1px solid #1e293b',
            }}
          >
            <div>
              <div style={{ fontSize: 14 }}>
                {log.food.name}{' '}
                <span style={{ color: '#64748b' }}>×{log.servings}</span>
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>{log.mealType}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ color: '#94a3b8', fontSize: 13 }}>
                {Math.round(log.food.calories * log.servings)} kcal
              </span>
              <button
                onClick={() => handleDelete(log.id)}
                style={{ color: '#ef4444', fontSize: 18, padding: 4 }}
                aria-label="Delete"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}