export interface DebouncedRefetchHandle {
  schedule: () => void;
  runNow: () => void;
  cancel: () => void;
}

/**
 * Agrupa eventos consecutivos do Supabase Realtime usando debounce + jitter aleatório,
 * evitando tempestades de refetch simultâneos e mantendo reexecução única se um evento
 * chegar enquanto a requisição anterior ainda está em andamento.
 */
export function createDebouncedRefetch(
  fn: () => Promise<void>,
  options?: {
    debounceMs?: number;
    jitterMs?: number;
  }
): DebouncedRefetchHandle {
  const debounceMs = options?.debounceMs ?? 700;
  const jitterMs = options?.jitterMs ?? 300;

  let timer: number | null = null;
  let inFlight = false;
  let queuedAfterFlight = false;
  let disposed = false;

  const execute = async () => {
    if (disposed) return;
    if (inFlight) {
      queuedAfterFlight = true;
      return;
    }

    inFlight = true;
    try {
      await fn();
    } finally {
      inFlight = false;
      if (queuedAfterFlight && !disposed) {
        queuedAfterFlight = false;
        schedule();
      }
    }
  };

  const schedule = () => {
    if (disposed || typeof window === "undefined") return;
    if (timer !== null) {
      window.clearTimeout(timer);
    }
    const delay =
      debounceMs + (jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0);
    timer = window.setTimeout(() => {
      timer = null;
      void execute();
    }, delay);
  };

  const runNow = () => {
    if (disposed) return;
    if (timer !== null && typeof window !== "undefined") {
      window.clearTimeout(timer);
      timer = null;
    }
    void execute();
  };

  const cancel = () => {
    disposed = true;
    queuedAfterFlight = false;
    if (timer !== null && typeof window !== "undefined") {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  return { schedule, runNow, cancel };
}
