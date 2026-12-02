import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  Check,
  Copy,
  Download,
  Loader2,
  Play,
  Sparkles,
  Upload,
  WifiOff,
} from 'lucide-react';
import {
  AiCritiqueResult,
  DesignNode,
  DesignProject,
  DesignToken,
  EditorMode,
} from '../types/design';
import {
  alignSelectedNodes,
  applyAutoLayout,
  distributeSelectedNodes,
  generateId,
} from '../utils/geometry';
import {
  exportFrameToPdf,
  exportFrameToRaster,
  exportFrameToSvgString,
  exportProjectJson,
  generateFlutterCode,
  generateHtmlCssCode,
  generateJetpackComposeCode,
  generateReactCode,
  triggerDownload,
} from '../utils/exporters';
import { makeNode } from '../data/presets';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface InspectorPanelProps {
  project: DesignProject;
  nodes: DesignNode[];
  selectedIds: string[];
  editorMode: EditorMode;
  onUpdateNodes: (nodes: DesignNode[], recordHistory?: boolean) => void;
  onSelectIds: (ids: string[]) => void;
  onAddTokens: (tokens: DesignToken[]) => void;
  onOpenPrototypePlayer: (startFrameId?: string) => void;
  onCloseMobile?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  nodes,
  selectedIds,
  editorMode,
  onUpdateNodes,
  onSelectIds,
  onAddTokens,
  onOpenPrototypePlayer,
  onCloseMobile,
}) => {
  const isOnline = useOnlineStatus();
  const selectedNodes = nodes.filter((n) => selectedIds.includes(n.id));
  const primary = selectedNodes[0] ?? null;
  const allFrames = nodes.filter((n) => n.type === 'frame' && n.parentId === null);

  // AI Assistant state
  const [aiTab, setAiTab] = useState<'generate' | 'screenshot' | 'critique' | 'tokens'>('generate');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiDevice, setAiDevice] = useState<'android-phone' | 'android-tablet' | 'iphone' | 'desktop' | 'wireframe'>('android-phone');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [critique, setCritique] = useState<AiCritiqueResult | null>(null);
  const [tokenPrompt, setTokenPrompt] = useState('');
  const [generatedTokensRes, setGeneratedTokensRes] = useState<{
    systemName: string;
    tokens: { name: string; value: string; role: string }[];
    headingFont: string;
    bodyFont: string;
    rationale: string;
  } | null>(null);
  const screenshotInputRef = useRef<HTMLInputElement>(null);

  // Code Export state
  const [exportFrameId, setExportFrameId] = useState<string>(allFrames[0]?.id ?? '');
  const [codeLang, setCodeLang] = useState<'compose' | 'flutter' | 'react' | 'html'>('compose');
  const [copiedCode, setCopiedCode] = useState(false);

  const activeExportFrame =
    allFrames.find((f) => f.id === (primary?.type === 'frame' ? primary.id : exportFrameId)) ??
    allFrames[0] ??
    null;

  const updatePrimary = (patch: Partial<DesignNode>, recordHistory = true) => {
    if (!primary) return;
    let next = nodes.map((n) => (n.id === primary.id ? { ...n, ...patch } : n));
    if (primary.type === 'frame' && (patch.autoLayout || patch.width || patch.height)) {
      next = applyAutoLayout(next, primary.id);
    }
    onUpdateNodes(next, recordHistory);
  };

  const insertGeneratedFrameIntoCanvas = (data: {
    frameName?: string;
    backgroundColor?: string;
    width?: number;
    height?: number;
    deviceType?: string;
    elements?: Array<{
      name: string;
      type: string;
      x: number;
      y: number;
      width: number;
      height: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      cornerRadius?: number;
      opacity?: number;
      text?: string;
      fontSize?: number;
      fontWeight?: number;
      textColor?: string;
      textAlign?: 'left' | 'center' | 'right';
    }>;
  }) => {
    const maxRight = allFrames.reduce((m, f) => Math.max(m, f.x + f.width), 40);
    const frameId = generateId('ai-frame');
    const fw = data.width ?? 412;
    const fh = data.height ?? 915;

    const frameNode = makeNode({
      id: frameId,
      name: data.frameName || 'AI Generated Screen',
      type: 'frame',
      parentId: null,
      x: allFrames.length > 0 ? maxRight + 64 : 80,
      y: 80,
      width: fw,
      height: fh,
      fill: { type: 'solid', color: data.backgroundColor || '#0F172A', opacity: 1 },
      cornerRadius: fw < 500 ? 28 : 12,
      clipContent: true,
      devicePreset: data.deviceType || 'android-phone',
    });

    const childNodes: DesignNode[] = (data.elements ?? []).map((el) => {
      const validType: DesignNode['type'] =
        el.type === 'ellipse' || el.type === 'text' || el.type === 'line' ? el.type : 'rect';
      return makeNode({
        id: generateId('ai'),
        name: el.name || 'Element',
        type: validType,
        parentId: frameId,
        x: Math.round(el.x ?? 0),
        y: Math.round(el.y ?? 0),
        width: Math.max(4, Math.round(el.width ?? 100)),
        height: Math.max(2, Math.round(el.height ?? 24)),
        fill: { type: 'solid', color: validType === 'text' ? 'transparent' : el.fill || '#1E293B', opacity: 1 },
        stroke: el.stroke || 'transparent',
        strokeWidth: el.strokeWidth ?? 0,
        cornerRadius: el.cornerRadius ?? 0,
        opacity: el.opacity ?? 1,
        text: el.text,
        fontFamily: (el.fontSize ?? 14) >= 20 ? 'Plus Jakarta Sans' : 'DM Sans',
        fontSize: el.fontSize ?? 14,
        fontWeight: el.fontWeight ?? 500,
        textColor: el.textColor || '#F8FAFC',
        textAlign: el.textAlign || 'left',
      });
    });

    onUpdateNodes([...nodes, frameNode, ...childNodes], true);
    onSelectIds([frameId]);
  };

  const handleAiGenerateUi = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/generate-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiPrompt,
          targetDevice: aiDevice,
          mode: aiDevice === 'wireframe' ? 'wireframe' : 'ui',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI generation failed');
      insertGeneratedFrameIntoCanvas(json);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate design');
    } finally {
      setAiLoading(false);
    }
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setAiLoading(true);
      setAiError(null);
      try {
        const dataUrl = String(reader.result ?? '');
        const res = await fetch('/api/ai/screenshot-to-ui', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/png',
            targetWidth: 412,
            targetHeight: 915,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Screenshot conversion failed');
        insertGeneratedFrameIntoCanvas(json);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Failed to reconstruct screenshot');
      } finally {
        setAiLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRunCritique = async () => {
    const targetFrame =
      primary?.type === 'frame'
        ? primary
        : primary?.parentId
        ? nodes.find((n) => n.id === primary.parentId)
        : allFrames[0];

    if (!targetFrame) {
      setAiError('Create or select a Frame to critique.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    try {
      const children = nodes.filter((n) => n.parentId === targetFrame.id);
      const res = await fetch('/api/ai/critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frameJson: { frame: targetFrame, children },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Critique failed');
      setCritique(json);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Critique failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateTokens = async () => {
    if (!tokenPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/palette-typography', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: tokenPrompt }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Token suggestion failed');
      setGeneratedTokensRes(json);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Token suggestion failed');
    } finally {
      setAiLoading(false);
    }
  };

  const codePreview = (() => {
    if (!activeExportFrame) return '// Create or select a Frame to export code.';
    switch (codeLang) {
      case 'compose':
        return generateJetpackComposeCode(activeExportFrame, nodes);
      case 'flutter':
        return generateFlutterCode(activeExportFrame, nodes);
      case 'react':
        return generateReactCode(activeExportFrame, nodes);
      case 'html':
        return generateHtmlCssCode(activeExportFrame, nodes);
    }
  })();

  return (
    <aside className="w-80 h-full flex flex-col bg-white dark:bg-[#13161C] border-l border-neutral-200 dark:border-[#262B36] shrink-0 overflow-hidden">
      <div className="px-3 py-2.5 border-b border-neutral-200 dark:border-[#262B36] flex items-center justify-between">
        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 capitalize">
          {editorMode === 'ai'
            ? 'AI Design Assistant'
            : editorMode === 'export'
            ? 'Export & Code'
            : editorMode === 'prototype'
            ? 'Prototype Interactions'
            : primary
            ? `${primary.name}`
            : 'Canvas Properties'}
        </span>
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="lg:hidden px-2 py-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            Done
          </button>
        )}
      </div>

      {/* AI DESIGN ASSISTANT MODE */}
      {editorMode === 'ai' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-2 border-b border-neutral-200 dark:border-[#262B36]">
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0B0D11]">
              {[
                { id: 'generate', label: 'Text-to-UI' },
                { id: 'screenshot', label: 'Screenshot' },
                { id: 'critique', label: 'Critique' },
                { id: 'tokens', label: 'Tokens' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setAiTab(t.id as typeof aiTab)}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    aiTab === t.id
                      ? 'bg-white dark:bg-[#1B1F27] text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {!isOnline && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-400 flex items-start gap-2">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">AI Assistant Unavailable Offline</div>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Cloud AI generation requires an internet connection. All manual design, vector, prototyping, and export tools continue to work offline.
                  </p>
                </div>
              </div>
            )}

            {aiError && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
                {aiError}
              </div>
            )}

            {aiTab === 'generate' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Target Surface
                  </label>
                  <select
                    value={aiDevice}
                    onChange={(e) => setAiDevice(e.target.value as typeof aiDevice)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  >
                    <option value="android-phone">Android Phone (412×915)</option>
                    <option value="android-tablet">Android Tablet (1280×800)</option>
                    <option value="iphone">iPhone 16 (393×852)</option>
                    <option value="desktop">Desktop Web (1440×900)</option>
                    <option value="wireframe">Low-Fidelity Wireframe</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Design Prompt
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Describe the app screen, SaaS dashboard, or landing page you want to generate..."
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11] outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={handleAiGenerateUi}
                  className="w-full py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {aiLoading ? 'Generating Editable Layers...' : 'Generate Editable Screen'}
                </button>

                <div className="pt-2 border-t border-neutral-200 dark:border-[#262B36] space-y-1.5">
                  <span className="text-[11px] text-neutral-500">Quick Prompts</span>
                  {[
                    'Android EV charging tracker screen with battery gauge and nearby stations',
                    'Minimalist SaaS billing & subscription settings screen',
                    'E-commerce sneaker product detail screen with size selector and CTA',
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => setAiPrompt(sample)}
                      className="w-full text-left p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 text-[11px] text-neutral-600 dark:text-neutral-300 transition-colors"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {aiTab === 'screenshot' && (
              <div className="space-y-3">
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Upload any mobile or web UI screenshot. Gemini reconstructs its cards, shapes, colors, and typography into editable Walid Design Kit layers.
                </p>
                <button
                  disabled={aiLoading}
                  onClick={() => screenshotInputRef.current?.click()}
                  className="w-full py-8 px-4 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 hover:border-blue-500 flex flex-col items-center justify-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 transition-colors"
                >
                  {aiLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                  ) : (
                    <Upload className="w-5 h-5 text-blue-500" />
                  )}
                  <span className="font-medium">
                    {aiLoading ? 'Analyzing Screenshot...' : 'Choose Screenshot (PNG / JPG)'}
                  </span>
                </button>
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleScreenshotUpload}
                  className="hidden"
                />
              </div>
            )}

            {aiTab === 'critique' && (
              <div className="space-y-3">
                <button
                  disabled={aiLoading}
                  onClick={handleRunCritique}
                  className="w-full py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Audit Active Frame
                </button>

                {critique && (
                  <div className="space-y-3">
                    <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#1B1F27] border border-neutral-200 dark:border-[#262B36] text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {critique.summary}
                    </div>

                    {critique.accessibilityIssues.length > 0 && (
                      <div className="space-y-2">
                        <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                          Accessibility & Contrast
                        </h5>
                        {critique.accessibilityIssues.map((iss, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#1B1F27] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                                {iss.title}
                              </span>
                              <span
                                className={`text-[10px] font-mono uppercase ${
                                  iss.severity === 'high'
                                    ? 'text-red-500'
                                    : iss.severity === 'medium'
                                    ? 'text-amber-500'
                                    : 'text-emerald-500'
                                }`}
                              >
                                {iss.severity}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-500">{iss.detail}</p>
                            {iss.elementId && iss.fixPatch && (
                              <button
                                onClick={() => {
                                  onUpdateNodes(
                                    nodes.map((n) => {
                                      if (n.id !== iss.elementId) return n;
                                      return {
                                        ...n,
                                        width: iss.fixPatch?.width ?? n.width,
                                        height: iss.fixPatch?.height ?? n.height,
                                        fontSize: iss.fixPatch?.fontSize ?? n.fontSize,
                                        textColor: iss.fixPatch?.textColor ?? n.textColor,
                                        fill: iss.fixPatch?.fill
                                          ? { ...n.fill, color: iss.fixPatch.fill }
                                          : n.fill,
                                      };
                                    }),
                                    true
                                  );
                                }}
                                className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium"
                              >
                                Apply Suggested Fix
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {critique.layoutSuggestions.length > 0 && (
                      <div className="space-y-1.5">
                        <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                          Layout Recommendations
                        </h5>
                        {critique.layoutSuggestions.map((s, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg border border-neutral-200 dark:border-[#262B36] text-[11px] text-neutral-600 dark:text-neutral-300"
                          >
                            <div className="font-medium text-neutral-900 dark:text-neutral-100">{s.title}</div>
                            <div className="mt-0.5 text-neutral-500">{s.detail}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {aiTab === 'tokens' && (
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Brand mood (e.g. Precision medical dashboard)"
                  value={tokenPrompt}
                  onChange={(e) => setTokenPrompt(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                />
                <button
                  disabled={aiLoading || !tokenPrompt.trim()}
                  onClick={handleGenerateTokens}
                  className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Recommend Palette & Type
                </button>

                {generatedTokensRes && (
                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#1B1F27] space-y-2.5">
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      {generatedTokensRes.systemName}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {generatedTokensRes.headingFont} / {generatedTokensRes.bodyFont}
                    </div>
                    <div className="space-y-1">
                      {generatedTokensRes.tokens.map((t, i) => (
                        <div key={i} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded border border-black/20"
                              style={{ backgroundColor: t.value }}
                            />
                            <span>{t.name}</span>
                          </div>
                          <span className="font-mono text-[10px] text-neutral-500">{t.value}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        const mapped: DesignToken[] = generatedTokensRes.tokens.map((t) => ({
                          id: generateId('tok'),
                          name: t.name,
                          category: 'color',
                          value: t.value,
                        }));
                        onAddTokens(mapped);
                      }}
                      className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                    >
                      Save to Design System
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXPORT & CODE MODE */}
      {editorMode === 'export' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Target Frame
            </label>
            <select
              value={activeExportFrame?.id ?? ''}
              onChange={(e) => setExportFrameId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
            >
              {allFrames.length === 0 && <option value="">No frames on canvas</option>}
              {allFrames.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.width}×{f.height})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Image, Vector & Document Export
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                disabled={!activeExportFrame}
                onClick={() => activeExportFrame && exportFrameToRaster(activeExportFrame, nodes, 'png', 2)}
                className="py-2 px-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> PNG (2x)
              </button>
              <button
                disabled={!activeExportFrame}
                onClick={() => activeExportFrame && exportFrameToRaster(activeExportFrame, nodes, 'jpeg', 2)}
                className="py-2 px-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> JPG (2x)
              </button>
              <button
                disabled={!activeExportFrame}
                onClick={() => {
                  if (!activeExportFrame) return;
                  const svg = exportFrameToSvgString(activeExportFrame, nodes);
                  triggerDownload(
                    new Blob([svg], { type: 'image/svg+xml' }),
                    `${activeExportFrame.name.toLowerCase().replace(/\s+/g, '-')}.svg`
                  );
                }}
                className="py-2 px-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> SVG Vector
              </button>
              <button
                onClick={() => exportProjectJson(project)}
                className="py-2 px-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Project JSON
              </button>
            </div>
            <button
              disabled={!activeExportFrame}
              onClick={() => activeExportFrame && void exportFrameToPdf(activeExportFrame, nodes)}
              className="w-full py-2 px-2.5 rounded-lg border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 disabled:opacity-40 text-xs font-medium text-neutral-700 dark:text-neutral-200 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Offline PDF
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-[#262B36]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Production Code Export
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(codePreview);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="flex items-center gap-1 text-[11px] text-blue-500 hover:underline"
              >
                {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0B0D11]">
              {[
                { id: 'compose', label: 'Compose' },
                { id: 'flutter', label: 'Flutter' },
                { id: 'react', label: 'React' },
                { id: 'html', label: 'HTML' },
              ].map((l) => (
                <button
                  key={l.id}
                  onClick={() => setCodeLang(l.id as typeof codeLang)}
                  className={`py-1 text-[11px] font-medium rounded-md transition-colors ${
                    codeLang === l.id
                      ? 'bg-white dark:bg-[#1B1F27] text-neutral-900 dark:text-neutral-100'
                      : 'text-neutral-500'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <pre className="p-2.5 rounded-lg bg-neutral-950 text-neutral-200 font-mono text-[10px] leading-relaxed overflow-x-auto max-h-72 border border-neutral-800">
              {codePreview}
            </pre>

            <button
              disabled={!activeExportFrame}
              onClick={() => {
                const ext =
                  codeLang === 'compose'
                    ? 'kt'
                    : codeLang === 'flutter'
                    ? 'dart'
                    : codeLang === 'react'
                    ? 'tsx'
                    : 'html';
                triggerDownload(
                  new Blob([codePreview], { type: 'text/plain;charset=utf-8' }),
                  `DesignScreen.${ext}`
                );
              }}
              className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium"
            >
              Download Source File
            </button>
          </div>
        </div>
      )}

      {/* PROTOTYPE MODE */}
      {editorMode === 'prototype' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <button
            disabled={allFrames.length === 0}
            onClick={() => onOpenPrototypePlayer(primary?.type === 'frame' ? primary.id : allFrames[0]?.id)}
            className="w-full py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Play className="w-3.5 h-3.5" /> Launch Prototype Preview
          </button>

          {!primary ? (
            <p className="text-xs text-neutral-500">
              Select any button, card, or element on a screen to wire a navigation interaction to another Frame.
            </p>
          ) : (
            <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-[#262B36]">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Interaction Trigger</label>
                <select
                  value={primary.prototype?.trigger ?? 'tap'}
                  onChange={(e) =>
                    updatePrimary({
                      prototype: {
                        targetFrameId: primary.prototype?.targetFrameId ?? allFrames[0]?.id ?? '',
                        trigger: e.target.value as 'tap' | 'drag' | 'hover',
                        transition: primary.prototype?.transition ?? 'slide-left',
                        durationMs: primary.prototype?.durationMs ?? 280,
                      },
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                >
                  <option value="tap">On Tap / Click</option>
                  <option value="drag">On Drag</option>
                  <option value="hover">While Hovering</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Navigate To Frame</label>
                <select
                  value={primary.prototype?.targetFrameId ?? ''}
                  onChange={(e) => {
                    const targetFrameId = e.target.value;
                    if (!targetFrameId) {
                      updatePrimary({ prototype: undefined });
                    } else {
                      updatePrimary({
                        prototype: {
                          targetFrameId,
                          trigger: primary.prototype?.trigger ?? 'tap',
                          transition: primary.prototype?.transition ?? 'slide-left',
                          durationMs: primary.prototype?.durationMs ?? 280,
                        },
                      });
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                >
                  <option value="">None</option>
                  {allFrames
                    .filter((f) => f.id !== primary.id && f.id !== primary.parentId)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </div>

              {primary.prototype?.targetFrameId && (
                <>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Transition Animation</label>
                    <select
                      value={primary.prototype.transition}
                      onChange={(e) =>
                        updatePrimary({
                          prototype: {
                            ...primary.prototype!,
                            transition: e.target.value as 'instant' | 'slide-left' | 'slide-up' | 'dissolve',
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    >
                      <option value="slide-left">Slide Left (Push)</option>
                      <option value="slide-up">Slide Up (Modal)</option>
                      <option value="dissolve">Cross Dissolve</option>
                      <option value="instant">Instant</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Duration (ms)</label>
                    <input
                      type="number"
                      min={0}
                      max={1500}
                      step={20}
                      value={primary.prototype.durationMs}
                      onChange={(e) =>
                        updatePrimary({
                          prototype: { ...primary.prototype!, durationMs: Number(e.target.value) || 250 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* DESIGN PROPERTIES MODE */}
      {editorMode === 'design' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {!primary ? (
            <div className="text-xs text-neutral-500 space-y-3 py-4">
              <p>Select any frame, shape, path, or text element to inspect and edit its properties.</p>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#1B1F27] space-y-1.5 text-[11px]">
                <div className="font-semibold text-neutral-800 dark:text-neutral-200">Keyboard Shortcuts</div>
                <div className="flex justify-between"><span>Select / Move</span><span className="font-mono">V</span></div>
                <div className="flex justify-between"><span>Frame / Device</span><span className="font-mono">F</span></div>
                <div className="flex justify-between"><span>Rectangle / Ellipse</span><span className="font-mono">R / O</span></div>
                <div className="flex justify-between"><span>Text / Pen / Pencil</span><span className="font-mono">T / P / B</span></div>
                <div className="flex justify-between"><span>Pan Canvas</span><span className="font-mono">Space + Drag</span></div>
                <div className="flex justify-between"><span>Undo / Redo</span><span className="font-mono">Ctrl+Z / Y</span></div>
                <div className="flex justify-between"><span>Duplicate / Group</span><span className="font-mono">Ctrl+D / G</span></div>
              </div>
            </div>
          ) : (
            <>
              {/* Alignment & Distribution */}
              <div className="space-y-1.5 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                <div className="flex items-center justify-between gap-1">
                  {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((mode) => (
                    <button
                      key={mode}
                      title={`Align ${mode}`}
                      onClick={() => onUpdateNodes(alignSelectedNodes(nodes, selectedIds, mode), true)}
                      className="flex-1 py-1.5 rounded border border-neutral-200 dark:border-[#262B36] hover:border-blue-500 flex items-center justify-center text-neutral-600 dark:text-neutral-300 text-[10px] capitalize"
                    >
                      {mode === 'center' ? (
                        <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" />
                      ) : mode === 'middle' ? (
                        <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
                      ) : (
                        mode.slice(0, 1).toUpperCase()
                      )}
                    </button>
                  ))}
                </div>
                {selectedIds.length >= 3 && (
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      onClick={() => onUpdateNodes(distributeSelectedNodes(nodes, selectedIds, 'horizontal'), true)}
                      className="py-1 text-[11px] rounded border border-neutral-200 dark:border-[#262B36] hover:border-blue-500"
                    >
                      Distribute H
                    </button>
                    <button
                      onClick={() => onUpdateNodes(distributeSelectedNodes(nodes, selectedIds, 'vertical'), true)}
                      className="py-1 text-[11px] rounded border border-neutral-200 dark:border-[#262B36] hover:border-blue-500"
                    >
                      Distribute V
                    </button>
                  </div>
                )}
              </div>

              {/* Position & Dimensions */}
              <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                <span className="text-[11px] font-semibold text-neutral-500">Layout & Geometry</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'X', key: 'x', val: primary.x },
                    { label: 'Y', key: 'y', val: primary.y },
                    { label: 'W', key: 'width', val: primary.width },
                    { label: 'H', key: 'height', val: primary.height },
                    { label: 'Rot', key: 'rotation', val: primary.rotation },
                    { label: 'Rad', key: 'cornerRadius', val: primary.cornerRadius },
                  ].map((f) => (
                    <label key={f.key} className="flex items-center gap-1.5 px-2 py-1 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]">
                      <span className="text-[10px] font-mono text-neutral-400 w-6">{f.label}</span>
                      <input
                        type="number"
                        value={Math.round(f.val)}
                        onChange={(e) => updatePrimary({ [f.key]: Number(e.target.value) || 0 })}
                        className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none text-neutral-900 dark:text-neutral-100"
                      />
                    </label>
                  ))}
                </div>
                {primary.type === 'frame' && (
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={!!primary.clipContent}
                        onChange={(e) => updatePrimary({ clipContent: e.target.checked })}
                      />
                      Clip Content
                    </label>
                    <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={!!primary.scrollable}
                        onChange={(e) => updatePrimary({ scrollable: e.target.checked })}
                      />
                      Scrollable
                    </label>
                  </div>
                )}
              </div>

              {/* Constraints */}
              {primary.parentId && (
                <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                  <span className="text-[11px] font-semibold text-neutral-500">Responsive Constraints</span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={primary.constraints?.horizontal ?? 'left'}
                      onChange={(e) =>
                        updatePrimary({
                          constraints: {
                            horizontal: e.target.value as 'left' | 'right' | 'center' | 'scale',
                            vertical: primary.constraints?.vertical ?? 'top',
                          },
                        })
                      }
                      className="px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    >
                      <option value="left">H: Left</option>
                      <option value="right">H: Right</option>
                      <option value="center">H: Center</option>
                      <option value="scale">H: Scale</option>
                    </select>
                    <select
                      value={primary.constraints?.vertical ?? 'top'}
                      onChange={(e) =>
                        updatePrimary({
                          constraints: {
                            horizontal: primary.constraints?.horizontal ?? 'left',
                            vertical: e.target.value as 'top' | 'bottom' | 'center' | 'scale',
                          },
                        })
                      }
                      className="px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    >
                      <option value="top">V: Top</option>
                      <option value="bottom">V: Bottom</option>
                      <option value="center">V: Center</option>
                      <option value="scale">V: Scale</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Auto Layout for Frames */}
              {primary.type === 'frame' && (
                <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-neutral-500">Auto Layout</span>
                    <button
                      onClick={() => {
                        const enabled = !primary.autoLayout?.enabled;
                        updatePrimary({
                          autoLayout: {
                            enabled,
                            direction: primary.autoLayout?.direction ?? 'vertical',
                            gap: primary.autoLayout?.gap ?? 12,
                            paddingTop: primary.autoLayout?.paddingTop ?? 20,
                            paddingRight: primary.autoLayout?.paddingRight ?? 20,
                            paddingBottom: primary.autoLayout?.paddingBottom ?? 20,
                            paddingLeft: primary.autoLayout?.paddingLeft ?? 20,
                            alignItems: primary.autoLayout?.alignItems ?? 'start',
                          },
                        });
                      }}
                      className={`px-2 py-0.5 text-[11px] rounded font-medium ${
                        primary.autoLayout?.enabled
                          ? 'bg-blue-600 text-white'
                          : 'bg-neutral-100 dark:bg-[#1B1F27] text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {primary.autoLayout?.enabled ? 'Active' : 'Enable'}
                    </button>
                  </div>

                  {primary.autoLayout?.enabled && (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={primary.autoLayout.direction}
                        onChange={(e) =>
                          updatePrimary({
                            autoLayout: {
                              ...primary.autoLayout!,
                              direction: e.target.value as 'vertical' | 'horizontal',
                            },
                          })
                        }
                        className="px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                      >
                        <option value="vertical">Vertical</option>
                        <option value="horizontal">Horizontal</option>
                      </select>
                      <label className="flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]">
                        <span className="text-[10px] text-neutral-400">Gap</span>
                        <input
                          type="number"
                          value={primary.autoLayout.gap}
                          onChange={(e) =>
                            updatePrimary({
                              autoLayout: { ...primary.autoLayout!, gap: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]">
                        <span className="text-[10px] text-neutral-400">Pad</span>
                        <input
                          type="number"
                          value={primary.autoLayout.paddingLeft}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            updatePrimary({
                              autoLayout: {
                                ...primary.autoLayout!,
                                paddingTop: v,
                                paddingRight: v,
                                paddingBottom: v,
                                paddingLeft: v,
                              },
                            });
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none"
                        />
                      </label>
                      <select
                        value={primary.autoLayout.alignItems}
                        onChange={(e) =>
                          updatePrimary({
                            autoLayout: {
                              ...primary.autoLayout!,
                              alignItems: e.target.value as 'start' | 'center' | 'end',
                            },
                          })
                        }
                        className="px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                      >
                        <option value="start">Align Start</option>
                        <option value="center">Align Center</option>
                        <option value="end">Align End</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Typography for Text nodes */}
              {primary.type === 'text' && (
                <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                  <span className="text-[11px] font-semibold text-neutral-500">Typography</span>
                  <textarea
                    rows={2}
                    value={primary.text ?? ''}
                    onChange={(e) => updatePrimary({ text: e.target.value }, false)}
                    onBlur={() => onUpdateNodes(nodes, true)}
                    className="w-full p-2 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11] outline-none"
                  />
                  <select
                    value={primary.fontFamily ?? 'DM Sans'}
                    onChange={(e) => updatePrimary({ fontFamily: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="JetBrains Mono">JetBrains Mono</option>
                    <option value="Playfair Display">Playfair Display</option>
                    <option value="Outfit">Outfit</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]">
                      <span className="text-[10px] text-neutral-400">Size</span>
                      <input
                        type="number"
                        value={primary.fontSize ?? 16}
                        onChange={(e) => updatePrimary({ fontSize: Math.max(8, Number(e.target.value) || 16) })}
                        className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none"
                      />
                    </label>
                    <select
                      value={primary.fontWeight ?? 500}
                      onChange={(e) => updatePrimary({ fontWeight: Number(e.target.value) })}
                      className="px-2 py-1 text-xs rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    >
                      <option value={400}>Regular 400</option>
                      <option value={500}>Medium 500</option>
                      <option value={600}>SemiBold 600</option>
                      <option value={700}>Bold 700</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primary.textColor ?? '#FFFFFF'}
                      onChange={(e) => updatePrimary({ textColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer border border-neutral-300 dark:border-[#262B36]"
                    />
                    <input
                      type="text"
                      value={primary.textColor ?? '#FFFFFF'}
                      onChange={(e) => updatePrimary({ textColor: e.target.value })}
                      className="flex-1 min-w-0 px-2 py-1 text-xs font-mono rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    />
                    <div className="flex border border-neutral-200 dark:border-[#262B36] rounded overflow-hidden">
                      {(['left', 'center', 'right'] as const).map((al) => (
                        <button
                          key={al}
                          onClick={() => updatePrimary({ textAlign: al })}
                          className={`p-1.5 ${
                            (primary.textAlign ?? 'left') === al
                              ? 'bg-blue-600 text-white'
                              : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1B1F27]'
                          }`}
                        >
                          {al === 'left' ? (
                            <AlignLeft className="w-3 h-3" />
                          ) : al === 'center' ? (
                            <AlignCenter className="w-3 h-3" />
                          ) : (
                            <AlignRight className="w-3 h-3" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Fill & Opacity */}
              <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-neutral-500">Fill & Opacity</span>
                  <select
                    value={primary.fill.type}
                    onChange={(e) =>
                      updatePrimary({
                        fill: {
                          ...primary.fill,
                          type: e.target.value as 'solid' | 'linear',
                          gradientTo: primary.fill.gradientTo ?? '#0EA5E9',
                          gradientAngle: primary.fill.gradientAngle ?? 135,
                        },
                      })
                    }
                    className="text-[11px] px-1.5 py-0.5 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  >
                    <option value="solid">Solid</option>
                    <option value="linear">Gradient</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primary.fill.color === 'transparent' ? '#000000' : primary.fill.color}
                    onChange={(e) => updatePrimary({ fill: { ...primary.fill, color: e.target.value } })}
                    className="w-7 h-7 rounded cursor-pointer border border-neutral-300 dark:border-[#262B36]"
                  />
                  <input
                    type="text"
                    value={primary.fill.color}
                    onChange={(e) => updatePrimary({ fill: { ...primary.fill, color: e.target.value } })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  />
                  <button
                    onClick={() => updatePrimary({ fill: { ...primary.fill, color: 'transparent' } })}
                    className="px-2 py-1 text-[10px] rounded border border-neutral-200 dark:border-[#262B36] text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    None
                  </button>
                </div>

                {primary.fill.type === 'linear' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primary.fill.gradientTo ?? '#0EA5E9'}
                      onChange={(e) => updatePrimary({ fill: { ...primary.fill, gradientTo: e.target.value } })}
                      className="w-7 h-7 rounded cursor-pointer border border-neutral-300 dark:border-[#262B36]"
                    />
                    <input
                      type="number"
                      value={primary.fill.gradientAngle ?? 135}
                      onChange={(e) =>
                        updatePrimary({ fill: { ...primary.fill, gradientAngle: Number(e.target.value) || 0 } })
                      }
                      className="w-20 px-2 py-1 text-xs font-mono tabular-nums rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                    />
                    <span className="text-[11px] text-neutral-500">deg</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-neutral-500 w-14">Opacity</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={primary.opacity}
                    onChange={(e) => updatePrimary({ opacity: Number(e.target.value) })}
                    className="flex-1 accent-blue-600"
                  />
                  <span className="text-[11px] font-mono tabular-nums w-9 text-right">
                    {Math.round(primary.opacity * 100)}%
                  </span>
                </div>
              </div>

              {/* Stroke / Border */}
              <div className="space-y-2 pb-3 border-b border-neutral-200 dark:border-[#262B36]">
                <span className="text-[11px] font-semibold text-neutral-500">Stroke & Border</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primary.stroke === 'transparent' ? '#64748B' : primary.stroke}
                    onChange={(e) =>
                      updatePrimary({
                        stroke: e.target.value,
                        strokeWidth: primary.strokeWidth || 1,
                      })
                    }
                    className="w-7 h-7 rounded cursor-pointer border border-neutral-300 dark:border-[#262B36]"
                  />
                  <input
                    type="text"
                    value={primary.stroke}
                    onChange={(e) => updatePrimary({ stroke: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={primary.strokeWidth}
                    onChange={(e) => updatePrimary({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-14 px-2 py-1 text-xs font-mono tabular-nums rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                  />
                </div>
              </div>

              {/* Drop Shadow */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-neutral-500">Drop Shadow</span>
                  <button
                    onClick={() =>
                      updatePrimary({
                        shadow: {
                          enabled: !primary.shadow?.enabled,
                          x: primary.shadow?.x ?? 0,
                          y: primary.shadow?.y ?? 10,
                          blur: primary.shadow?.blur ?? 24,
                          spread: primary.shadow?.spread ?? 0,
                          color: primary.shadow?.color ?? 'rgba(0,0,0,0.35)',
                        },
                      })
                    }
                    className={`px-2 py-0.5 text-[11px] rounded font-medium ${
                      primary.shadow?.enabled
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 dark:bg-[#1B1F27] text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {primary.shadow?.enabled ? 'On' : 'Add'}
                  </button>
                </div>

                {primary.shadow?.enabled && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'X', key: 'x', val: primary.shadow.x },
                      { label: 'Y', key: 'y', val: primary.shadow.y },
                      { label: 'Blur', key: 'blur', val: primary.shadow.blur },
                    ].map((s) => (
                      <label
                        key={s.key}
                        className="flex items-center gap-1 px-1.5 py-1 rounded border border-neutral-200 dark:border-[#262B36] bg-neutral-50 dark:bg-[#0B0D11]"
                      >
                        <span className="text-[10px] text-neutral-400">{s.label}</span>
                        <input
                          type="number"
                          value={s.val}
                          onChange={(e) =>
                            updatePrimary({
                              shadow: { ...primary.shadow!, [s.key]: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
};
