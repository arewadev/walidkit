import React, { useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Share2, X } from 'lucide-react';
import { DesignNode } from '../types/design';
import { getChildren } from '../utils/geometry';

interface PrototypePlayerModalProps {
  nodes: DesignNode[];
  initialFrameId?: string;
  onClose: () => void;
}

export const PrototypePlayerModal: React.FC<PrototypePlayerModalProps> = ({
  nodes,
  initialFrameId,
  onClose,
}) => {
  const frames = nodes.filter((n) => n.type === 'frame' && n.parentId === null);
  const startId = initialFrameId && frames.some((f) => f.id === initialFrameId) ? initialFrameId : frames[0]?.id ?? '';
  const [history, setHistory] = useState<string[]>(startId ? [startId] : []);
  const [transitionType, setTransitionType] = useState<'instant' | 'slide-left' | 'slide-up' | 'dissolve'>('instant');
  const [animating, setAnimating] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const currentFrameId = history[history.length - 1];
  const activeFrame = frames.find((f) => f.id === currentFrameId);

  const navigateTo = (targetId: string, transition: 'instant' | 'slide-left' | 'slide-up' | 'dissolve') => {
    if (!frames.some((f) => f.id === targetId)) return;
    setTransitionType(transition);
    setAnimating(true);
    setHistory((prev) => [...prev, targetId]);
    setTimeout(() => setAnimating(false), 260);
  };

  const renderInteractiveNode = (node: DesignNode): React.ReactNode => {
    if (!node.visible) return null;
    const children = getChildren(nodes, node.id);
    const hasLink = !!node.prototype?.targetFrameId;

    const backgroundStyle =
      node.fill.type === 'linear' && node.fill.gradientTo
        ? `linear-gradient(${node.fill.gradientAngle ?? 135}deg, ${node.fill.color}, ${node.fill.gradientTo})`
        : node.fill.color;

    const shadowCss = node.shadow?.enabled
      ? `${node.shadow.x}px ${node.shadow.y}px ${node.shadow.blur}px ${node.shadow.spread}px ${node.shadow.color}`
      : undefined;

    return (
      <div
        key={node.id}
        onClick={(e) => {
          if (hasLink) {
            e.stopPropagation();
            navigateTo(node.prototype!.targetFrameId, node.prototype!.transition);
          }
        }}
        style={{
          position: 'absolute',
          left: node.x,
          top: node.y,
          width: node.width,
          height: node.height,
          transform: node.rotation ? `rotate(${node.rotation}deg)` : undefined,
          opacity: node.opacity,
          borderRadius: node.type === 'ellipse' ? '9999px' : `${node.cornerRadius}px`,
          background: node.type === 'text' || node.type === 'path' || node.type === 'line' ? 'transparent' : backgroundStyle,
          border:
            node.type !== 'line' && node.type !== 'path' && node.strokeWidth > 0 && node.stroke !== 'transparent'
              ? `${node.strokeWidth}px solid ${node.stroke}`
              : undefined,
          boxShadow: shadowCss,
          cursor: hasLink ? 'pointer' : 'default',
        }}
        className={hasLink ? 'hover:brightness-110 transition-[filter]' : ''}
      >
        {node.type === 'text' && (
          <div
            style={{
              width: '100%',
              height: '100%',
              fontFamily: node.fontFamily ?? 'DM Sans',
              fontSize: node.fontSize ?? 16,
              fontWeight: node.fontWeight ?? 500,
              lineHeight: node.lineHeight ?? 1.35,
              color: node.textColor ?? '#FFFFFF',
              textAlign: node.textAlign ?? 'left',
              whiteSpace: 'pre-wrap',
            }}
          >
            {node.text}
          </div>
        )}
        {node.type === 'line' && (
          <svg width="100%" height="100%" className="overflow-visible">
            <line
              x1={0}
              y1={0}
              x2={node.width}
              y2={node.height}
              stroke={node.stroke !== 'transparent' ? node.stroke : '#64748B'}
              strokeWidth={Math.max(1, node.strokeWidth || 2)}
            />
          </svg>
        )}
        {node.type === 'path' && node.svgPath && (
          <svg
            width="100%"
            height="100%"
            viewBox={node.viewBoxSize ? `0 0 ${node.viewBoxSize} ${node.viewBoxSize}` : `0 0 ${node.width} ${node.height}`}
            preserveAspectRatio="none"
          >
            <path
              d={node.svgPath}
              fill={node.fill.color === 'transparent' ? 'none' : node.fill.color}
              stroke={node.stroke === 'transparent' ? 'none' : node.stroke}
              strokeWidth={node.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {node.type === 'image' && node.imageUrl && (
          <img
            src={node.imageUrl}
            alt={node.name}
            referrerPolicy="no-referrer"
            style={{
              width: '100%',
              height: '100%',
              objectFit: node.objectFit ?? 'cover',
              borderRadius: `${node.cornerRadius}px`,
            }}
          />
        )}
        {children.map((c) => renderInteractiveNode(c))}
      </div>
    );
  };

  // Scale down large frames cleanly to fit viewport
  const scale = activeFrame
    ? Math.min(1, (window.innerHeight - 140) / activeFrame.height, (window.innerWidth - 80) / activeFrame.width)
    : 1;

  return (
    <div className="fixed inset-0 z-50 bg-[#090B0F]/95 backdrop-blur-sm flex flex-col">
      <div className="h-14 px-5 border-b border-neutral-800 flex items-center justify-between text-neutral-200">
        <div className="flex items-center gap-3">
          <button
            disabled={history.length <= 1}
            onClick={() => setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))}
            className="p-2 rounded-lg hover:bg-neutral-800 disabled:opacity-30"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => startId && setHistory([startId])}
            className="p-2 rounded-lg hover:bg-neutral-800"
            title="Restart Flow"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium">{activeFrame?.name ?? 'Prototype'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              setCopiedShare(true);
              setTimeout(() => setCopiedShare(false), 1500);
            }}
            className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium flex items-center gap-1.5"
          >
            {copiedShare ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedShare ? 'Link Copied' : 'Share Prototype'}
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center overflow-auto p-6">
        {!activeFrame ? (
          <p className="text-sm text-neutral-400">No frames available to preview.</p>
        ) : (
          <div
            style={{
              width: activeFrame.width * scale,
              height: activeFrame.height * scale,
            }}
            className="relative flex items-center justify-center"
          >
            <div
              style={{
                width: activeFrame.width,
                height: activeFrame.height,
                transform: `scale(${scale})`,
                transformOrigin: 'center center',
                backgroundColor: activeFrame.fill.color,
                borderRadius: `${activeFrame.cornerRadius}px`,
                boxShadow: '0 24px 80px rgba(0,0,0,0.65)',
                border: '1px solid rgba(255,255,255,0.12)',
              }}
              className={`relative overflow-hidden transition-all duration-200 ${
                animating && transitionType === 'slide-left'
                  ? 'translate-x-2 opacity-90'
                  : animating && transitionType === 'slide-up'
                  ? 'translate-y-2 opacity-90'
                  : animating && transitionType === 'dissolve'
                  ? 'opacity-75'
                  : 'opacity-100 translate-x-0 translate-y-0'
              }`}
            >
              {getChildren(nodes, activeFrame.id).map((child) => renderInteractiveNode(child))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
