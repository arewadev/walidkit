import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Circle,
  Code2,
  Frame,
  Grid,
  Hand,
  Image as ImageIcon,
  Layers,
  Minus,
  Moon,
  MousePointer2,
  PenTool,
  Pencil,
  Play,
  Redo2,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Type as TypeIcon,
  Undo2,
  Workflow,
  ZoomIn,
  ZoomOut,
  Magnet,
} from 'lucide-react';
import { DEVICE_PRESETS, makeNode } from '../data/presets';
import {
  CustomAsset,
  DesignNode,
  DesignProject,
  DesignToken,
  DevicePreset,
  EditorMode,
  ToolType,
} from '../types/design';
import {
  deleteNodesCascade,
  duplicateNodes,
  generateId,
} from '../utils/geometry';
import { clearRecoveryDraft, saveRecoveryDraft } from '../utils/storage';
import { CanvasViewport } from './CanvasViewport';
import { InspectorPanel } from './InspectorPanel';
import { LayersAssetsPanel } from './LayersAssetsPanel';
import { PrototypePlayerModal } from './PrototypePlayerModal';

interface DesignEditorProps {
  project: DesignProject;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSaveProject: (updated: DesignProject) => void;
  onBackToDashboard: () => void;
}

export const DesignEditor: React.FC<DesignEditorProps> = ({
  project,
  theme,
  onToggleTheme,
  onSaveProject,
  onBackToDashboard,
}) => {
  const [nodes, setNodes] = useState<DesignNode[]>(project.nodes);
  const [tokens, setTokens] = useState<DesignToken[]>(project.tokens ?? []);
  const [customAssets, setCustomAssets] = useState<CustomAsset[]>(project.customAssets ?? []);
  const [projectName, setProjectName] = useState(project.name);

  // History stacks for Undo/Redo
  const [history, setHistory] = useState<DesignNode[][]>([project.nodes]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<DesignNode[]>([]);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [editorMode, setEditorMode] = useState<EditorMode>('design');
  const [activeDevicePreset, setActiveDevicePreset] = useState<DevicePreset>(DEVICE_PRESETS[0]);
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);

  const [zoom, setZoom] = useState(0.75);
  const [pan, setPan] = useState({ x: 80, y: 60 });
  const [showGrid, setShowGrid] = useState(true);
  const [showRulers, setShowRulers] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);

  const [showPrototypePlayer, setShowPrototypePlayer] = useState(false);
  const [playerStartFrameId, setPlayerStartFrameId] = useState<string | undefined>(undefined);

  // Mobile/Tablet collapsible drawers
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  const imageUploadRef = useRef<HTMLInputElement>(null);
  const pendingImageCoordsRef = useRef<{ x: number; y: number; parentId: string | null }>({
    x: 40,
    y: 40,
    parentId: null,
  });

  // Auto-persist project changes + crash recovery snapshot
  useEffect(() => {
    const updatedProj: DesignProject = {
      ...project,
      name: projectName,
      nodes,
      tokens,
      customAssets,
      updatedAt: new Date().toISOString(),
    };
    saveRecoveryDraft(updatedProj, true);
    const timer = setTimeout(() => {
      onSaveProject(updatedProj);
    }, 250);
    return () => clearTimeout(timer);
  }, [nodes, tokens, customAssets, projectName]);

  const handleCleanBack = () => {
    onSaveProject({
      ...project,
      name: projectName,
      nodes,
      tokens,
      customAssets,
      updatedAt: new Date().toISOString(),
    });
    clearRecoveryDraft();
    onBackToDashboard();
  };

  const commitNodes = useCallback(
    (nextNodes: DesignNode[], recordHistory = true) => {
      setNodes(nextNodes);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIdx + 1);
          const nextHist = [...sliced, nextNodes].slice(-40);
          setHistoryIdx(nextHist.length - 1);
          return nextHist;
        });
      }
    },
    [historyIdx]
  );

  const handleUndo = useCallback(() => {
    if (historyIdx <= 0) return;
    const prevIdx = historyIdx - 1;
    setHistoryIdx(prevIdx);
    setNodes(history[prevIdx]);
  }, [history, historyIdx]);

  const handleRedo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setNodes(history[nextIdx]);
  }, [history, historyIdx]);

  const handleContextAction = useCallback(
    (action: string, targetId?: string) => {
      const ids = selectedIds.length > 0 ? selectedIds : targetId ? [targetId] : [];
      if (action === 'paste' && clipboard.length > 0) {
        const res = duplicateNodes([...nodes, ...clipboard.filter((c) => !nodes.some((n) => n.id === c.id))], clipboard.map((c) => c.id));
        commitNodes(res.nodes, true);
        setSelectedIds(res.newIds);
        return;
      }
      if (ids.length === 0) return;

      switch (action) {
        case 'copy': {
          setClipboard(structuredClone(nodes.filter((n) => ids.includes(n.id))));
          break;
        }
        case 'duplicate': {
          const res = duplicateNodes(nodes, ids);
          commitNodes(res.nodes, true);
          setSelectedIds(res.newIds);
          break;
        }
        case 'delete': {
          commitNodes(deleteNodesCascade(nodes, ids), true);
          setSelectedIds([]);
          break;
        }
        case 'forward': {
          const copy = [...nodes];
          ids.forEach((id) => {
            const idx = copy.findIndex((n) => n.id === id);
            if (idx >= 0 && idx < copy.length - 1) {
              const [item] = copy.splice(idx, 1);
              copy.splice(idx + 1, 0, item);
            }
          });
          commitNodes(copy, true);
          break;
        }
        case 'backward': {
          const copy = [...nodes];
          ids.forEach((id) => {
            const idx = copy.findIndex((n) => n.id === id);
            if (idx > 0) {
              const [item] = copy.splice(idx, 1);
              copy.splice(idx - 1, 0, item);
            }
          });
          commitNodes(copy, true);
          break;
        }
        case 'group': {
          if (ids.length < 2) break;
          const items = nodes.filter((n) => ids.includes(n.id));
          const minX = Math.min(...items.map((n) => n.x));
          const minY = Math.min(...items.map((n) => n.y));
          const maxX = Math.max(...items.map((n) => n.x + n.width));
          const maxY = Math.max(...items.map((n) => n.y + n.height));
          const groupId = generateId('group');
          const groupNode = makeNode({
            id: groupId,
            name: 'Group',
            type: 'group',
            parentId: items[0].parentId,
            x: minX,
            y: minY,
            width: Math.max(10, maxX - minX),
            height: Math.max(10, maxY - minY),
            fill: { type: 'solid', color: 'transparent', opacity: 1 },
          });
          const next = nodes.map((n) =>
            ids.includes(n.id) ? { ...n, parentId: groupId, x: n.x - minX, y: n.y - minY } : n
          );
          commitNodes([...next, groupNode], true);
          setSelectedIds([groupId]);
          break;
        }
        case 'ungroup': {
          const groupNode = nodes.find((n) => n.id === ids[0] && n.type === 'group');
          if (!groupNode) break;
          const next = nodes
            .filter((n) => n.id !== groupNode.id)
            .map((n) =>
              n.parentId === groupNode.id
                ? { ...n, parentId: groupNode.parentId, x: n.x + groupNode.x, y: n.y + groupNode.y }
                : n
            );
          commitNodes(next, true);
          setSelectedIds([]);
          break;
        }
        case 'make-component': {
          commitNodes(
            nodes.map((n) => (ids.includes(n.id) ? { ...n, isComponentMaster: true } : n)),
            true
          );
          break;
        }
      }
    },
    [nodes, selectedIds, clipboard, commitNodes]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (meta && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (meta && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleContextAction('duplicate');
        return;
      }
      if (meta && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleContextAction('copy');
        return;
      }
      if (meta && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handleContextAction('paste');
        return;
      }
      if (meta && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleContextAction(e.shiftKey ? 'ungroup' : 'group');
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleContextAction('delete');
        }
        return;
      }

      if (!meta) {
        switch (e.key.toLowerCase()) {
          case 'v':
            setActiveTool('select');
            break;
          case 'f':
            setActiveTool('frame');
            break;
          case 'r':
            setActiveTool('rect');
            break;
          case 'o':
            setActiveTool('ellipse');
            break;
          case 'l':
            setActiveTool('line');
            break;
          case 't':
            setActiveTool('text');
            break;
          case 'p':
            setActiveTool('pen');
            break;
          case 'b':
            setActiveTool('pencil');
            break;
          case 'h':
            setActiveTool('hand');
            break;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleContextAction, selectedIds]);

  const handleCanvasImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const { x, y, parentId } = pendingImageCoordsRef.current;
      const id = generateId('img');
      const node = makeNode({
        id,
        name: file.name,
        type: 'image',
        parentId,
        x,
        y,
        width: 240,
        height: 180,
        fill: { type: 'solid', color: 'transparent' },
        cornerRadius: 12,
        imageUrl: dataUrl,
        objectFit: 'cover',
      });
      setCustomAssets((prev) => [
        ...prev,
        { id: generateId('asset'), name: file.name, dataUrl, createdAt: new Date().toISOString() },
      ]);
      commitNodes([...nodes, node], true);
      setSelectedIds([id]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const fitToScreen = () => {
    const firstFrame = nodes.find((n) => n.type === 'frame');
    if (!firstFrame) {
      setZoom(0.8);
      setPan({ x: 80, y: 60 });
      return;
    }
    const nextZoom = Math.min(1, Math.max(0.25, Number((560 / Math.max(firstFrame.width, firstFrame.height)).toFixed(2))));
    setZoom(nextZoom);
    setPan({ x: 100, y: 60 });
  };

  const tools: { id: ToolType; label: string; key: string; icon: React.ReactNode }[] = [
    { id: 'select', label: 'Select', key: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'frame', label: 'Frame', key: 'F', icon: <Frame className="w-4 h-4" /> },
    { id: 'rect', label: 'Rectangle', key: 'R', icon: <Square className="w-4 h-4" /> },
    { id: 'ellipse', label: 'Ellipse', key: 'O', icon: <Circle className="w-4 h-4" /> },
    { id: 'line', label: 'Line', key: 'L', icon: <Minus className="w-4 h-4" /> },
    { id: 'text', label: 'Text', key: 'T', icon: <TypeIcon className="w-4 h-4" /> },
    { id: 'pen', label: 'Pen Tool', key: 'P', icon: <PenTool className="w-4 h-4" /> },
    { id: 'pencil', label: 'Pencil', key: 'B', icon: <Pencil className="w-4 h-4" /> },
    { id: 'image', label: 'Image', key: 'I', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'hand', label: 'Pan', key: 'H', icon: <Hand className="w-4 h-4" /> },
  ];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-neutral-50 dark:bg-[#0B0D11] text-neutral-900 dark:text-neutral-100">
      {/* Studio Top Toolbar */}
      <header className="h-12 px-3 border-b border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] flex items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Back + Project Name + Undo/Redo */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={handleCleanBack}
            title="Back to Projects"
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1B1F27] text-neutral-600 dark:text-neutral-300 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="text-xs sm:text-sm font-display font-semibold bg-transparent border border-transparent hover:border-neutral-300 dark:hover:border-[#262B36] focus:border-blue-500 rounded px-2 py-1 outline-none w-32 sm:w-44 truncate"
          />
          <div className="hidden sm:flex items-center gap-0.5 pl-1 border-l border-neutral-200 dark:border-[#262B36]">
            <button
              disabled={historyIdx <= 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-[#1B1F27] disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={historyIdx >= history.length - 1}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-[#1B1F27] disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Creation Tools Strip */}
        <div className="hidden md:flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-neutral-100 dark:bg-[#0B0D11] border border-neutral-200 dark:border-[#262B36] relative">
          {tools.map((t) => (
            <button
              key={t.id}
              title={`${t.label} (${t.key})`}
              onClick={() => {
                setActiveTool(t.id);
                if (t.id === 'frame') setShowDeviceMenu((prev) => !prev);
                else setShowDeviceMenu(false);
              }}
              className={`p-1.5 rounded-md transition-colors ${
                activeTool === t.id
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#1B1F27]'
              }`}
            >
              {t.icon}
            </button>
          ))}

          {/* Device Frame Preset Picker Popover */}
          {showDeviceMenu && activeTool === 'frame' && (
            <div className="absolute top-11 left-8 w-56 rounded-xl bg-white dark:bg-[#181C24] border border-neutral-200 dark:border-[#2D3340] shadow-xl p-1.5 z-40">
              <div className="px-2 py-1 text-[10px] font-semibold text-neutral-500">
                Click canvas to insert preset
              </div>
              {DEVICE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    setActiveDevicePreset(preset);
                    setShowDeviceMenu(false);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between ${
                    activeDevicePreset.id === preset.id
                      ? 'bg-blue-600/15 text-blue-500 font-medium'
                      : 'hover:bg-neutral-100 dark:hover:bg-[#232936]'
                  }`}
                >
                  <span className="truncate">{preset.name}</span>
                  <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                    {preset.width}×{preset.height}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Mode Tabs + View Controls + Play */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden xl:flex items-center p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0B0D11] border border-neutral-200 dark:border-[#262B36]">
            {[
              { id: 'design', label: 'Design' },
              { id: 'prototype', label: 'Prototype', icon: <Workflow className="w-3 h-3" /> },
              { id: 'ai', label: 'AI Studio', icon: <Sparkles className="w-3 h-3" /> },
              { id: 'export', label: 'Export', icon: <Code2 className="w-3 h-3" /> },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => setEditorMode(m.id as EditorMode)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                  editorMode === m.id
                    ? 'bg-white dark:bg-[#1B1F27] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>

          {/* Canvas Helpers */}
          <div className="hidden sm:flex items-center gap-1 pl-1">
            <button
              title="Toggle Grid"
              onClick={() => setShowGrid((g) => !g)}
              className={`p-1.5 rounded-lg ${showGrid ? 'text-blue-500 bg-blue-500/10' : 'text-neutral-400'}`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              title="Toggle Rulers"
              onClick={() => setShowRulers((r) => !r)}
              className={`p-1.5 rounded-lg ${showRulers ? 'text-blue-500 bg-blue-500/10' : 'text-neutral-400'}`}
            >
              <Ruler className="w-3.5 h-3.5" />
            </button>
            <button
              title="Toggle Snap Guides"
              onClick={() => setSnapEnabled((s) => !s)}
              className={`p-1.5 rounded-lg ${snapEnabled ? 'text-blue-500 bg-blue-500/10' : 'text-neutral-400'}`}
            >
              <Magnet className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom Bar */}
          <div className="hidden sm:flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-neutral-200 dark:border-[#262B36] text-xs font-mono tabular-nums">
            <button
              onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.15).toFixed(2))))}
              className="p-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button onClick={fitToScreen} title="Fit to Screen" className="px-1.5 text-[11px]">
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
              className="p-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onToggleTheme}
            title="Toggle Light/Dark Theme"
            className="p-1.5 rounded-lg border border-neutral-200 dark:border-[#262B36] text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => {
              const selectedFrame = nodes.find((n) => selectedIds.includes(n.id) && n.type === 'frame');
              setPlayerStartFrameId(selectedFrame?.id);
              setShowPrototypePlayer(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Present</span>
          </button>
        </div>
      </header>

      {/* Secondary Compact Mode/Drawer Strip for Tablet & Phone Screens */}
      <div className="xl:hidden px-3 py-1.5 border-b border-neutral-200 dark:border-[#262B36] bg-white dark:bg-[#13161C] flex items-center justify-between gap-2 overflow-x-auto shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMobileLeftOpen((v) => !v)}
            className="lg:hidden px-2.5 py-1 rounded border border-neutral-200 dark:border-[#262B36] text-xs flex items-center gap-1 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" /> Layers
          </button>
          <button
            onClick={() => setMobileRightOpen((v) => !v)}
            className="lg:hidden px-2.5 py-1 rounded border border-neutral-200 dark:border-[#262B36] text-xs flex items-center gap-1 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Inspector
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(['design', 'prototype', 'ai', 'export'] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setEditorMode(m);
                setMobileRightOpen(true);
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium capitalize whitespace-nowrap ${
                editorMode === m
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {m === 'ai' ? 'AI' : m}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Panel (Desktop fixed, Mobile drawer) */}
        <div
          className={`${
            mobileLeftOpen ? 'fixed inset-y-12 left-0 z-40 shadow-2xl' : 'hidden'
          } lg:static lg:block h-full`}
        >
          <LayersAssetsPanel
            nodes={nodes}
            selectedIds={selectedIds}
            tokens={tokens}
            customAssets={customAssets}
            onSelectIds={setSelectedIds}
            onUpdateNodes={commitNodes}
            onAddTokens={(newToks) => setTokens((prev) => [...prev, ...newToks])}
            onUploadAsset={(asset, insertNode) => {
              setCustomAssets((prev) => [...prev, asset]);
              commitNodes([...nodes, insertNode], true);
              setSelectedIds([insertNode.id]);
            }}
            onCloseMobile={() => setMobileLeftOpen(false)}
          />
        </div>

        {/* Center Infinite Canvas */}
        <CanvasViewport
          nodes={nodes}
          selectedIds={selectedIds}
          activeTool={activeTool}
          editorMode={editorMode}
          activeDevicePreset={activeDevicePreset}
          zoom={zoom}
          pan={pan}
          showGrid={showGrid}
          showRulers={showRulers}
          snapEnabled={snapEnabled}
          theme={theme}
          onZoomChange={setZoom}
          onPanChange={setPan}
          onSelectIds={setSelectedIds}
          onUpdateNodes={commitNodes}
          onFinishTool={() => setActiveTool('select')}
          onContextAction={handleContextAction}
          onTriggerImageUpload={(coords) => {
            pendingImageCoordsRef.current = coords;
            imageUploadRef.current?.click();
          }}
        />

        {/* Right Panel (Desktop fixed, Mobile drawer) */}
        <div
          className={`${
            mobileRightOpen ? 'fixed inset-y-12 right-0 z-40 shadow-2xl' : 'hidden'
          } lg:static lg:block h-full`}
        >
          <InspectorPanel
            project={project}
            nodes={nodes}
            selectedIds={selectedIds}
            editorMode={editorMode}
            onUpdateNodes={commitNodes}
            onSelectIds={setSelectedIds}
            onAddTokens={(newToks) => setTokens((prev) => [...prev, ...newToks])}
            onOpenPrototypePlayer={(fid) => {
              setPlayerStartFrameId(fid);
              setShowPrototypePlayer(true);
            }}
            onCloseMobile={() => setMobileRightOpen(false)}
          />
        </div>

        {/* Mobile Floating Tool Dock */}
        <div className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/95 dark:bg-[#181C24]/95 border border-neutral-200 dark:border-[#2D3340] shadow-xl max-w-[95vw] overflow-x-auto">
          {tools.slice(0, 8).map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              className={`p-2 rounded-lg shrink-0 ${
                activeTool === t.id ? 'bg-blue-600 text-white' : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {t.icon}
            </button>
          ))}
        </div>
      </div>

      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        onChange={handleCanvasImageUpload}
        className="hidden"
      />

      {showPrototypePlayer && (
        <PrototypePlayerModal
          nodes={nodes}
          initialFrameId={playerStartFrameId}
          onClose={() => setShowPrototypePlayer(false)}
        />
      )}
    </div>
  );
};
