export type DesignNodeType =
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'text'
  | 'image'
  | 'path'
  | 'group';

export type ToolType =
  | 'select'
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'text'
  | 'pen'
  | 'pencil'
  | 'image'
  | 'hand';

export type EditorMode = 'design' | 'prototype' | 'ai' | 'export';

export interface FillConfig {
  type: 'solid' | 'linear';
  color: string;
  gradientTo?: string;
  gradientAngle?: number;
  opacity?: number;
}

export interface ShadowConfig {
  enabled: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export interface AutoLayoutConfig {
  enabled: boolean;
  direction: 'vertical' | 'horizontal';
  gap: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  alignItems: 'start' | 'center' | 'end';
}

export interface ConstraintsConfig {
  horizontal: 'left' | 'right' | 'center' | 'scale';
  vertical: 'top' | 'bottom' | 'center' | 'scale';
}

export interface PrototypeLink {
  targetFrameId: string;
  trigger: 'tap' | 'drag' | 'hover';
  transition: 'instant' | 'slide-left' | 'slide-up' | 'dissolve';
  durationMs: number;
  overlay?: boolean;
}

export interface VectorPoint {
  x: number;
  y: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
}

export interface DesignNode {
  id: string;
  name: string;
  type: DesignNodeType;
  parentId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  fill: FillConfig;
  stroke: string;
  strokeWidth: number;
  strokeDasharray?: string;
  cornerRadius: number;
  shadow?: ShadowConfig;
  clipContent?: boolean;
  mask?: boolean;
  autoLayout?: AutoLayoutConfig;
  constraints?: ConstraintsConfig;
  // Text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right';
  textColor?: string;
  // Image properties
  imageUrl?: string;
  objectFit?: 'cover' | 'contain';
  // Vector / Path properties
  svgPath?: string;
  vectorPoints?: VectorPoint[];
  closedPath?: boolean;
  viewBoxSize?: number;
  // Frame device metadata
  devicePreset?: string;
  scrollable?: boolean;
  // Components & Tokens
  isComponentMaster?: boolean;
  componentMasterId?: string;
  tokenFillId?: string;
  tokenTextId?: string;
  // Interactive Prototyping
  prototype?: PrototypeLink;
}

export interface DesignToken {
  id: string;
  name: string;
  category: 'color' | 'typography';
  value: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
}

export interface CustomAsset {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

export interface DesignProject {
  id: string;
  name: string;
  category: 'mobile' | 'web' | 'dashboard' | 'wireframe';
  description: string;
  updatedAt: string;
  createdAt: string;
  canvasBackground: string;
  nodes: DesignNode[];
  tokens: DesignToken[];
  customAssets: CustomAsset[];
}

export interface DevicePreset {
  id: string;
  name: string;
  category: 'Android' | 'iOS' | 'Web' | 'Custom';
  width: number;
  height: number;
}

export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
}

export interface AiCritiqueResult {
  summary: string;
  accessibilityIssues: {
    elementId?: string;
    elementName?: string;
    severity: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    fixPatch?: {
      fill?: string;
      textColor?: string;
      fontSize?: number;
      height?: number;
      width?: number;
    };
  }[];
  layoutSuggestions: {
    title: string;
    detail: string;
  }[];
  paletteSuggestion: {
    name: string;
    colors: string[];
  };
  typographySuggestion: {
    headingFont: string;
    bodyFont: string;
    rationale: string;
  };
}
