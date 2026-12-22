import { AppDatabaseState, createInitialSeedState } from '../scripts/seedDemoData';

const STORAGE_KEY = 'swiggy_bounty_hunt_demo_v1';
type Listener = (state: AppDatabaseState) => void;

const listeners = new Set<Listener>();

function loadState(): AppDatabaseState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as AppDatabaseState;
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialSeedState();
  saveState(initial, false);
  return initial;
}

function saveState(state: AppDatabaseState, emit = true) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
  if (emit) {
    listeners.forEach((fn) => fn(state));
  }
}

let cachedState: AppDatabaseState | null = null;

export function getDemoState(): AppDatabaseState {
  if (!cachedState) {
    cachedState = loadState();
  }
  return cachedState;
}

export function updateDemoState(updater: (draft: AppDatabaseState) => void): AppDatabaseState {
  const current = getDemoState();
  const next: AppDatabaseState = JSON.parse(JSON.stringify(current));
  updater(next);
  cachedState = next;
  saveState(next, true);
  return next;
}

export function resetDemoState(): AppDatabaseState {
  const fresh = createInitialSeedState();
  cachedState = fresh;
  saveState(fresh, true);
  return fresh;
}

export function subscribeDemoState(listener: Listener): () => void {
  listeners.add(listener);
  listener(getDemoState());

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === STORAGE_KEY && ev.newValue) {
      try {
        cachedState = JSON.parse(ev.newValue) as AppDatabaseState;
        listener(cachedState);
      } catch {
        // ignore parse errors
      }
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
