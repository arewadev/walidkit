import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Component,
  Eye,
  EyeOff,
  Frame,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  Palette,
  Plus,
  Square,
  Circle,
  Type as TypeIcon,
  Unlock,
  Upload,
  Spline,
  ArrowUp,
  ArrowDown,
  Trash2,
} from 'lucide-react';
import {
  CURATED_PALETTES,
  TYPOGRAPHY_COLLECTIONS,
  UI_COMPONENT_LIBRARY,
  VECTOR_ICON_LIBRARY,
  makeNode,
} from '../data/presets';
import { CustomAsset, DesignNode, DesignToken } from '../types/design';
import { booleanCombineNodes, generateId, getChildren } from '../utils/geometry';

interface LayersAssetsPanelProps {
  nodes: DesignNode[];
  selectedIds: string[];
  tokens: DesignToken[];
  customAssets: CustomAsset[];
  onSelectIds: (ids: string[]) => void;
  onUpdateNodes: (nodes: DesignNode[], recordHistory?: boolean) => void;
  onAddTokens: (tokens: DesignToken[]) => void;
  onUploadAsset: (asset: CustomAsset, insertNode: DesignNode) => void;
  onCloseMobile?: () => void;
}

export const LayersAssetsPanel: React.FC<LayersAssetsPanelProps> = ({
  nodes,
  selectedIds,
  tokens,
  customAssets,
  onSelectIds,
  onUpdateNodes,
  onAddTokens,
  onUploadAsset,
  onCloseMobile,
}) => {
  const [tab, setTab] = useState<'layers' | 'assets' | 'system'>('layers');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenColor, setNewTokenColor] = useState('#2563EB');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getTargetParentId = (): string | null => {
    if (selectedIds.length === 1) {
      const sel = nodes.find((n) => n.id === selectedIds[0]);
      if (sel?.type === 'frame') return sel.id;
      if (sel?.parentId) return sel.parentId;
    }
    const firstFrame = nodes.find((n) => n.type === 'frame' && n.parentId === null);
    return firstFrame ? firstFrame.id : null;
  };

  const getNodeIcon = (type: DesignNode['type']) => {
    switch (type) {
      case 'frame':
        return <Frame className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
      case 'text':
        return <TypeIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
      case 'ellipse':
        return <Circle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
      case 'line':
        return <Minus className="w-3.5 h-3.5 text-neutral-400 shrink-0" />;
      case 'path':
        return <Spline className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      case 'image':
        return <ImageIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
      case 'group':
        return <Layers className="w-3.5 h-3.5 text-neutral-400 shrink-0" />;
      default:
        return <Square className="w-3.5 h-3.5 text-neutral-400 shrink-0" />;
    }
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    const idx = nodes.findIndex((n) => n.id === id);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= nodes.length) return;
    const copy = [...nodes];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    onUpdateNodes(copy, true);
  };

  const renderLayerTree = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = getChildren(nodes, parentId);
    // Display top-most layers first like Figma
    const ordered = [...children].reverse();
    return ordered.map((node) => {
      const hasKids = nodes.some((n) => n.parentId === node.id);
      const isCollapsed = collapsed[node.id];
      const isSelected = selectedIds.includes(node.id);

      return (
        <div key={node.id}>
          <div
            onClick={(e) => {
              if (e.shiftKey) {
                onSelectIds(
                  isSelected ? selectedIds.filter((id) => id !== node.id) : [...selectedIds, node.id]
                );
              } else {
                onSelectIds([node.id]);
              }
            }}
            onDoubleClick={() => setRenamingId(node.id)}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex items-center justify-between pr-2 py-1.5 text-xs cursor-pointer transition-colors ${
              isSelected
                ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {hasKids ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCollapsed((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                  }}
                  className="p-0.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              {getNodeIcon(node.type)}
              {renamingId === node.id ? (
                <input
                  autoFocus
                  value={node.name}
                  onChange={(e) =>
                    onUpdateNodes(
                      nodes.map((n) => (n.id === node.id ? { ...n, name: e.target.value } : n)),
                      false
                    )
                  }
                  onBlur={() => {
                    setRenamingId(null);
                    onUpdateNodes(nodes, true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setRenamingId(null);
                      onUpdateNodes(nodes, true);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-[#0B0D11] border border-blue-500 rounded px-1 py-0.5 text-xs w-28 outline-none"
                />
              ) : (
                <span className={`truncate ${!node.visible ? 'opacity-40 line-through' : ''}`}>
                  {node.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <button
                title="Move Up"
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayer(node.id, 1);
                }}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                title="Move Down"
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayer(node.id, -1);
                }}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                title={node.visible ? 'Hide' : 'Show'}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateNodes(
                    nodes.map((n) => (n.id === node.id ? { ...n, visible: !n.visible } : n)),
                    true
                  );
                }}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                {node.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
              <button
                title={node.locked ? 'Unlock' : 'Lock'}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateNodes(
                    nodes.map((n) => (n.id === node.id ? { ...n, locked: !n.locked } : n)),
                    true
                  );
                }}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                {node.locked ? <Lock className="w-3 h-3 text-amber-500" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
          </div>
          {hasKids && !isCollapsed && renderLayerTree(node.id, depth + 1)}
        </div>
      );
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type === 'image/svg+xml' || file.name.endsWith('.svg')) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result ?? '');
        const match = text.match(/d="([^"]+)"/);
        const parentId = getTargetParentId();
        if (match && match[1]) {
          const newId = generateId('svg');
          const pathNode = makeNode({
            id: newId,
            name: file.name.replace(/\.svg$/i, ''),
            type: 'path',
            parentId,
            x: 40,
            y: 40,
            width: 48,
            height: 48,
            fill: { type: 'solid', color: 'transparent', opacity: 1 },
            stroke: '#38BDF8',
            strokeWidth: 2,
            svgPath: match[1],
            viewBoxSize: 24,
          });
          onUpdateNodes([...nodes, pathNode], true);
          onSelectIds([newId]);
        }
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const parentId = getTargetParentId();
      const asset: CustomAsset = {
        id: generateId('asset'),
        name: file.name,
        dataUrl,
        createdAt: new Date().toISOString(),
      };
      const imgNode = makeNode({
        id: generateId('img'),
        name: file.name,
        type: 'image',
        parentId,
        x: 32,
        y: 32,
        width: 240,
        height: 180,
        fill: { type: 'solid', color: 'transparent', opacity: 1 },
        cornerRadius: 12,
        imageUrl: dataUrl,
        objectFit: 'cover',
      });
      onUploadAsset(asset, imgNode);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const masterComponents = nodes.filter((n) => n.isComponentMaster);

  return (
    <aside className="w-64 h-full flex flex-col bg-white dark:bg-[#13161C] border-r border-neutral-200 dark:border-[#262B36] shrink-0">
      {/* Segmented Tabs */}
      <div className="p-2 border-b border-neutral-200 dark:border-[#262B36] flex items-center justify-between gap-1">
        <div className="flex flex-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0B0D11]">
          {(['layers', 'assets', 'system'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                tab === t
                  ? 'bg-white dark:bg-[#1B1F27] text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="lg:hidden px-2 py-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            Done
          </button>
        )}
      </div>

      {/* Layers Tab */}
      {tab === 'layers' && (
        <div className="flex-1 flex flex-col min-h-0">
          {selectedIds.length >= 2 && (
            <div className="px-2.5 py-2 border-b border-neutral-200 dark:border-[#262B36] flex flex-wrap gap-1">
              <span className="text-[11px] text-neutral-500 w-full mb-0.5">Boolean Operations</span>
              {(['union', 'subtract', 'intersect'] as const).map((op) => (
                <button
                  key={op}
                  onClick={() => {
                    const res = booleanCombineNodes(nodes, selectedIds, op);
                    if (res.createdId) {
                      onUpdateNodes(res.nodes, true);
                      onSelectIds([res.createdId]);
                    }
                  }}
                  className="px-2 py-1 text-[11px] rounded bg-neutral-100 dark:bg-[#1B1F27] hover:bg-blue-600 hover:text-white text-neutral-700 dark:text-neutral-300 capitalize transition-colors"
                >
                  {op}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-1">
            {nodes.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                No layers yet. Select Frame (F) or Rectangle (R) to start designing.
              </div>
            ) : (
              renderLayerTree(null)
            )}
          </div>
        </div>
      )}

      {/* Assets Tab */}
      {tab === 'assets' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">Custom Uploads</span>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-blue-600 hover:bg-blue-500 text-white whitespace-nowrap"
              >
                <Upload className="w-3 h-3" />
                Upload
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.svg"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
            {customAssets.length > 0 && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {customAssets.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      const parentId = getTargetParentId();
                      const node = makeNode({
                        id: generateId('img'),
                        name: a.name,
                        type: 'image',
                        parentId,
                        x: 24,
                        y: 24,
                        width: 180,
                        height: 120,
                        fill: { type: 'solid', color: 'transparent' },
                        cornerRadius: 10,
                        imageUrl: a.dataUrl,
                        objectFit: 'cover',
                      });
                      onUpdateNodes([...nodes, node], true);
                      onSelectIds([node.id]);
                    }}
                    className="p-1.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 bg-neutral-50 dark:bg-[#1B1F27] text-left"
                  >
                    <img
                      src={a.dataUrl}
                      alt={a.name}
                      className="w-full h-14 object-cover rounded mb-1"
                    />
                    <span className="block text-[10px] truncate text-neutral-600 dark:text-neutral-300">
                      {a.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
              UI Components
            </h4>
            <div className="space-y-1.5">
              {UI_COMPONENT_LIBRARY.map((comp) => (
                <button
                  key={comp.id}
                  onClick={() => {
                    const parentId = getTargetParentId();
                    const created = comp.build(parentId, 24, 60, () => generateId('comp'));
                    onUpdateNodes([...nodes, ...created], true);
                    onSelectIds([created[0].id]);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 bg-neutral-50 dark:bg-[#1B1F27] text-left flex items-center justify-between transition-colors"
                >
                  <div>
                    <div className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                      {comp.name}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {comp.category} · {comp.width}×{comp.height}
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-neutral-400" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
              Vector Icon Library
            </h4>
            <div className="grid grid-cols-4 gap-1.5">
              {VECTOR_ICON_LIBRARY.map((icon) => (
                <button
                  key={icon.id}
                  title={icon.name}
                  onClick={() => {
                    const parentId = getTargetParentId();
                    const id = generateId('icon');
                    const node = makeNode({
                      id,
                      name: `${icon.name} Icon`,
                      type: 'path',
                      parentId,
                      x: 40,
                      y: 40,
                      width: 28,
                      height: 28,
                      fill: { type: 'solid', color: 'transparent', opacity: 1 },
                      stroke: '#F8FAFC',
                      strokeWidth: 2,
                      svgPath: icon.path,
                      viewBoxSize: 24,
                    });
                    onUpdateNodes([...nodes, node], true);
                    onSelectIds([id]);
                  }}
                  className="h-11 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 bg-neutral-50 dark:bg-[#1B1F27] flex items-center justify-center text-neutral-700 dark:text-neutral-200 transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={icon.path} />
                  </svg>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
              Color Palettes
            </h4>
            <div className="space-y-2">
              {CURATED_PALETTES.map((pal) => (
                <div
                  key={pal.name}
                  className="p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#1B1F27]"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-medium text-neutral-800 dark:text-neutral-200">
                      {pal.name}
                    </span>
                    <button
                      onClick={() => {
                        const nextTokens: DesignToken[] = pal.colors.map((c, idx) => ({
                          id: generateId('tok'),
                          name: `${pal.name} ${idx + 1}`,
                          category: 'color',
                          value: c,
                        }));
                        onAddTokens(nextTokens);
                        setTab('system');
                      }}
                      className="text-[10px] text-blue-500 hover:underline"
                    >
                      Save Tokens
                    </button>
                  </div>
                  <div className="flex gap-1">
                    {pal.colors.map((hex) => (
                      <button
                        key={hex}
                        title={`Apply ${hex} to selection`}
                        onClick={() => {
                          if (selectedIds.length === 0) return;
                          onUpdateNodes(
                            nodes.map((n) => {
                              if (!selectedIds.includes(n.id)) return n;
                              if (n.type === 'text') return { ...n, textColor: hex };
                              return { ...n, fill: { ...n.fill, type: 'solid', color: hex } };
                            }),
                            true
                          );
                        }}
                        style={{ backgroundColor: hex }}
                        className="flex-1 h-5 rounded border border-black/15 hover:scale-105 transition-transform"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
              Typography Collections
            </h4>
            <div className="space-y-1.5">
              {TYPOGRAPHY_COLLECTIONS.map((col) => (
                <button
                  key={col.name}
                  onClick={() => {
                    onUpdateNodes(
                      nodes.map((n) =>
                        selectedIds.includes(n.id) && n.type === 'text'
                          ? { ...n, fontFamily: col.heading }
                          : n
                      ),
                      true
                    );
                  }}
                  className="w-full p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 bg-neutral-50 dark:bg-[#1B1F27] text-left"
                >
                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    {col.name}
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    {col.heading} · {col.body}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Design System & Components Tab */}
      {tab === 'system' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-blue-500" />
                Design Tokens
              </span>
            </div>
            <div className="flex gap-1.5 mb-2.5">
              <input
                type="color"
                value={newTokenColor}
                onChange={(e) => setNewTokenColor(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border border-neutral-300 dark:border-[#262B36] bg-transparent"
              />
              <input
                type="text"
                placeholder="Token name..."
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11] outline-none"
              />
              <button
                onClick={() => {
                  if (!newTokenName.trim()) return;
                  onAddTokens([
                    {
                      id: generateId('tok'),
                      name: newTokenName.trim(),
                      category: 'color',
                      value: newTokenColor,
                    },
                  ]);
                  setNewTokenName('');
                }}
                className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs"
              >
                Add
              </button>
            </div>

            {tokens.length === 0 ? (
              <p className="text-[11px] text-neutral-500">No tokens yet. Add a color token above or save a palette.</p>
            ) : (
              <div className="space-y-1.5">
                {tokens.map((tok) => (
                  <button
                    key={tok.id}
                    onClick={() => {
                      if (selectedIds.length === 0) return;
                      onUpdateNodes(
                        nodes.map((n) => {
                          if (!selectedIds.includes(n.id)) return n;
                          if (tok.category === 'color') {
                            return n.type === 'text'
                              ? { ...n, textColor: tok.value, tokenTextId: tok.id }
                              : { ...n, fill: { ...n.fill, type: 'solid', color: tok.value }, tokenFillId: tok.id };
                          }
                          return n.type === 'text'
                            ? {
                                ...n,
                                fontFamily: tok.fontFamily ?? tok.value,
                                fontSize: tok.fontSize ?? n.fontSize,
                                fontWeight: tok.fontWeight ?? n.fontWeight,
                              }
                            : n;
                        }),
                        true
                      );
                    }}
                    className="w-full px-2 py-1.5 rounded border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 flex items-center justify-between text-xs bg-neutral-50 dark:bg-[#1B1F27]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {tok.category === 'color' ? (
                        <span
                          className="w-3.5 h-3.5 rounded border border-black/20 shrink-0"
                          style={{ backgroundColor: tok.value }}
                        />
                      ) : (
                        <TypeIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span className="truncate text-neutral-800 dark:text-neutral-200">{tok.name}</span>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-500 uppercase">{tok.value}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2 flex items-center gap-1.5">
              <Component className="w-3.5 h-3.5 text-blue-500" />
              Reusable Components
            </h4>
            {masterComponents.length === 0 ? (
              <p className="text-[11px] text-neutral-500">
                Right-click any layer on the canvas and choose Create Component to reuse it across frames.
              </p>
            ) : (
              <div className="space-y-1.5">
                {masterComponents.map((comp) => (
                  <div
                    key={comp.id}
                    className="p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#1B1F27] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate text-neutral-800 dark:text-neutral-200">
                        {comp.name}
                      </div>
                      <div className="text-[10px] text-neutral-500 tabular-nums">
                        {comp.width}×{comp.height}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          const parentId = getTargetParentId();
                          const instance = {
                            ...structuredClone(comp),
                            id: generateId('inst'),
                            name: `${comp.name} Instance`,
                            isComponentMaster: false,
                            componentMasterId: comp.id,
                            parentId,
                            x: 36,
                            y: 36,
                          };
                          onUpdateNodes([...nodes, instance], true);
                          onSelectIds([instance.id]);
                        }}
                        className="px-2 py-1 text-[11px] rounded bg-blue-600 hover:bg-blue-500 text-white"
                      >
                        Insert
                      </button>
                      <button
                        title="Unmark component"
                        onClick={() =>
                          onUpdateNodes(
                            nodes.map((n) => (n.id === comp.id ? { ...n, isComponentMaster: false } : n)),
                            true
                          )
                        }
                        className="p-1 text-neutral-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
