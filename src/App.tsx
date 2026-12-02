/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { AndroidSourceModal } from './components/AndroidSourceModal';
import { Dashboard } from './components/Dashboard';
import { DesignEditor } from './components/DesignEditor';
import { OfflineBanner } from './components/OfflineBanner';
import { DesignProject } from './types/design';
import { generateId } from './utils/geometry';
import {
  RecoveryDraft,
  clearRecoveryDraft,
  loadProjects,
  loadProjectsFromIndexedDb,
  loadRecoveryDraft,
  loadTheme,
  saveProjects,
  saveTheme,
  syncProjectsToIndexedDb,
} from './utils/storage';

export default function App() {
  const [projects, setProjects] = useState<DesignProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [showAndroidModal, setShowAndroidModal] = useState(false);
  const [recoveryDraft, setRecoveryDraft] = useState<RecoveryDraft | null>(null);

  // Register offline-first PWA service worker
  useEffect(() => {
    registerSW({ immediate: true });
  }, []);

  // Hydrate from IndexedDB without overwriting local projects, and check crash recovery
  useEffect(() => {
    void (async () => {
      const idbProjects = await loadProjectsFromIndexedDb();
      if (idbProjects && idbProjects.length > 0) {
        setProjects((current) => {
          const map = new Map<string, DesignProject>();
          for (const p of current) map.set(p.id, p);
          for (const p of idbProjects) {
            const existing = map.get(p.id);
            if (!existing || new Date(p.updatedAt) > new Date(existing.updatedAt)) {
              map.set(p.id, p);
            }
          }
          return Array.from(map.values());
        });
      } else {
        void syncProjectsToIndexedDb(projects);
      }

      const draft = await loadRecoveryDraft();
      if (draft) {
        setRecoveryDraft(draft);
      }
    })();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleCreateProject = (project: DesignProject) => {
    setProjects((prev) => [project, ...prev]);
    setActiveProjectId(project.id);
  };

  const handleDuplicateProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const copy: DesignProject = {
      ...structuredClone(target),
      id: generateId('proj'),
      name: `${target.name} Copy`,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [copy, ...prev]);
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeProjectId === id) setActiveProjectId(null);
  };

  const handleSaveProject = (updated: DesignProject) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleRecoverDraft = () => {
    if (!recoveryDraft) return;
    const draftProj = recoveryDraft.project;
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === draftProj.id);
      return exists ? prev.map((p) => (p.id === draftProj.id ? draftProj : p)) : [draftProj, ...prev];
    });
    setActiveProjectId(draftProj.id);
    setRecoveryDraft(null);
  };

  const handleDismissRecovery = () => {
    clearRecoveryDraft();
    setRecoveryDraft(null);
  };

  return (
    <>
      {activeProject ? (
        <DesignEditor
          key={activeProject.id}
          project={activeProject}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onSaveProject={handleSaveProject}
          onBackToDashboard={() => setActiveProjectId(null)}
        />
      ) : (
        <Dashboard
          projects={projects}
          theme={theme}
          recoveryDraft={recoveryDraft}
          onToggleTheme={handleToggleTheme}
          onOpenProject={(id) => setActiveProjectId(id)}
          onCreateProject={handleCreateProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onRestoreProjects={(nextProjects) => setProjects(nextProjects)}
          onRecoverDraft={handleRecoverDraft}
          onDismissRecovery={handleDismissRecovery}
          onOpenAndroidSource={() => setShowAndroidModal(true)}
        />
      )}

      <OfflineBanner />
      {showAndroidModal && <AndroidSourceModal onClose={() => setShowAndroidModal(false)} />}
    </>
  );
}
