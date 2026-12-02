import React, { useEffect, useRef, useState } from 'react';
import {
  DesignNode,
  DevicePreset,
  EditorMode,
  SnapGuide,
  ToolType,
  VectorPoint,
} from '../types/design';
import {
  computeSnapGuides,
  generateId,
  getAbsolutePosition,
  getChildren,
  pointsToSvgPath,
} from '../utils/geometry';

interface CanvasViewportProps {
  nodes: DesignNode[];
  selectedIds: string[];
  activeTool: ToolType;
  editorMode: EditorMode;
  activeDevicePreset: DevicePreset;
  zoom: number;
  pan: { x: number; y: number };
  showGrid: boolean;
  showRulers: boolean;
  snapEnabled: boolean;
  theme: 'dark' | 'light';
  onZoomChange: (zoom: number) => void;
  onPanChange: (pan: { x: number; y: number }) => void;
  onSelectIds: (ids: string[]) => void;
  onUpdateNodes: (nodes: DesignNode[], recordHistory?: boolean) => void;
  onFinishTool: () => void;
  onContextAction: (action: string, nodeId?: string) => void;
  onTriggerImageUpload: (coords: { x: number; y: number; parentId: string | null }) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  nodes,
  selectedIds,
  activeTool,
  editorMode,
  activeDevicePreset,
  zoom,
  pan,
  showGrid,
  showRulers,
  snapEnabled,
  theme,
  onZoomChange,
  onPanChange,
  onSelectIds,
  onUpdateNodes,
  onFinishTool,
  onContextAction,
  onTriggerImageUpload,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId?: string } | null>(null);

  // Drawing / dragging interaction state
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize' | 'draw' | 'marquee';
    handle?: ResizeHandle;
    startCanvas: { x: number; y: number };
    currentCanvas: { x: number; y: number };
    initialNodes: Map<string, { x: number; y: number; width: number; height: number }>;
    targetId?: string;
    hasMoved: boolean;
  } | null>(null);

  // Pen & Pencil tool state
  const [penPoints, setPenPoints] = useState<VectorPoint[]>([]);
  const [pencilPoints, setPencilPoints] = useState<VectorPoint[]>([]);
  const [isPencilDrawing, setIsPencilDrawing] = useState(false);
  const [hoverCanvasPt, setHoverCanvasPt] = useState<{ x: number; y: number } | null>(null);

  // Pinch-to-zoom touch tracking
  const touchDistRef = useRef<number | null>(null);

  const screenToCanvas = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.key === 'Enter' && activeTool === 'pen' && penPoints.length >= 2) {
        commitPenPath(false);
      }
      if (e.key === 'Escape') {
        setPenPoints([]);
        setPencilPoints([]);
        setEditingTextId(null);
        setContextMenu(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const findFrameAtPoint = (cx: number, cy: number, excludeIds: string[] = []): DesignNode | null => {
    const frames = nodes.filter(
      (n) => n.type === 'frame' && n.parentId === null && n.visible && !excludeIds.includes(n.id)
    );
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if (cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height) {
        return f;
      }
    }
    return null;
  };

  const commitPenPath = (closed: boolean) => {
    if (penPoints.length < 2) {
      setPenPoints([]);
      return;
    }
    const minX = Math.min(...penPoints.map((p) => p.x));
    const minY = Math.min(...penPoints.map((p) => p.y));
    const maxX = Math.max(...penPoints.map((p) => p.x));
    const maxY = Math.max(...penPoints.map((p) => p.y));
    const w = Math.max(8, maxX - minX);
    const h = Math.max(8, maxY - minY);

    const localPts = penPoints.map((p) => ({ ...p, x: p.x - minX, y: p.y - minY }));
    const svgPath = pointsToSvgPath(localPts, closed);
    const parent = findFrameAtPoint(minX + w / 2, minY + h / 2);

    const newId = generateId('path');
    const newNode: DesignNode = {
      id: newId,
      name: closed ? 'Vector Shape' : 'Vector Path',
      type: 'path',
      parentId: parent ? parent.id : null,
      x: Math.round(parent ? minX - parent.x : minX),
      y: Math.round(parent ? minY - parent.y : minY),
      width: Math.round(w),
      height: Math.round(h),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: { type: 'solid', color: closed ? '#3B82F6' : 'transparent', opacity: 1 },
      stroke: '#38BDF8',
      strokeWidth: 2.5,
      cornerRadius: 0,
      svgPath,
      vectorPoints: localPts,
      closedPath: closed,
    };
    onUpdateNodes([...nodes, newNode], true);
    onSelectIds([newId]);
    setPenPoints([]);
    onFinishTool();
  };

  const commitPencilPath = (pts: VectorPoint[]) => {
    if (pts.length < 2) return;
    // Simplify points slightly for smooth curves
    const simplified = pts.filter((_, i) => i === 0 || i === pts.length - 1 || i % 2 === 0);
    const minX = Math.min(...simplified.map((p) => p.x));
    const minY = Math.min(...simplified.map((p) => p.y));
    const maxX = Math.max(...simplified.map((p) => p.x));
    const maxY = Math.max(...simplified.map((p) => p.y));
    const w = Math.max(8, maxX - minX);
    const h = Math.max(8, maxY - minY);
    const localPts = simplified.map((p) => ({ x: p.x - minX, y: p.y - minY }));
    const svgPath = pointsToSvgPath(localPts, false);
    const parent = findFrameAtPoint(minX + w / 2, minY + h / 2);

    const newId = generateId('pencil');
    const newNode: DesignNode = {
      id: newId,
      name: 'Freehand Stroke',
      type: 'path',
      parentId: parent ? parent.id : null,
      x: Math.round(parent ? minX - parent.x : minX),
      y: Math.round(parent ? minY - parent.y : minY),
      width: Math.round(w),
      height: Math.round(h),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: { type: 'solid', color: 'transparent', opacity: 1 },
      stroke: '#38BDF8',
      strokeWidth: 3,
      cornerRadius: 0,
      svgPath,
      vectorPoints: localPts,
      closedPath: false,
    };
    onUpdateNodes([...nodes, newNode], true);
    onSelectIds([newId]);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    if (e.button === 1 || activeTool === 'hand' || spaceDown) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      return;
    }

    if (e.button !== 0) return;

    const pt = screenToCanvas(e.clientX, e.clientY);

    if (activeTool === 'image') {
      const parent = findFrameAtPoint(pt.x, pt.y);
      onTriggerImageUpload({
        x: Math.round(parent ? pt.x - parent.x : pt.x),
        y: Math.round(parent ? pt.y - parent.y : pt.y),
        parentId: parent ? parent.id : null,
      });
      onFinishTool();
      return;
    }

    if (activeTool === 'pen') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
        if (dist < 14 / zoom) {
          commitPenPath(true);
          return;
        }
      }
      setPenPoints((prev) => [...prev, { x: pt.x, y: pt.y }]);
      return;
    }

    if (activeTool === 'pencil') {
      setIsPencilDrawing(true);
      setPencilPoints([{ x: pt.x, y: pt.y }]);
      return;
    }

    if (activeTool === 'select') {
      setEditingTextId(null);
      onSelectIds([]);
      setDragState({
        mode: 'marquee',
        startCanvas: pt,
        currentCanvas: pt,
        initialNodes: new Map(),
        hasMoved: false,
      });
      return;
    }

    // Shape / Frame / Text draw start
    setDragState({
      mode: 'draw',
      startCanvas: pt,
      currentCanvas: pt,
      initialNodes: new Map(),
      hasMoved: false,
    });
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: DesignNode) => {
    if (activeTool !== 'select' || spaceDown) return;
    e.stopPropagation();
    setContextMenu(null);
    if (node.locked) {
      onSelectIds([node.id]);
      return;
    }

    const pt = screenToCanvas(e.clientX, e.clientY);
    let nextSelected = selectedIds;

    if (e.shiftKey) {
      nextSelected = selectedIds.includes(node.id)
        ? selectedIds.filter((id) => id !== node.id)
        : [...selectedIds, node.id];
      onSelectIds(nextSelected);
    } else if (!selectedIds.includes(node.id)) {
      nextSelected = [node.id];
      onSelectIds(nextSelected);
    }

    const initialMap = new Map<string, { x: number; y: number; width: number; height: number }>();
    nodes.forEach((n) => {
      if (nextSelected.includes(n.id)) {
        initialMap.set(n.id, { x: n.x, y: n.y, width: n.width, height: n.height });
      }
    });

    setDragState({
      mode: 'move',
      startCanvas: pt,
      currentCanvas: pt,
      initialNodes: initialMap,
      targetId: node.id,
      hasMoved: false,
    });
  };

  const handleResizePointerDown = (e: React.PointerEvent, node: DesignNode, handle: ResizeHandle) => {
    e.stopPropagation();
    if (node.locked) return;
    const pt = screenToCanvas(e.clientX, e.clientY);
    const initialMap = new Map<string, { x: number; y: number; width: number; height: number }>();
    initialMap.set(node.id, { x: node.x, y: n.ySafe(node.y), width: node.width, height: node.height });

    setDragState({
      mode: 'resize',
      handle,
      startCanvas: pt,
      currentCanvas: pt,
      initialNodes: initialMap,
      targetId: node.id,
      hasMoved: false,
    });
  };

  const n = { ySafe: (v: number) => v };

  const handlePointerMove = (e: React.PointerEvent) => {
    const pt = screenToCanvas(e.clientX, e.clientY);
    setHoverCanvasPt(pt);

    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      onPanChange({
        x: panStartRef.current.panX + dx,
        y: panStartRef.current.panY + dy,
      });
      return;
    }

    if (isPencilDrawing) {
      setPencilPoints((prev) => [...prev, { x: pt.x, y: pt.y }]);
      return;
    }

    if (!dragState) return;

    const dx = pt.x - dragState.startCanvas.x;
    const dy = pt.y - dragState.startCanvas.y;
    const moved = dragState.hasMoved || Math.hypot(dx, dy) > 2;

    if (dragState.mode === 'draw' || dragState.mode === 'marquee') {
      setDragState({ ...dragState, currentCanvas: pt, hasMoved: moved });
      return;
    }

    if (dragState.mode === 'move') {
      let adjustedDx = dx;
      let adjustedDy = dy;
      let activeGuides: SnapGuide[] = [];

      if (snapEnabled && dragState.targetId && dragState.initialNodes.size === 1) {
        const primary = nodes.find((item) => item.id === dragState.targetId);
        const init = dragState.initialNodes.get(dragState.targetId);
        if (primary && init) {
          const snapped = computeSnapGuides(primary, init.x + dx, init.y + dy, nodes);
          adjustedDx = snapped.x - init.x;
          adjustedDy = snapped.y - init.y;
          activeGuides = snapped.guides;
        }
      }
      setSnapGuides(activeGuides);

      const updated = nodes.map((item) => {
        const init = dragState.initialNodes.get(item.id);
        if (!init) return item;
        return {
          ...item,
          x: Math.round(init.x + adjustedDx),
          y: Math.round(init.y + adjustedDy),
        };
      });
      onUpdateNodes(updated, false);
      setDragState({ ...dragState, currentCanvas: pt, hasMoved: moved });
      return;
    }

    if (dragState.mode === 'resize' && dragState.targetId && dragState.handle) {
      const init = dragState.initialNodes.get(dragState.targetId);
      if (!init) return;
      let nx = init.x;
      let ny = init.y;
      let nw = init.width;
      let nh = init.height;
      const h = dragState.handle;

      if (h.includes('e')) nw = Math.max(8, init.width + dx);
      if (h.includes('s')) nh = Math.max(4, init.height + dy);
      if (h.includes('w')) {
        const nextW = Math.max(8, init.width - dx);
        nx = init.x + (init.width - nextW);
        nw = nextW;
      }
      if (h.includes('n')) {
        const nextH = Math.max(4, init.height - dy);
        ny = init.y + (init.height - nextH);
        nh = nextH;
      }

      const updated = nodes.map((item) =>
        item.id === dragState.targetId
          ? { ...item, x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) }
          : item
      );
      onUpdateNodes(updated, false);
      setDragState({ ...dragState, currentCanvas: pt, hasMoved: moved });
    }
  };

  const handlePointerUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      return;
    }

    if (isPencilDrawing) {
      setIsPencilDrawing(false);
      commitPencilPath(pencilPoints);
      setPencilPoints([]);
      return;
    }

    if (!dragState) return;
    setSnapGuides([]);

    if (dragState.mode === 'move' || dragState.mode === 'resize') {
      if (dragState.hasMoved) {
        onUpdateNodes(nodes, true);
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'marquee') {
      const x1 = Math.min(dragState.startCanvas.x, dragState.currentCanvas.x);
      const y1 = Math.min(dragState.startCanvas.y, dragState.currentCanvas.y);
      const x2 = Math.max(dragState.startCanvas.x, dragState.currentCanvas.x);
      const y2 = Math.max(dragState.startCanvas.y, dragState.currentCanvas.y);
      if (x2 - x1 > 4 && y2 - y1 > 4) {
        const hits = nodes.filter((node) => {
          if (!node.visible || node.locked) return false;
          const abs = getAbsolutePosition(nodes, node);
          return abs.x >= x1 && abs.y >= y1 && abs.x + node.width <= x2 && abs.y + node.height <= y2;
        });
        onSelectIds(hits.map((h) => h.id));
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'draw') {
      const x1 = Math.min(dragState.startCanvas.x, dragState.currentCanvas.x);
      const y1 = Math.min(dragState.startCanvas.y, dragState.currentCanvas.y);
      const rawW = Math.abs(dragState.currentCanvas.x - dragState.startCanvas.x);
      const rawH = Math.abs(dragState.currentCanvas.y - dragState.startCanvas.y);
      const clickedOnly = rawW < 8 && rawH < 8;

      if (activeTool === 'frame') {
        const w = clickedOnly ? activeDevicePreset.width : Math.round(rawW);
        const h = clickedOnly ? activeDevicePreset.height : Math.round(rawH);
        const newId = generateId('frame');
        const frameNode: DesignNode = {
          id: newId,
          name: clickedOnly ? activeDevicePreset.name : 'Custom Frame',
          type: 'frame',
          parentId: null,
          x: Math.round(x1),
          y: Math.round(y1),
          width: w,
          height: h,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: { type: 'solid', color: '#13161C', opacity: 1 },
          stroke: '#262B36',
          strokeWidth: 1,
          cornerRadius: activeDevicePreset.category === 'Android' || activeDevicePreset.category === 'iOS' ? 28 : 8,
          clipContent: true,
          devicePreset: activeDevicePreset.id,
        };
        onUpdateNodes([...nodes, frameNode], true);
        onSelectIds([newId]);
        onFinishTool();
        setDragState(null);
        return;
      }

      const w = clickedOnly ? (activeTool === 'text' ? 200 : 140) : Math.round(rawW);
      const h = clickedOnly ? (activeTool === 'text' ? 36 : activeTool === 'line' ? 2 : 100) : Math.round(rawH);
      const parent = findFrameAtPoint(x1 + w / 2, y1 + h / 2);
      const relX = Math.round(parent ? x1 - parent.x : x1);
      const relY = Math.round(parent ? y1 - parent.y : y1);

      const newId = generateId(activeTool);
      let newNode: DesignNode;

      if (activeTool === 'text') {
        newNode = {
          id: newId,
          name: 'Text Layer',
          type: 'text',
          parentId: parent ? parent.id : null,
          x: relX,
          y: relY,
          width: w,
          height: h,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: { type: 'solid', color: 'transparent', opacity: 1 },
          stroke: 'transparent',
          strokeWidth: 0,
          cornerRadius: 0,
          text: 'Double-click to edit',
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 20,
          fontWeight: 600,
          textColor: '#F8FAFC',
          textAlign: 'left',
        };
      } else if (activeTool === 'line') {
        newNode = {
          id: newId,
          name: 'Divider Line',
          type: 'line',
          parentId: parent ? parent.id : null,
          x: relX,
          y: relY,
          width: Math.max(40, w),
          height: clickedOnly ? 2 : Math.round(rawH),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: { type: 'solid', color: 'transparent', opacity: 1 },
          stroke: '#64748B',
          strokeWidth: 2,
          cornerRadius: 0,
        };
      } else {
        newNode = {
          id: newId,
          name: activeTool === 'ellipse' ? 'Ellipse' : 'Rectangle',
          type: activeTool === 'ellipse' ? 'ellipse' : 'rect',
          parentId: parent ? parent.id : null,
          x: relX,
          y: relY,
          width: w,
          height: h,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: { type: 'solid', color: '#2563EB', opacity: 1 },
          stroke: 'transparent',
          strokeWidth: 0,
          cornerRadius: activeTool === 'rect' ? 12 : 0,
        };
      }

      onUpdateNodes([...nodes, newNode], true);
      onSelectIds([newId]);
      if (activeTool === 'text') {
        setEditingTextId(newId);
      }
      onFinishTool();
      setDragState(null);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = -e.deltaY * 0.002;
      const nextZoom = Math.min(4, Math.max(0.15, Number((zoom + delta).toFixed(2))));
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const scaleRatio = nextZoom / zoom;
        onPanChange({
          x: cx - (cx - pan.x) * scaleRatio,
          y: cy - (cy - pan.y) * scaleRatio,
        });
      }
      onZoomChange(nextZoom);
    } else {
      onPanChange({
        x: pan.x - e.deltaX,
        y: pan.y - e.deltaY,
      });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (touchDistRef.current !== null) {
        const ratio = dist / touchDistRef.current;
        onZoomChange(Math.min(4, Math.max(0.2, Number((zoom * ratio).toFixed(2)))));
      }
      touchDistRef.current = dist;
    }
  };

  const handleTouchEnd = () => {
    touchDistRef.current = null;
  };

  const renderSingleNode = (node: DesignNode): React.ReactNode => {
    if (!node.visible) return null;
    const isSelected = selectedIds.includes(node.id);
    const children = getChildren(nodes, node.id);

    const backgroundStyle =
      node.fill.type === 'linear' && node.fill.gradientTo
        ? `linear-gradient(${node.fill.gradientAngle ?? 135}deg, ${node.fill.color}, ${node.fill.gradientTo})`
        : node.fill.color;

    const shadowCss = node.shadow?.enabled
      ? `${node.shadow.x}px ${node.shadow.y}px ${node.shadow.blur}px ${node.shadow.spread}px ${node.shadow.color}`
      : undefined;

    const borderCss =
      node.strokeWidth > 0 && node.stroke !== 'transparent'
        ? `${node.strokeWidth}px solid ${node.stroke}`
        : undefined;

    const isFrame = node.type === 'frame';

    return (
      <div
        key={node.id}
        onPointerDown={(e) => handleNodePointerDown(e, node)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (node.type === 'text') setEditingTextId(node.id);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!selectedIds.includes(node.id)) onSelectIds([node.id]);
          const rect = containerRef.current?.getBoundingClientRect();
          setContextMenu({
            x: e.clientX - (rect?.left ?? 0),
            y: e.clientY - (rect?.top ?? 0),
            nodeId: node.id,
          });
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
          border: node.type === 'line' || node.type === 'path' ? undefined : borderCss,
          boxShadow: shadowCss,
          overflow: isFrame && node.clipContent ? 'hidden' : 'visible',
          cursor: activeTool === 'select' ? (node.locked ? 'not-allowed' : 'move') : 'crosshair',
        }}
        className="group"
      >
        {/* Frame label above top-left */}
        {isFrame && (
          <div
            onPointerDown={(e) => handleNodePointerDown(e, node)}
            style={{ top: -24 / zoom, transform: `scale(${1 / zoom})`, transformOrigin: 'bottom left' }}
            className={`absolute left-0 flex items-center gap-2 text-xs font-medium whitespace-nowrap select-none px-1 py-0.5 rounded ${
              isSelected
                ? 'text-blue-500 font-semibold'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            <span>{node.name}</span>
            <span className="font-mono text-[10px] opacity-70 tabular-nums">
              {Math.round(node.width)}×{Math.round(node.height)}
            </span>
          </div>
        )}

        {/* Text Node */}
        {node.type === 'text' && (
          editingTextId === node.id ? (
            <textarea
              autoFocus
              value={node.text ?? ''}
              onChange={(e) => {
                onUpdateNodes(
                  nodes.map((item) => (item.id === node.id ? { ...item, text: e.target.value } : item)),
                  false
                );
              }}
              onBlur={() => {
                setEditingTextId(null);
                onUpdateNodes(nodes, true);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                height: '100%',
                fontFamily: node.fontFamily ?? 'DM Sans',
                fontSize: node.fontSize ?? 16,
                fontWeight: node.fontWeight ?? 500,
                lineHeight: node.lineHeight ?? 1.35,
                letterSpacing: node.letterSpacing ?? 0,
                color: node.textColor ?? '#FFFFFF',
                textAlign: node.textAlign ?? 'left',
                background: 'rgba(37,99,235,0.08)',
                outline: 'none',
                resize: 'none',
              }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                fontFamily: node.fontFamily ?? 'DM Sans',
                fontSize: node.fontSize ?? 16,
                fontWeight: node.fontWeight ?? 500,
                lineHeight: node.lineHeight ?? 1.35,
                letterSpacing: node.letterSpacing ? `${node.letterSpacing}px` : undefined,
                color: node.textColor ?? '#FFFFFF',
                textAlign: node.textAlign ?? 'left',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {node.text}
            </div>
          )
        )}

        {/* Line Node */}
        {node.type === 'line' && (
          <svg width="100%" height="100%" className="overflow-visible">
            <line
              x1={0}
              y1={0}
              x2={node.width}
              y2={node.height}
              stroke={node.stroke !== 'transparent' ? node.stroke : '#64748B'}
              strokeWidth={Math.max(1, node.strokeWidth || 2)}
              strokeDasharray={node.strokeDasharray}
            />
          </svg>
        )}

        {/* Vector Path / Icon Node */}
        {node.type === 'path' && node.svgPath && (
          <svg
            width="100%"
            height="100%"
            viewBox={node.viewBoxSize ? `0 0 ${node.viewBoxSize} ${node.viewBoxSize}` : `0 0 ${Math.max(1, node.width)} ${Math.max(1, node.height)}`}
            preserveAspectRatio="none"
            className="overflow-visible"
          >
            <path
              d={node.svgPath}
              fill={node.fill.color === 'transparent' ? 'none' : node.fill.color}
              fillRule={node.strokeDasharray === 'evenodd' ? 'evenodd' : 'nonzero'}
              stroke={node.stroke === 'transparent' ? 'none' : node.stroke}
              strokeWidth={node.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {/* Image Node */}
        {node.type === 'image' && (
          node.imageUrl ? (
            <img
              src={node.imageUrl}
              alt={node.name}
              referrerPolicy="no-referrer"
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: node.objectFit ?? 'cover',
                borderRadius: `${node.cornerRadius}px`,
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-neutral-800/40 text-xs text-neutral-400">
              Image
            </div>
          )
        )}

        {/* Render Nested Children */}
        {children.map((child) => renderSingleNode(child))}

        {/* Selection Bounding Box & 8 Resize Handles */}
        {isSelected && (
          <div
            style={{
              position: 'absolute',
              inset: -1 / zoom,
              border: `${1.5 / zoom}px solid #3B82F6`,
              pointerEvents: 'none',
            }}
          >
            {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as ResizeHandle[]).map((handle) => {
              const posStyle: React.CSSProperties = {
                position: 'absolute',
                width: 8 / zoom,
                height: 8 / zoom,
                backgroundColor: '#FFFFFF',
                border: `${1.5 / zoom}px solid #2563EB`,
                borderRadius: 2 / zoom,
                pointerEvents: 'auto',
                cursor:
                  handle === 'nw' || handle === 'se'
                    ? 'nwse-resize'
                    : handle === 'ne' || handle === 'sw'
                    ? 'nesw-resize'
                    : handle === 'n' || handle === 's'
                    ? 'ns-resize'
                    : 'ew-resize',
              };
              if (handle.includes('n')) posStyle.top = -4 / zoom;
              if (handle.includes('s')) posStyle.bottom = -4 / zoom;
              if (handle.includes('w')) posStyle.left = -4 / zoom;
              if (handle.includes('e')) posStyle.right = -4 / zoom;
              if (handle === 'n' || handle === 's') posStyle.left = `calc(50% - ${4 / zoom}px)`;
              if (handle === 'e' || handle === 'w') posStyle.top = `calc(50% - ${4 / zoom}px)`;

              return (
                <div
                  key={handle}
                  style={posStyle}
                  onPointerDown={(e) => handleResizePointerDown(e, node, handle)}
                />
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Prototype connection wires
  const prototypeWires =
    editorMode === 'prototype'
      ? nodes
          .filter((n) => n.prototype?.targetFrameId && n.visible)
          .map((src) => {
            const target = nodes.find((t) => t.id === src.prototype?.targetFrameId);
            if (!target) return null;
            const srcAbs = getAbsolutePosition(nodes, src);
            const tgtAbs = getAbsolutePosition(nodes, target);
            const x1 = srcAbs.x + src.width;
            const y1 = srcAbs.y + src.height / 2;
            const x2 = tgtAbs.x;
            const y2 = tgtAbs.y + Math.min(120, target.height / 2);
            const dx = Math.max(60, Math.abs(x2 - x1) * 0.45);
            const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
            return { id: `${src.id}-${target.id}`, d, x2, y2, isSelected: selectedIds.includes(src.id) };
          })
          .filter(Boolean)
      : [];

  const rootNodes = nodes.filter((node) => node.parentId === null);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onContextMenu={(e) => {
        e.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        setContextMenu({
          x: e.clientX - (rect?.left ?? 0),
          y: e.clientY - (rect?.top ?? 0),
        });
      }}
      style={{
        cursor: isPanning || activeTool === 'hand' || spaceDown ? 'grab' : activeTool === 'select' ? 'default' : 'crosshair',
        backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
      className={`relative flex-1 h-full overflow-hidden select-none touch-none ${
        theme === 'dark' ? 'bg-[#0B0D11]' : 'bg-[#EAEDF2]'
      } ${showGrid ? (theme === 'dark' ? 'canvas-dot-grid-dark' : 'canvas-dot-grid-light') : ''}`}
    >
      {/* Transformed Infinite World */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute top-0 left-0 w-0 h-0"
      >
        {rootNodes.map((node) => renderSingleNode(node))}

        {/* Smart Snap Guides */}
        {snapGuides.map((g, i) =>
          g.orientation === 'vertical' ? (
            <div
              key={`v-${i}`}
              style={{ left: g.position, top: -5000, height: 10000, width: 1 / zoom }}
              className="absolute bg-rose-500 pointer-events-none"
            />
          ) : (
            <div
              key={`h-${i}`}
              style={{ top: g.position, left: -5000, width: 10000, height: 1 / zoom }}
              className="absolute bg-rose-500 pointer-events-none"
            />
          )
        )}

        {/* Active Drag / Draw / Marquee Preview */}
        {dragState && (dragState.mode === 'draw' || dragState.mode === 'marquee') && (
          <div
            style={{
              left: Math.min(dragState.startCanvas.x, dragState.currentCanvas.x),
              top: Math.min(dragState.startCanvas.y, dragState.currentCanvas.y),
              width: Math.abs(dragState.currentCanvas.x - dragState.startCanvas.x),
              height: Math.abs(dragState.currentCanvas.y - dragState.startCanvas.y),
              borderRadius: activeTool === 'ellipse' ? '9999px' : '4px',
            }}
            className={`absolute pointer-events-none border ${
              dragState.mode === 'marquee'
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-blue-400 bg-blue-500/15'
            }`}
          />
        )}

        {/* Pen / Pencil Live Vector Path Preview */}
        {(penPoints.length > 0 || pencilPoints.length > 0) && (
          <svg className="absolute top-0 left-0 overflow-visible pointer-events-none" width="1" height="1">
            {penPoints.length > 0 && (
              <>
                <path
                  d={pointsToSvgPath(
                    hoverCanvasPt ? [...penPoints, hoverCanvasPt] : penPoints,
                    false
                  )}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={2 / zoom}
                />
                {penPoints.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={(idx === 0 ? 5.5 : 4) / zoom}
                    fill={idx === 0 ? '#3B82F6' : '#FFFFFF'}
                    stroke="#0F172A"
                    strokeWidth={1.5 / zoom}
                  />
                ))}
              </>
            )}
            {pencilPoints.length > 1 && (
              <path
                d={pointsToSvgPath(pencilPoints, false)}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={2.5 / zoom}
                strokeLinecap="round"
              />
            )}
          </svg>
        )}

        {/* Prototype Connection Wires */}
        {editorMode === 'prototype' && prototypeWires.length > 0 && (
          <svg className="absolute top-0 left-0 overflow-visible pointer-events-none" width="1" height="1">
            <defs>
              <marker id="proto-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#3B82F6" />
              </marker>
            </defs>
            {prototypeWires.map((w) =>
              w ? (
                <path
                  key={w.id}
                  d={w.d}
                  fill="none"
                  stroke={w.isSelected ? '#60A5FA' : '#3B82F6'}
                  strokeWidth={(w.isSelected ? 3 : 2) / zoom}
                  markerEnd="url(#proto-arrow)"
                />
              ) : null
            )}
          </svg>
        )}
      </div>

      {/* Horizontal & Vertical Rulers */}
      {showRulers && (
        <>
          <div className="absolute top-0 left-5 right-0 h-5 bg-white/90 dark:bg-[#13161C]/95 border-b border-neutral-200 dark:border-[#262B36] pointer-events-none flex items-end overflow-hidden z-10">
            {Array.from({ length: 24 }).map((_, i) => {
              const worldX = Math.round((i * 100 - pan.x) / zoom / 50) * 50;
              const screenX = worldX * zoom + pan.x - 20;
              return (
                <div
                  key={i}
                  style={{ left: screenX }}
                  className="absolute bottom-0 text-[9px] font-mono tabular-nums text-neutral-500 border-l border-neutral-300 dark:border-neutral-700 pl-1 h-3"
                >
                  {worldX}
                </div>
              );
            })}
          </div>
          <div className="absolute top-5 left-0 bottom-0 w-5 bg-white/90 dark:bg-[#13161C]/95 border-r border-neutral-200 dark:border-[#262B36] pointer-events-none overflow-hidden z-10">
            {Array.from({ length: 18 }).map((_, i) => {
              const worldY = Math.round((i * 100 - pan.y) / zoom / 50) * 50;
              const screenY = worldY * zoom + pan.y - 20;
              return (
                <div
                  key={i}
                  style={{ top: screenY }}
                  className="absolute left-0 text-[9px] font-mono tabular-nums text-neutral-500 border-t border-neutral-300 dark:border-neutral-700 pt-0.5 w-3"
                >
                  {worldY}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Pen Tool Hint Bar */}
      {activeTool === 'pen' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-neutral-900/90 text-neutral-100 border border-neutral-700 text-xs flex items-center gap-3 z-20">
          <span>Click to place vector points · Click first point to close</span>
          {penPoints.length >= 2 && (
            <button
              onClick={() => commitPenPath(false)}
              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium whitespace-nowrap"
            >
              Finish Path
            </button>
          )}
        </div>
      )}

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          style={{ left: Math.min(contextMenu.x, (containerRef.current?.clientWidth ?? 500) - 200), top: Math.min(contextMenu.y, (containerRef.current?.clientHeight ?? 500) - 280) }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-30 w-48 rounded-lg bg-white dark:bg-[#181C24] border border-neutral-200 dark:border-[#2D3340] shadow-xl py-1 text-xs"
        >
          {[
            { label: 'Duplicate', shortcut: 'Ctrl+D', action: 'duplicate' },
            { label: 'Copy', shortcut: 'Ctrl+C', action: 'copy' },
            { label: 'Paste', shortcut: 'Ctrl+V', action: 'paste' },
            { label: 'Group Selection', shortcut: 'Ctrl+G', action: 'group' },
            { label: 'Ungroup', shortcut: 'Ctrl+Shift+G', action: 'ungroup' },
            { label: 'Bring Forward', shortcut: ']', action: 'forward' },
            { label: 'Send Backward', shortcut: '[', action: 'backward' },
            { label: 'Create Component', shortcut: '', action: 'make-component' },
            { label: 'Delete', shortcut: 'Del', action: 'delete', danger: true },
          ].map((item) => (
            <button
              key={item.action}
              onClick={() => {
                onContextAction(item.action, contextMenu.nodeId);
                setContextMenu(null);
              }}
              className={`w-full px-3 py-1.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-[#232936] ${
                item.danger ? 'text-red-500' : 'text-neutral-800 dark:text-neutral-200'
              }`}
            >
              <span>{item.label}</span>
              {item.shortcut && <span className="text-[10px] font-mono text-neutral-400">{item.shortcut}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
