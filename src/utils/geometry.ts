import { DesignNode, SnapGuide, VectorPoint } from '../types/design';

export function generateId(prefix = 'node'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36).slice(-4)}`;
}

export function getChildren(nodes: DesignNode[], parentId: string | null): DesignNode[] {
  return nodes.filter((n) => n.parentId === parentId);
}

export function getAbsolutePosition(nodes: DesignNode[], node: DesignNode): { x: number; y: number } {
  let x = node.x;
  let y = node.y;
  let currentParentId = node.parentId;
  let guard = 0;
  while (currentParentId && guard < 20) {
    const parent = nodes.find((n) => n.id === currentParentId);
    if (!parent) break;
    x += parent.x;
    y += parent.y;
    currentParentId = parent.parentId;
    guard++;
  }
  return { x, y };
}

export function pointsToSvgPath(points: VectorPoint[], closed = false): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const prev = points[i - 1];
    if (p.cx1 !== undefined && p.cy1 !== undefined && prev.cx2 !== undefined && prev.cy2 !== undefined) {
      d += ` C ${prev.cx2.toFixed(1)} ${prev.cy2.toFixed(1)}, ${p.cx1.toFixed(1)} ${p.cy1.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    } else if (p.cx1 !== undefined && p.cy1 !== undefined) {
      d += ` Q ${p.cx1.toFixed(1)} ${p.cy1.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    } else {
      d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
  }
  if (closed && points.length > 2) {
    d += ' Z';
  }
  return d;
}

export function applyAutoLayout(nodes: DesignNode[], frameId: string): DesignNode[] {
  const frame = nodes.find((n) => n.id === frameId);
  if (!frame || !frame.autoLayout?.enabled) return nodes;

  const cfg = frame.autoLayout;
  const children = nodes.filter((n) => n.parentId === frameId && n.visible);
  if (children.length === 0) return nodes;

  let cursorX = cfg.paddingLeft;
  let cursorY = cfg.paddingTop;

  const updatedCoords = new Map<string, { x: number; y: number }>();

  for (const child of children) {
    if (cfg.direction === 'vertical') {
      let xPos = cfg.paddingLeft;
      const availWidth = Math.max(0, frame.width - cfg.paddingLeft - cfg.paddingRight);
      if (cfg.alignItems === 'center') {
        xPos = cfg.paddingLeft + (availWidth - child.width) / 2;
      } else if (cfg.alignItems === 'end') {
        xPos = frame.width - cfg.paddingRight - child.width;
      }
      updatedCoords.set(child.id, { x: Math.round(xPos), y: Math.round(cursorY) });
      cursorY += child.height + cfg.gap;
    } else {
      let yPos = cfg.paddingTop;
      const availHeight = Math.max(0, frame.height - cfg.paddingTop - cfg.paddingBottom);
      if (cfg.alignItems === 'center') {
        yPos = cfg.paddingTop + (availHeight - child.height) / 2;
      } else if (cfg.alignItems === 'end') {
        yPos = frame.height - cfg.paddingBottom - child.height;
      }
      updatedCoords.set(child.id, { x: Math.round(cursorX), y: Math.round(yPos) });
      cursorX += child.width + cfg.gap;
    }
  }

  return nodes.map((n) => {
    const next = updatedCoords.get(n.id);
    return next ? { ...n, x: next.x, y: next.y } : n;
  });
}

export function alignSelectedNodes(
  nodes: DesignNode[],
  selectedIds: string[],
  mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
): DesignNode[] {
  if (selectedIds.length === 0) return nodes;
  const selected = nodes.filter((n) => selectedIds.includes(n.id));
  if (selected.length === 0) return nodes;

  // If 1 node selected inside a parent frame, align to parent bounds!
  if (selected.length === 1 && selected[0].parentId) {
    const child = selected[0];
    const parent = nodes.find((n) => n.id === child.parentId);
    if (!parent) return nodes;
    return nodes.map((n) => {
      if (n.id !== child.id) return n;
      switch (mode) {
        case 'left':
          return { ...n, x: 0 };
        case 'center':
          return { ...n, x: Math.round((parent.width - n.width) / 2) };
        case 'right':
          return { ...n, x: Math.round(parent.width - n.width) };
        case 'top':
          return { ...n, y: 0 };
        case 'middle':
          return { ...n, y: Math.round((parent.height - n.height) / 2) };
        case 'bottom':
          return { ...n, y: Math.round(parent.height - n.height) };
      }
    });
  }

  const minX = Math.min(...selected.map((n) => n.x));
  const maxX = Math.max(...selected.map((n) => n.x + n.width));
  const minY = Math.min(...selected.map((n) => n.y));
  const maxY = Math.max(...selected.map((n) => n.y + n.height));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  return nodes.map((n) => {
    if (!selectedIds.includes(n.id)) return n;
    switch (mode) {
      case 'left':
        return { ...n, x: minX };
      case 'center':
        return { ...n, x: Math.round(midX - n.width / 2) };
      case 'right':
        return { ...n, x: Math.round(maxX - n.width) };
      case 'top':
        return { ...n, y: minY };
      case 'middle':
        return { ...n, y: Math.round(midY - n.height / 2) };
      case 'bottom':
        return { ...n, y: Math.round(maxY - n.height) };
    }
  });
}

export function distributeSelectedNodes(
  nodes: DesignNode[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical'
): DesignNode[] {
  if (selectedIds.length < 3) return nodes;
  const selected = [...nodes.filter((n) => selectedIds.includes(n.id))];
  if (axis === 'horizontal') {
    selected.sort((a, b) => a.x - b.x);
    const totalW = selected.reduce((acc, n) => acc + n.width, 0);
    const span = selected[selected.length - 1].x + selected[selected.length - 1].width - selected[0].x;
    const gap = (span - totalW) / (selected.length - 1);
    let cursor = selected[0].x;
    const map = new Map<string, number>();
    for (const n of selected) {
      map.set(n.id, Math.round(cursor));
      cursor += n.width + gap;
    }
    return nodes.map((n) => (map.has(n.id) ? { ...n, x: map.get(n.id)! } : n));
  } else {
    selected.sort((a, b) => a.y - b.y);
    const totalH = selected.reduce((acc, n) => acc + n.height, 0);
    const span = selected[selected.length - 1].y + selected[selected.length - 1].height - selected[0].y;
    const gap = (span - totalH) / (selected.length - 1);
    let cursor = selected[0].y;
    const map = new Map<string, number>();
    for (const n of selected) {
      map.set(n.id, Math.round(cursor));
      cursor += n.height + gap;
    }
    return nodes.map((n) => (map.has(n.id) ? { ...n, y: map.get(n.id)! } : n));
  }
}

export function computeSnapGuides(
  movingNode: DesignNode,
  nextX: number,
  nextY: number,
  nodes: DesignNode[],
  threshold = 6
): { x: number; y: number; guides: SnapGuide[] } {
  const siblings = nodes.filter(
    (n) => n.id !== movingNode.id && n.parentId === movingNode.parentId && n.visible
  );
  const parent = movingNode.parentId ? nodes.find((n) => n.id === movingNode.parentId) : null;

  const movingAbsParent = parent ? getAbsolutePosition(nodes, parent) : { x: 0, y: 0 };

  const xTargets: number[] = [];
  const yTargets: number[] = [];

  if (parent) {
    xTargets.push(0, parent.width / 2, parent.width);
    yTargets.push(0, parent.height / 2, parent.height);
  }

  for (const sib of siblings) {
    xTargets.push(sib.x, sib.x + sib.width / 2, sib.x + sib.width);
    yTargets.push(sib.y, sib.y + sib.height / 2, sib.y + sib.height);
  }

  let snappedX = nextX;
  let snappedY = nextY;
  const guides: SnapGuide[] = [];

  const mLeft = nextX;
  const mCenterX = nextX + movingNode.width / 2;
  const mRight = nextX + movingNode.width;

  for (const tx of xTargets) {
    if (Math.abs(mLeft - tx) <= threshold) {
      snappedX = tx;
      guides.push({ orientation: 'vertical', position: movingAbsParent.x + tx });
      break;
    }
    if (Math.abs(mCenterX - tx) <= threshold) {
      snappedX = tx - movingNode.width / 2;
      guides.push({ orientation: 'vertical', position: movingAbsParent.x + tx });
      break;
    }
    if (Math.abs(mRight - tx) <= threshold) {
      snappedX = tx - movingNode.width;
      guides.push({ orientation: 'vertical', position: movingAbsParent.x + tx });
      break;
    }
  }

  const mTop = nextY;
  const mCenterY = nextY + movingNode.height / 2;
  const mBottom = nextY + movingNode.height;

  for (const ty of yTargets) {
    if (Math.abs(mTop - ty) <= threshold) {
      snappedY = ty;
      guides.push({ orientation: 'horizontal', position: movingAbsParent.y + ty });
      break;
    }
    if (Math.abs(mCenterY - ty) <= threshold) {
      snappedY = ty - movingNode.height / 2;
      guides.push({ orientation: 'horizontal', position: movingAbsParent.y + ty });
      break;
    }
    if (Math.abs(mBottom - ty) <= threshold) {
      snappedY = ty - movingNode.height;
      guides.push({ orientation: 'horizontal', position: movingAbsParent.y + ty });
      break;
    }
  }

  return { x: Math.round(snappedX), y: Math.round(snappedY), guides };
}

export function duplicateNodes(nodes: DesignNode[], targetIds: string[]): { nodes: DesignNode[]; newIds: string[] } {
  const idMap = new Map<string, string>();
  const toClone: DesignNode[] = [];

  const collect = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node || idMap.has(id)) return;
    idMap.set(id, generateId(node.type));
    toClone.push(node);
    const kids = nodes.filter((n) => n.parentId === id);
    kids.forEach((k) => collect(k.id));
  };

  targetIds.forEach(collect);

  const clones: DesignNode[] = toClone.map((node) => {
    const newId = idMap.get(node.id)!;
    const isRootOfClone = targetIds.includes(node.id);
    return {
      ...structuredClone(node),
      id: newId,
      name: `${node.name} Copy`,
      parentId: node.parentId && idMap.has(node.parentId) ? idMap.get(node.parentId)! : node.parentId,
      x: isRootOfClone ? node.x + 24 : node.x,
      y: isRootOfClone ? node.y + 24 : node.y,
    };
  });

  return {
    nodes: [...nodes, ...clones],
    newIds: targetIds.map((id) => idMap.get(id)!).filter(Boolean),
  };
}

export function deleteNodesCascade(nodes: DesignNode[], targetIds: string[]): DesignNode[] {
  const removeSet = new Set<string>();
  const mark = (id: string) => {
    if (removeSet.has(id)) return;
    removeSet.add(id);
    nodes.filter((n) => n.parentId === id).forEach((k) => mark(k.id));
  };
  targetIds.forEach(mark);
  return nodes.filter((n) => !removeSet.has(n.id));
}

export function booleanCombineNodes(
  nodes: DesignNode[],
  selectedIds: string[],
  op: 'union' | 'subtract' | 'intersect'
): { nodes: DesignNode[]; createdId: string | null } {
  const targets = nodes.filter((n) => selectedIds.includes(n.id) && (n.type === 'rect' || n.type === 'ellipse' || n.type === 'path'));
  if (targets.length < 2) return { nodes, createdId: null };

  const parentId = targets[0].parentId;
  const minX = Math.min(...targets.map((n) => n.x));
  const minY = Math.min(...targets.map((n) => n.y));
  const maxX = Math.max(...targets.map((n) => n.x + n.width));
  const maxY = Math.max(...targets.map((n) => n.y + n.height));
  const w = Math.max(10, maxX - minX);
  const h = Math.max(10, maxY - minY);

  const shapeToPath = (n: DesignNode): string => {
    const ox = n.x - minX;
    const oy = n.y - minY;
    if (n.type === 'ellipse') {
      const rx = n.width / 2;
      const ry = n.height / 2;
      const cx = ox + rx;
      const cy = oy + ry;
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    return `M ${ox} ${oy} H ${ox + n.width} V ${oy + n.height} H ${ox} Z`;
  };

  let combinedPath = '';
  if (op === 'union') {
    combinedPath = targets.map(shapeToPath).join(' ');
  } else if (op === 'subtract') {
    const base = targets[0];
    const cutters = targets.slice(1);
    combinedPath = [shapeToPath(base), ...cutters.map(shapeToPath)].join(' ');
  } else {
    // Intersect bounding box path
    const ix1 = Math.max(...targets.map((n) => n.x)) - minX;
    const iy1 = Math.max(...targets.map((n) => n.y)) - minY;
    const ix2 = Math.min(...targets.map((n) => n.x + n.width)) - minX;
    const iy2 = Math.min(...targets.map((n) => n.y + n.height)) - minY;
    if (ix2 > ix1 && iy2 > iy1) {
      combinedPath = `M ${ix1} ${iy1} H ${ix2} V ${iy2} H ${ix1} Z`;
    } else {
      combinedPath = shapeToPath(targets[0]);
    }
  }

  const createdId = generateId('bool');
  const newNode: DesignNode = {
    ...structuredClone(targets[0]),
    id: createdId,
    name: `Boolean ${op[0].toUpperCase() + op.slice(1)}`,
    type: 'path',
    parentId,
    x: minX,
    y: minY,
    width: w,
    height: h,
    svgPath: combinedPath,
    viewBoxSize: undefined,
    closedPath: true,
    strokeDasharray: op === 'subtract' ? 'evenodd' : undefined,
  };

  const remaining = nodes.filter((n) => !targets.some((t) => t.id === n.id));
  return { nodes: [...remaining, newNode], createdId };
}
