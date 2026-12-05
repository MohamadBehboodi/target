import { useEffect, useState, useCallback } from 'react';
import { db } from './db';

export interface DatabaseHealth {
  ready: boolean;
  dbName: string;
  version: number;
  counts: {
    goals: number;
    metrics: number;
    logs: number;
  };
  error: string | null;
  checkedAt: string | null;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  try {
    await db.open();
    const [goals, metrics, logs] = await Promise.all([
      db.goals.count(),
      db.metrics.count(),
      db.logs.count(),
    ]);
    return {
      ready: true,
      dbName: db.name,
      version: db.verno,
      counts: { goals, metrics, logs },
      error: null,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ready: false,
      dbName: db.name,
      version: db.verno,
      counts: { goals: 0, metrics: 0, logs: 0 },
      error: err instanceof Error ? err.message : 'Unknown IndexedDB error',
      checkedAt: new Date().toISOString(),
    };
  }
}

export function useDatabaseHealth() {
  const [health, setHealth] = useState<DatabaseHealth>({
    ready: false,
    dbName: db.name,
    version: 1,
    counts: { goals: 0, metrics: 0, logs: 0 },
    error: null,
    checkedAt: null,
  });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await checkDatabaseHealth();
    setHealth(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, loading, refresh };
}
