import { createStarterProjects } from '../data/presets';
import { DesignProject } from '../types/design';

const PROJECTS_KEY = 'designos_projects_v1';
const THEME_KEY = 'designos_theme_v1';
const RECOVERY_KEY = 'designos_recovery_draft_v1';

const DB_NAME = 'designos_offline_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_RECOVERY = 'recovery';

export interface RecoveryDraft {
  project: DesignProject;
  timestamp: string;
  dirty: boolean;
}

export interface WorkspaceBackup {
  format: 'designos-workspace-backup';
  version: number;
  exportedAt: string;
  projects: DesignProject[];
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_RECOVERY)) {
        db.createObjectStore(STORE_RECOVERY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function loadProjects(): DesignProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      const starters = createStarterProjects();
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(starters));
      return starters;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    const starters = createStarterProjects();
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(starters));
    return starters;
  } catch {
    return createStarterProjects();
  }
}

export async function loadProjectsFromIndexedDb(): Promise<DesignProject[] | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as DesignProject[]) ?? [];
        resolve(rows.length > 0 ? rows : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function syncProjectsToIndexedDb(projects: DesignProject[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.clear();
      for (const proj of projects) {
        store.put(proj);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Fallback remains localStorage
  }
}

export function saveProjects(projects: DesignProject[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore localStorage quota exceeded when large images exist; IndexedDB handles large payloads
  }
  void syncProjectsToIndexedDb(projects);
}

export function saveRecoveryDraft(project: DesignProject, dirty: boolean): void {
  const payload: RecoveryDraft = {
    project,
    timestamp: new Date().toISOString(),
    dirty,
  };
  try {
    localStorage.setItem(RECOVERY_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors on fallback
  }
  void (async () => {
    try {
      const db = await openOfflineDb();
      const tx = db.transaction(STORE_RECOVERY, 'readwrite');
      tx.objectStore(STORE_RECOVERY).put({ id: 'active-draft', ...payload });
    } catch {
      // Ignore
    }
  })();
}

export async function loadRecoveryDraft(): Promise<RecoveryDraft | null> {
  try {
    const db = await openOfflineDb();
    const idbDraft = await new Promise<RecoveryDraft | null>((resolve) => {
      const tx = db.transaction(STORE_RECOVERY, 'readonly');
      const req = tx.objectStore(STORE_RECOVERY).get('active-draft');
      req.onsuccess = () => {
        const res = req.result as (RecoveryDraft & { id?: string }) | undefined;
        resolve(res && res.dirty ? res : null);
      };
      req.onerror = () => resolve(null);
    });
    if (idbDraft) return idbDraft;
  } catch {
    // Fall back to localStorage
  }

  try {
    const raw = localStorage.getItem(RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecoveryDraft;
    return parsed?.dirty ? parsed : null;
  } catch {
    return null;
  }
}

export function clearRecoveryDraft(): void {
  try {
    localStorage.removeItem(RECOVERY_KEY);
  } catch {
    // Ignore
  }
  void (async () => {
    try {
      const db = await openOfflineDb();
      const tx = db.transaction(STORE_RECOVERY, 'readwrite');
      tx.objectStore(STORE_RECOVERY).delete('active-draft');
    } catch {
      // Ignore
    }
  })();
}

export function createWorkspaceBackupPayload(projects: DesignProject[]): WorkspaceBackup {
  return {
    format: 'designos-workspace-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects,
  };
}

export function mergeRestoredBackup(
  rawJson: string,
  existingProjects: DesignProject[]
): { projects: DesignProject[]; restoredCount: number } {
  const parsed = JSON.parse(rawJson) as Partial<WorkspaceBackup> | DesignProject;
  const incoming: DesignProject[] = Array.isArray((parsed as WorkspaceBackup).projects)
    ? (parsed as WorkspaceBackup).projects
    : Array.isArray((parsed as DesignProject).nodes)
    ? [parsed as DesignProject]
    : [];

  if (incoming.length === 0) {
    throw new Error('Backup file does not contain valid Walid Design Kit projects.');
  }

  const map = new Map<string, DesignProject>();
  for (const p of existingProjects) {
    map.set(p.id, p);
  }
  for (const inc of incoming) {
    if (!inc.id || !Array.isArray(inc.nodes)) continue;
    map.set(inc.id, {
      ...inc,
      updatedAt: inc.updatedAt || new Date().toISOString(),
    });
  }

  return {
    projects: Array.from(map.values()),
    restoredCount: incoming.length,
  };
}

export function loadTheme(): 'dark' | 'light' {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
