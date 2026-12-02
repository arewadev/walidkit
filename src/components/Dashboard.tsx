import React, { useRef, useState } from 'react';
import {
  ArchiveRestore,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  HardDriveDownload,
  LayoutGrid,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEVICE_PRESETS, makeNode } from '../data/presets';
import { DesignProject } from '../types/design';
import { exportProjectJson, exportWorkspaceBackupFile } from '../utils/exporters';
import { generateId } from '../utils/geometry';
import {
  RecoveryDraft,
  createWorkspaceBackupPayload,
  mergeRestoredBackup,
} from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface DashboardProps {
  projects: DesignProject[];
  theme: 'dark' | 'light';
  recoveryDraft: RecoveryDraft | null;
  onToggleTheme: () => void;
  onOpenProject: (id: string) => void;
  onCreateProject: (project: DesignProject) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onRestoreProjects: (nextProjects: DesignProject[]) => void;
  onRecoverDraft: () => void;
  onDismissRecovery: () => void;
  onOpenAndroidSource: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  projects,
  theme,
  recoveryDraft,
  onToggleTheme,
  onOpenProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onRestoreProjects,
  onRecoverDraft,
  onDismissRecovery,
  onOpenAndroidSource,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'mobile' | 'web' | 'dashboard' | 'wireframe'>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<DesignProject['category']>('mobile');
  const [newPresetId, setNewPresetId] = useState('android-phone');
  const [customW, setCustomW] = useState(412);
  const [customH, setCustomH] = useState(915);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const restoreBackupRef = useRef<HTMLInputElement>(null);

  const filtered = projects.filter((p) => {
    const matchesCat = filter === 'all' || p.category === filter;
    const matchesQuery =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const handleCreate = (presetOverride?: string, nameOverride?: string, catOverride?: DesignProject['category']) => {
    const now = new Date().toISOString();
    const pid = presetOverride ?? newPresetId;
    const preset = DEVICE_PRESETS.find((d) => d.id === pid);
    const width = pid === 'custom' ? customW : preset?.width ?? 412;
    const height = pid === 'custom' ? customH : preset?.height ?? 915;
    const cat = catOverride ?? newCategory;
    const frameId = generateId('frame');

    const proj: DesignProject = {
      id: generateId('proj'),
      name: (nameOverride ?? newTitle.trim()) || 'Untitled Design',
      category: cat,
      description: `${width}×${height} ${cat} workspace`,
      createdAt: now,
      updatedAt: now,
      canvasBackground: '#0B0D11',
      nodes: [
        makeNode({
          id: frameId,
          name: preset?.name ?? 'Main Frame',
          type: 'frame',
          parentId: null,
          x: 100,
          y: 80,
          width,
          height,
          fill: {
            type: 'solid',
            color: cat === 'wireframe' ? '#FFFFFF' : '#13161C',
            opacity: 1,
          },
          stroke: cat === 'wireframe' ? '#CBD5E1' : '#262B36',
          strokeWidth: 1,
          cornerRadius: width < 500 ? 28 : 12,
          clipContent: true,
          devicePreset: pid,
        }),
      ],
      tokens: [],
      customAssets: [],
    };

    onCreateProject(proj);
    setShowNewModal(false);
    setNewTitle('');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as DesignProject;
        if (parsed && Array.isArray(parsed.nodes)) {
          onCreateProject({
            ...parsed,
            id: generateId('proj'),
            name: `${parsed.name || 'Imported'} (Imported)`,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Ignore malformed json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = mergeRestoredBackup(String(reader.result ?? ''), projects);
        onRestoreProjects(res.projects);
        setBackupNotice(`Restored ${res.restoredCount} project(s) into local storage.`);
        setTimeout(() => setBackupNotice(null), 4000);
      } catch (err) {
        setBackupNotice(err instanceof Error ? err.message : 'Invalid backup file.');
        setTimeout(() => setBackupNotice(null), 4000);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 dark:bg-[#0B0D11] text-neutral-900 dark:text-neutral-100">
      {/* 3-Zone Top Bar */}
      <header className="h-16 px-6 border-b border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] flex items-center justify-between gap-8 shrink-0">
        <a
          href="#top"
          className="text-lg font-display font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Walid Design Kit
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600 dark:text-neutral-400">
          <button
            onClick={() => setFilter('all')}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Projects
          </button>
          <button
            onClick={() => handleCreate('android-phone', 'Android App Draft', 'mobile')}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Android Studio
          </button>
          <button
            onClick={() => handleCreate('desktop-1440', 'Web Console Draft', 'dashboard')}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Web Canvas
          </button>
          <button
            onClick={onOpenAndroidSource}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Kotlin Source
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onToggleTheme}
            title="Toggle Light/Dark Theme"
            className="p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27] transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto">
        {/* Sidebar */}
        <aside className="w-full lg:w-64 p-6 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-[#262B36] space-y-6 shrink-0">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-neutral-500 mb-2">Workspace</div>
            <button
              onClick={() => setFilter('all')}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 bg-blue-600/10 text-blue-600 dark:text-blue-400"
            >
              <LayoutGrid className="w-4 h-4" />
              All Design Files
            </button>
            <button
              onClick={onOpenAndroidSource}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
            >
              <FileCode2 className="w-4 h-4" />
              Native Android Kotlin Source
            </button>
            <button
              onClick={() => importRef.current?.click()}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
            >
              <Upload className="w-4 h-4" />
              Import .designos.json
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>

          <div className="space-y-1.5 pt-4 border-t border-neutral-200 dark:border-[#262B36]">
            <div className="text-xs font-semibold text-neutral-500 mb-1">Offline Backup & App</div>
            <button
              onClick={() => exportWorkspaceBackupFile(createWorkspaceBackupPayload(projects))}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
            >
              <HardDriveDownload className="w-4 h-4 text-blue-500" />
              Backup All Locally
            </button>
            <button
              onClick={() => restoreBackupRef.current?.click()}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
            >
              <ArchiveRestore className="w-4 h-4 text-emerald-500" />
              Restore Local Backup
            </button>
            <input
              ref={restoreBackupRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreBackup}
              className="hidden"
            />
            <div className="pt-1">
              <PWAInstallButton />
            </div>
            {backupNotice && (
              <p className="text-[11px] text-blue-500 px-1 pt-1">{backupNotice}</p>
            )}
          </div>

          <div className="space-y-2 pt-4 border-t border-neutral-200 dark:border-[#262B36]">
            <div className="text-xs font-semibold text-neutral-500">Quick Blank Starters</div>
            {[
              { label: 'Android Phone (412×915)', preset: 'android-phone', cat: 'mobile' as const },
              { label: 'Android Tablet (1280×800)', preset: 'android-tablet', cat: 'mobile' as const },
              { label: 'Desktop SaaS (1440×900)', preset: 'desktop-1440', cat: 'dashboard' as const },
              { label: 'Mobile Wireframe', preset: 'android-phone', cat: 'wireframe' as const },
            ].map((tpl) => (
              <button
                key={tpl.label}
                onClick={() => handleCreate(tpl.preset, tpl.label, tpl.cat)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 text-left text-xs text-neutral-700 dark:text-neutral-300 flex items-center gap-2 transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span className="truncate">{tpl.label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Projects Viewport */}
        <main className="flex-1 p-6 lg:p-8 space-y-6">
          {recoveryDraft && (
            <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Unsaved Local Draft Available
                </div>
                <p className="text-xs text-neutral-700 dark:text-neutral-300">
                  Recovered autosave for &ldquo;{recoveryDraft.project.name}&rdquo; from{' '}
                  {new Date(recoveryDraft.timestamp).toLocaleTimeString()}.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={onDismissRecovery}
                  className="px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
                >
                  Dismiss
                </button>
                <button
                  onClick={onRecoverDraft}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Recover Draft
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-bold tracking-tight">Design Projects</h1>
              <p className="text-sm text-neutral-500 mt-0.5">
                Create mobile interfaces, dashboards, wireframes, and interactive prototypes.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search projects..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] outline-none focus:border-blue-500 w-52"
                />
              </div>
            </div>
          </div>

          {/* Interactive Filter Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-[#13161C] w-fit overflow-x-auto max-w-full">
            {(['all', 'mobile', 'dashboard', 'web', 'wireframe'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  filter === f
                    ? 'bg-white dark:bg-[#1B1F27] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {/* Projects Grid */}
          {filtered.length === 0 ? (
            <div className="p-12 rounded-xl border border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] text-center space-y-3">
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                No projects match your current filter.
              </p>
              <button
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white"
              >
                Create First Design File
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map((proj) => {
                const frameCount = proj.nodes.filter((n) => n.type === 'frame').length;
                const layerCount = proj.nodes.length;
                const primaryFrame = proj.nodes.find((n) => n.type === 'frame');

                return (
                  <div
                    key={proj.id}
                    className="group rounded-xl border border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col transition-colors hover:border-blue-500/70"
                  >
                    {/* Live Mini Wireframe Preview */}
                    <button
                      onClick={() => onOpenProject(proj.id)}
                      className="h-44 w-full bg-neutral-100 dark:bg-[#0E1117] border-b border-neutral-200 dark:border-[#262B36] relative overflow-hidden flex items-center justify-center p-4 text-left"
                    >
                      {primaryFrame ? (
                        <div
                          style={{
                            width: Math.min(220, primaryFrame.width * 0.16),
                            height: Math.min(136, primaryFrame.height * 0.16),
                            backgroundColor: primaryFrame.fill.color,
                            borderRadius: 8,
                          }}
                          className="relative border border-black/15 dark:border-white/10 shadow-md overflow-hidden"
                        >
                          {proj.nodes
                            .filter((n) => n.parentId === primaryFrame.id && n.visible)
                            .slice(0, 8)
                            .map((child) => (
                              <div
                                key={child.id}
                                style={{
                                  position: 'absolute',
                                  left: `${(child.x / primaryFrame.width) * 100}%`,
                                  top: `${(child.y / primaryFrame.height) * 100}%`,
                                  width: `${(child.width / primaryFrame.width) * 100}%`,
                                  height: `${Math.max(3, (child.height / primaryFrame.height) * 100)}%`,
                                  backgroundColor:
                                    child.type === 'text'
                                      ? child.textColor || '#94A3B8'
                                      : child.fill.color === 'transparent'
                                      ? 'rgba(148,163,184,0.25)'
                                      : child.fill.color,
                                  opacity: child.type === 'text' ? 0.55 : 0.9,
                                  borderRadius: 2,
                                }}
                              />
                            ))}
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-500">Blank Canvas</span>
                      )}
                    </button>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <button
                          onClick={() => onOpenProject(proj.id)}
                          className="text-base font-display font-semibold text-neutral-900 dark:text-white hover:text-blue-500 transition-colors text-left"
                        >
                          {proj.name}
                        </button>
                        <div className="flex items-center gap-2 text-xs text-neutral-500 mt-1 tabular-nums">
                          <span className="capitalize">{proj.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{frameCount} {frameCount === 1 ? 'frame' : 'frames'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{layerCount} layers</span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2 line-clamp-2">
                          {proj.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-[#262B36]">
                        <button
                          onClick={() => onOpenProject(proj.id)}
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Open Editor
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            title="Duplicate"
                            onClick={() => onDuplicateProject(proj.id)}
                            className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Export JSON"
                            onClick={() => exportProjectJson(proj)}
                            className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Delete"
                            onClick={() => onDeleteProject(proj.id)}
                            className="p-1.5 rounded text-neutral-500 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Create New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#13161C] border border-neutral-200 dark:border-[#262B36] p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-display font-bold">New Design Project</h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Project Name
                </label>
                <input
                  autoFocus
                  type="text"
                  placeholder="e.g. NeoBank Mobile App"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11] outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as DesignProject['category'])}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  >
                    <option value="mobile">Mobile App</option>
                    <option value="dashboard">SaaS / Dashboard</option>
                    <option value="web">Website / Landing</option>
                    <option value="wireframe">Wireframe</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    Starter Frame
                  </label>
                  <select
                    value={newPresetId}
                    onChange={(e) => setNewPresetId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  >
                    {DEVICE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    <option value="custom">Custom Dimensions</option>
                  </select>
                </div>
              </div>

              {newPresetId === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs">
                    <span className="text-neutral-500">Width (px/dp)</span>
                    <input
                      type="number"
                      value={customW}
                      onChange={(e) => setCustomW(Math.max(100, Number(e.target.value) || 412))}
                      className="mt-1 w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-neutral-500">Height (px/dp)</span>
                    <input
                      type="number"
                      value={customH}
                      onChange={(e) => setCustomH(Math.max(100, Number(e.target.value) || 915))}
                      className="mt-1 w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262B36] hover:bg-neutral-100 dark:hover:bg-[#1B1F27]"
              >
                Cancel
              </button>
              <button
                onClick={() => handleCreate()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white"
              >
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
