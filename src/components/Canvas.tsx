'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { IECSymbolType, Line, PowerFlowResult, PowerSystem, Transformer } from '@/types';
import type { FaultStudyResult } from '@/lib/fault';
import { anchorPoint, buildBranchRoute, hitTestHandles, insertWaypoint, midpointHandles,
  orthogonalPath, removeWaypoint, straightPath, vertexHandles,
  insertWaypointAt, insertionIndexForRoute } from '@/lib/routing';
import { Selection, selectionKey } from '@/lib/useProject';
import { getComponentDefinition } from '@/lib/component-catalog';
import { componentAnchor, componentCategoryShort } from '@/lib/component-utils';
import { BUS_CLICK_RADIUS, CONNECT_SNAP_RADIUS, decideConnectClick, nearestBusInRadius, pickConnectTarget } from '@/lib/connect';
import { getSymbol, renderSymbol } from '@/lib/symbols';

export type CanvasTool = 'select' | 'pan' | 'line' | 'transformer';

export interface CanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  reset: () => void;
  cancelGesture: () => void;
  getScale: () => number;
}

interface CanvasProps {
  system: PowerSystem;
  selections: Selection[];
  tool: CanvasTool;
  results?: PowerFlowResult | null;
  faultResults?: FaultStudyResult | null;
  showGrid: boolean;
  snapToGrid: boolean;
  showBusNames: boolean;
  showVoltageOverlay: boolean;
  showFlowOverlay: boolean;
  onSelect: (selection: Selection, additive?: boolean) => void;
  onElementClick?: (selection: Selection) => void;
  onConnectNotice?: (message: string) => void;
  onSelectMany: (selections: Selection[], additive?: boolean) => void;
  onMoveStart: () => void;
  onMoveEnd: () => void;
  onMoveElements: (moves: { kind: 'bus' | 'component'; id: string; x: number; y: number }[]) => void;
  onBranchConnect: (fromBus: string, toBus: string) => void;
  onDropComponent: (kind: string, position: { x: number; y: number }) => void;
  onContextMenu: (selection: Selection, clientX: number, clientY: number) => void;
  onCursorMove?: (world: { x: number; y: number } | null) => void;
  onDoubleClickElement?: (selection: Selection) => void;
  onBranchRouting?: (kind: 'line' | 'transformer', branch: Line | Transformer) => void;
  onWaypointMove?: (kind: 'line' | 'transformer', id: string, index: number, point: { x: number; y: number }) => void;
  fitKey?: number;
}

interface DeviceHit {
  kind: 'generator' | 'load' | 'shunt';
  id: string;
  x: number;
  y: number;
}

interface MoveOrigin {
  kind: 'bus' | 'component';
  id: string;
  x: number;
  y: number;
}

interface DragState {
  origins: MoveOrigin[];
  startWorld: { x: number; y: number };
  hit: Selection;
  moved: boolean;
}

interface MarqueeState {
  start: { x: number; y: number };
  current: { x: number; y: number };
  additive: boolean;
}

interface TransformerMarkerOptions {
  midX: number;
  midY: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  symbol: IECSymbolType | undefined;
  isSelected: boolean;
}

const GRID_UNIT = 100;
/** Distance, in grid units, within which the rubber band snaps to a bus port. */
const SNAP_PORT_RADIUS = CONNECT_SNAP_RADIUS / GRID_UNIT;
const BUS_SNAP_RADIUS = CONNECT_SNAP_RADIUS;
const EMPTY_HIT: Selection = { type: null, id: null };
const SNAP = 0.4;
const BUS_HALF_WIDTH = 34;
const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

const colors = {
  slack: '#15803d',
  pv: '#1d4ed8',
  pq: '#475569',
  isolated: '#94a3b8',
  line: '#64748b',
  selected: '#ea580c',
};

function voltageColor(v: number, vmin: number, vmax: number): string {
  if (v < vmin - 0.05 || v > vmax + 0.05) return '#dc2626';
  if (v < vmin || v > vmax) return '#d97706';
  return '#15803d';
}

function loadingColor(loading: number): string {
  if (loading > 100) return '#dc2626';
  if (loading > 80) return '#d97706';
  return '#0f766e';
}

function cursorFor(tool: CanvasTool, hover: Selection): string {
  if (tool === 'pan') return 'grab';
  if (tool === 'line' || tool === 'transformer') return 'crosshair';
  if (hover.type === 'bus' || hover.type === 'component') return 'grab';
  return hover.type ? 'pointer' : 'default';
}

function pointSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lengthSquared;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

interface RectBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function pointInRect(x: number, y: number, rect: RectBounds): boolean {
  return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
}

interface Point {
  x: number;
  y: number;
}

function orientation(a: Point, b: Point, c: Point): number {
  const value = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  if (Math.abs(value) < 1e-9) return 0;
  return value > 0 ? 1 : 2;
}

function onSegment(a: Point, b: Point, c: Point): boolean {
  return (
    b.x <= Math.max(a.x, c.x) &&
    b.x >= Math.min(a.x, c.x) &&
    b.y <= Math.max(a.y, c.y) &&
    b.y >= Math.min(a.y, c.y)
  );
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, c, b)) return true;
  if (o2 === 0 && onSegment(a, d, b)) return true;
  if (o3 === 0 && onSegment(c, a, d)) return true;
  if (o4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

function segmentIntersectsRect(x1: number, y1: number, x2: number, y2: number, rect: RectBounds): boolean {
  if (pointInRect(x1, y1, rect) || pointInRect(x2, y2, rect)) return true;
  const a = { x: x1, y: y1 };
  const b = { x: x2, y: y2 };
  return (
    segmentsIntersect(a, b, { x: rect.minX, y: rect.minY }, { x: rect.maxX, y: rect.minY }) ||
    segmentsIntersect(a, b, { x: rect.maxX, y: rect.minY }, { x: rect.maxX, y: rect.maxY }) ||
    segmentsIntersect(a, b, { x: rect.maxX, y: rect.maxY }, { x: rect.minX, y: rect.maxY }) ||
    segmentsIntersect(a, b, { x: rect.minX, y: rect.maxY }, { x: rect.minX, y: rect.minY })
  );
}

function rectContains(outer: RectBounds, inner: RectBounds): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minY >= outer.minY &&
    inner.maxY <= outer.maxY
  );
}

function rectsIntersect(a: RectBounds, b: RectBounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

const Canvas = forwardRef<CanvasHandle, CanvasProps>(function Canvas(
  {
    system,
    selections,
    tool,
    results,
    faultResults,
    showGrid,
    snapToGrid,
    showBusNames,
    showVoltageOverlay,
    showFlowOverlay,
    onSelect,
    onElementClick,
  onConnectNotice,
    onSelectMany,
    onMoveStart,
    onMoveEnd,
    onMoveElements,
    onBranchConnect,
    onDropComponent,
    onContextMenu,
    onCursorMove,
    onDoubleClickElement,
    onBranchRouting,
    onWaypointMove,
    fitKey,
  },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [hover, setHover] = useState<Selection>({ type: null, id: null });
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  // While connecting, Tab (or Shift) flips the rubber band between orthogonal and straight.
  const [previewMode, setPreviewMode] = useState<'orthogonal' | 'straight'>('orthogonal');
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [marquee, setMarquee] = useState<MarqueeState | null>(null);
  const marqueeRef = useRef<MarqueeState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const deviceHitsRef = useRef<DeviceHit[]>([]);
  const didFitRef = useRef(false);
  const lastFitKey = useRef(fitKey);

  const busById = useMemo(() => new Map(system.buses.map(bus => [bus.id, bus])), [system.buses]);

  const handleDragRef = useRef<{ kind: 'line' | 'transformer'; id: string; index: number } | null>(null);

  const selectedBranches = useCallback(() => {
    const out: { kind: 'line' | 'transformer'; branch: Line | Transformer }[] = [];
    for (const selection of selections) {
      if (selection.type === 'line') {
        const branch = system.lines.find(line => line.id === selection.id);
        if (branch) out.push({ kind: 'line', branch });
      } else if (selection.type === 'transformer') {
        const branch = system.transformers.find(txf => txf.id === selection.id);
        if (branch) out.push({ kind: 'transformer', branch });
      }
    }
    return out;
  }, [selections, system]);

  // Bend handles are drawn and hit-tested in canvas space, while waypoints are stored
  // in grid units, so every crossing multiplies or divides by GRID_UNIT.
  const routeHandles = (branch: Line | Transformer) => {
    const toCanvas = (point: { x: number; y: number }) => ({ x: point.x * GRID_UNIT, y: point.y * GRID_UNIT });
    const route = buildBranchRoute(system, branch).map(toCanvas);
    return [
      ...vertexHandles((branch.waypoints ?? []).map(toCanvas)),
      ...midpointHandles(route),
    ];
  };

  const findHandleAt = (world: { x: number; y: number }) => {
    const tolerance = 8 / Math.max(0.6, scale);
    for (const { kind, branch } of selectedBranches()) {
      const handle = hitTestHandles(routeHandles(branch), world, tolerance);
      if (handle) return { kind, branch, handle };
    }
    return null;
  };
  useEffect(() => {
    if (!connectFrom) {
      setPreviewMode('orthogonal');
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === 'Tab') {
        // Only when the diagram owns focus, otherwise Tab would break keyboard
        // navigation out of the canvas.
        if (document.activeElement !== canvasRef.current) return;
        event.preventDefault();
        setPreviewMode(mode => (mode === 'orthogonal' ? 'straight' : 'orthogonal'));
      } else if (event.key === 'Shift') {
        setPreviewMode(mode => (mode === 'orthogonal' ? 'straight' : 'orthogonal'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectFrom]);

  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - rect.width / 2 - offset.x) / scale,
        y: (sy - rect.height / 2 - offset.y) / scale,
      };
    },
    [offset, scale]
  );

  const fit = useCallback(() => {
    if (system.buses.length === 0) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const xs = system.buses.map(bus => bus.x * GRID_UNIT);
    const ys = system.buses.map(bus => bus.y * GRID_UNIT);
    const minX = Math.min(...xs) - 140;
    const maxX = Math.max(...xs) + 140;
    const minY = Math.min(...ys) - 140;
    const maxY = Math.max(...ys) + 140;
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const newScale = Math.max(
      MIN_SCALE,
      Math.min(MAX_SCALE, Math.min(size.width / width, size.height / height))
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    setScale(newScale);
    setOffset({ x: -centerX * newScale, y: -centerY * newScale });
  }, [system.buses, size]);

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const updateMarquee = useCallback((next: MarqueeState | null) => {
    marqueeRef.current = next;
    setMarquee(next);
  }, []);

  const cancelGesture = useCallback(() => {
    updateMarquee(null);
    setConnectFrom(null);
    panRef.current = null;
    // A bend drag owns the same move transaction as an element drag, so it has to
    // be closed here too or the undo snapshot stays open.
    if (handleDragRef.current) onMoveEnd();
    handleDragRef.current = null;
    if (dragRef.current) onMoveEnd();
    dragRef.current = null;
  }, [onMoveEnd, updateMarquee]);

  const zoomBy = useCallback((factor: number, anchor?: { x: number; y: number }) => {
    setScale(current => {
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, current * factor));
      if (next === current) return current;
      if (anchor) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const sx = anchor.x - rect.left;
          const sy = anchor.y - rect.top;
          setOffset(prev => {
            const worldX = (sx - rect.width / 2 - prev.x) / current;
            const worldY = (sy - rect.height / 2 - prev.y) / current;
            return {
              x: sx - rect.width / 2 - worldX * next,
              y: sy - rect.height / 2 - worldY * next,
            };
          });
        }
      }
      return next;
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => zoomBy(1.2),
      zoomOut: () => zoomBy(1 / 1.2),
      fit,
      reset,
      cancelGesture,
      getScale: () => scale,
    }),
    [cancelGesture, fit, reset, scale, zoomBy]
  );

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    if (typeof ResizeObserver === 'undefined') {
      const measure = () =>
        setSize({
          width: Math.max(200, element.clientWidth || 800),
          height: Math.max(200, element.clientHeight || 600),
        });
      measure();
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      setSize({
        width: Math.max(200, Math.floor(entry.contentRect.width)),
        height: Math.max(200, Math.floor(entry.contentRect.height)),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!didFitRef.current && system.buses.length > 0 && size.width > 0) {
      didFitRef.current = true;
      fit();
    }
  }, [fit, size.width, system.buses.length]);

  useEffect(() => {
    if (fitKey === undefined || lastFitKey.current === fitKey) return;
    lastFitKey.current = fitKey;
    setConnectFrom(null);
    dragRef.current = null;
    panRef.current = null;
    if (system.buses.length > 0) fit();
  }, [fitKey, fit, system.buses.length]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.width, size.height);

    if (showGrid) {
      const step = 25 * scale;
      if (step > 6) {
        ctx.strokeStyle = '#eef2f7';
        ctx.lineWidth = 1;
        const startX = ((size.width / 2 + offset.x) % step + step) % step;
        const startY = ((size.height / 2 + offset.y) % step + step) % step;
        for (let x = startX; x < size.width; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, size.height);
          ctx.stroke();
        }
        for (let y = startY; y < size.height; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size.width, y);
          ctx.stroke();
        }
      }
      const major = 100 * scale;
      if (major > 20) {
        ctx.strokeStyle = '#e2e8f0';
        const startX = ((size.width / 2 + offset.x) % major + major) % major;
        const startY = ((size.height / 2 + offset.y) % major + major) % major;
        for (let x = startX; x < size.width; x += major) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, size.height);
          ctx.stroke();
        }
        for (let y = startY; y < size.height; y += major) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size.width, y);
          ctx.stroke();
        }
      }
    }

    ctx.save();
    ctx.translate(size.width / 2 + offset.x, size.height / 2 + offset.y);
    ctx.scale(scale, scale);

    const selectedKeys = new Set(selections.map(selectionKey));
    const selected = (type: Selection['type'], id: string) => selectedKeys.has(`${type}:${id}`);

    const branchResults = new Map<string, { pFrom: number; loading: number }>([
      ...(results?.lineResults ?? []).map(
        item => [`line:${item.line}`, { pFrom: item.pFrom, loading: item.loading }] as const
      ),
      ...(results?.transformerResults ?? []).map(
        item => [`transformer:${item.transformer}`, { pFrom: item.pFrom, loading: item.loading }] as const
      ),
    ]);
    const busResults = new Map((results?.busResults ?? []).map(item => [item.bus, item]));
    const faultCurrents = new Map(
      (faultResults?.threePhaseFaults ?? []).flatMap(item =>
        item.currents[0] ? [[item.bus, item.currents[0].magnitude] as const] : []
      )
    );

    const drawCatalogSymbol = (
      symbol: IECSymbolType | undefined,
      x: number,
      y: number,
      symbolScale = 1
    ): boolean => {
      const definition = symbol ? getSymbol(symbol) : undefined;
      if (!definition?.render) return false;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(symbolScale, symbolScale);
      renderSymbol(ctx, symbol as IECSymbolType, 0, 0);
      ctx.restore();
      return true;
    };

    const drawSelectionOutline = (x: number, y: number, width: number, height: number) => {
      ctx.save();
      ctx.setLineDash([4 / Math.max(0.7, scale), 3 / Math.max(0.7, scale)]);
      ctx.strokeStyle = colors.selected;
      ctx.lineWidth = 1.2 / Math.max(0.6, scale);
      ctx.strokeRect(x, y, width, height);
      ctx.restore();
    };

    const drawTransformerMarker = ({
      midX,
      midY,
      x1,
      y1,
      x2,
      y2,
      symbol,
      isSelected,
    }: TransformerMarkerOptions) => {
      const definition = symbol ? getSymbol(symbol) : undefined;
      if (definition?.render) {
        const symbolScale = 0.8;
        const width = definition.width * symbolScale;
        const height = definition.height * symbolScale;
        drawCatalogSymbol(symbol, midX - width / 2, midY - height / 2, symbolScale);
        if (isSelected) drawSelectionOutline(midX - width / 2 - 4, midY - height / 2 - 4, width + 8, height + 8);
        return;
      }
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const gap = 9;
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(angle);
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.8 / Math.max(0.6, scale);
      ctx.beginPath();
      ctx.arc(-gap, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gap, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const drawFlowLabel = (midX: number, midY: number, mw: number, loading: number) => {
      const label = `${mw.toFixed(1)} MW`;
      ctx.font = `${11 / Math.max(0.7, scale)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      const metrics = ctx.measureText(label);
      const boxWidth = metrics.width + 8;
      const boxHeight = 14;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(midX - boxWidth / 2, midY - boxHeight - 4, boxWidth, boxHeight);
      ctx.fillStyle = loadingColor(loading);
      ctx.fillText(label, midX, midY - 6);
    };

    const drawFlowArrow = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      pFrom: number,
      loading: number
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const length = Math.hypot(dx, dy);
      if (length < 1 || Math.abs(pFrom) < 0.05) return;
      const sign = pFrom >= 0 ? 1 : -1;
      const ux = (sign * dx) / length;
      const uy = (sign * dy) / length;
      const ax = x1 + dx * 0.32;
      const ay = y1 + dy * 0.32;
      const size = 7;
      const px = -uy * size * 0.75;
      const py = ux * size * 0.75;
      ctx.save();
      ctx.fillStyle = loadingColor(loading);
      ctx.beginPath();
      ctx.moveTo(ax + ux * size, ay + uy * size);
      ctx.lineTo(ax - ux * size * 0.4 + px, ay - uy * size * 0.4 + py);
      ctx.lineTo(ax - ux * size * 0.4 - px, ay - uy * size * 0.4 - py);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawBranch = (
      branch: Line | Transformer,
      kind: 'line' | 'transformer',
      symbol?: IECSymbolType
    ) => {
      const id = branch.id;
      const from = busById.get(branch.fromBus);
      const to = busById.get(branch.toBus);
      if (!from || !to) return;
      const routed = buildBranchRoute(system, branch);
      const pts = (routed.length >= 2 ? routed : [from, to]).map(point => ({
        x: point.x * GRID_UNIT,
        y: point.y * GRID_UNIT,
      }));
      const midIndex = Math.max(0, Math.floor((pts.length - 1) / 2));
      const midA = pts[midIndex];
      const midB = pts[midIndex + 1] ?? midA;
      const x1 = midA.x;
      const y1 = midA.y;
      const x2 = midB.x;
      const y2 = midB.y;
      const isSelected = selected(kind, id);
      const isHovered = hover.type === kind && hover.id === id;
      const result = branchResults.get(`${kind}:${id}`);
      const loading = result?.loading ?? 0;

      let stroke = colors.line;
      if (result && showFlowOverlay) stroke = loadingColor(loading);
      if (isSelected) stroke = colors.selected;
      else if (isHovered) stroke = '#0f172a';

      ctx.strokeStyle = stroke;
      ctx.lineWidth = (isSelected ? 3.2 : 1.8) / Math.max(0.6, scale);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const point of pts.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.stroke();

      if (kind === 'transformer') {
        drawTransformerMarker({
          midX: (x1 + x2) / 2,
          midY: (y1 + y2) / 2,
          x1,
          y1,
          x2,
          y2,
          symbol,
          isSelected,
        });
      }

      if (result && showFlowOverlay) {
        drawFlowLabel((x1 + x2) / 2, (y1 + y2) / 2, result.pFrom, loading);
        drawFlowArrow(x1, y1, x2, y2, result.pFrom, loading);
      }
    };

    system.lines.forEach(line => {
      drawBranch(line, 'line', line.symbol);
    });
    system.transformers.forEach(txf => {
      drawBranch(txf, 'transformer', txf.symbol);
    });

    // Bend vertices (squares) and segment midpoints (dots) for the selected branch.
    const handleScale = Math.max(0.6, scale);
    selectedBranches().forEach(({ branch }) => {
      const route = buildBranchRoute(system, branch).map(point => ({
        x: point.x * GRID_UNIT,
        y: point.y * GRID_UNIT,
      }));
      ctx.save();
      ctx.fillStyle = '#93c5fd';
      for (const handle of midpointHandles(route)) {
        ctx.beginPath();
        ctx.arc(handle.point.x, handle.point.y, 3 / handleScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#2563eb';
      const size = 7 / handleScale;
      for (const waypoint of branch.waypoints ?? []) {
        ctx.fillRect(waypoint.x * GRID_UNIT - size / 2, waypoint.y * GRID_UNIT - size / 2, size, size);
      }
      ctx.restore();
    });

    if (connectFrom && cursorWorld) {
      const from = busById.get(connectFrom);
      if (from) {
        ctx.save();
        ctx.setLineDash([6 / scale, 4 / scale]);
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 1.6 / Math.max(0.6, scale);
        const raw = { x: cursorWorld.x / GRID_UNIT, y: cursorWorld.y / GRID_UNIT };
        // Snap the rubber band to a bus port when the cursor is close enough, and
        // ring that port so the target is obvious before the click lands.
        let snapped: typeof raw = raw;
        let snapBus: typeof from | undefined;
        let bestDistance = SNAP_PORT_RADIUS;
        for (const bus of system.buses) {
          if (bus.id === connectFrom) continue;
          const distance = Math.hypot(bus.x - raw.x, bus.y - raw.y);
          if (distance <= bestDistance) {
            bestDistance = distance;
            snapBus = bus;
          }
        }
        if (snapBus) snapped = { x: snapBus.x, y: snapBus.y };
        const start = anchorPoint(from, 0.5, snapped);
        const end = snapBus ? anchorPoint(snapBus, 0.5, start) : snapped;
        const preview = previewMode === 'straight'
          ? straightPath(start, end)
          : orthogonalPath(start, end);
        ctx.beginPath();
        ctx.moveTo(preview[0].x * GRID_UNIT, preview[0].y * GRID_UNIT);
        for (const point of preview.slice(1)) ctx.lineTo(point.x * GRID_UNIT, point.y * GRID_UNIT);
        ctx.stroke();
        if (snapBus) {
          ctx.setLineDash([]);
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 2 / Math.max(0.6, scale);
          ctx.beginPath();
          ctx.arc(end.x * GRID_UNIT, end.y * GRID_UNIT, 9 / Math.max(0.6, scale), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    deviceHitsRef.current = [];
    const deviceSlots = new Map<string, number>();

    const nextSlot = (busId: string): number => {
      const slot = deviceSlots.get(busId) ?? 0;
      deviceSlots.set(busId, slot + 1);
      return slot;
    };

    (system.generators ?? []).forEach(gen => {
      const bus = busById.get(gen.bus);
      if (!bus) return;
      const slot = nextSlot(gen.bus);
      const bx = bus.x * GRID_UNIT + slot * 26 - 13;
      const by = bus.y * GRID_UNIT;
      const gx = bx;
      const gy = by - 46;
      const isSelected = selected('generator', gen.id);
      const isHovered = hover.type === 'generator' && hover.id === gen.id;
      const color = isSelected ? colors.selected : isHovered ? '#0f172a' : '#15803d';
      const definition = gen.symbol ? getSymbol(gen.symbol) : undefined;

      if (definition?.render) {
        const symbolScale = 0.8;
        const width = definition.width * symbolScale;
        const height = definition.height * symbolScale;
        const left = gx - width / 2;
        const top = gy - height / 2;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(gx, top + height);
        ctx.stroke();

        drawCatalogSymbol(gen.symbol, left, top, symbolScale);
        if (isSelected) drawSelectionOutline(left - 4, top - 4, width + 8, height + 8);

        if (showBusNames) {
          ctx.fillStyle = '#334155';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(gen.id, gx, top + height + 12);
        }
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(gx, gy + 13);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(gx, gy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.font = 'bold 13px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('G', gx, gy + 1);
        ctx.textBaseline = 'alphabetic';

        if (showBusNames) {
          ctx.fillStyle = '#334155';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.fillText(gen.id, gx, gy + 25);
        }
      }

      deviceHitsRef.current.push({ kind: 'generator', id: gen.id, x: gx, y: gy });
    });

    (system.loads ?? []).forEach(load => {
      const bus = busById.get(load.bus);
      if (!bus) return;
      const slot = nextSlot(load.bus);
      const bx = bus.x * GRID_UNIT + slot * 26 - 13;
      const by = bus.y * GRID_UNIT;
      const ly = by + 30;
      const isSelected = selected('load', load.id);
      const isHovered = hover.type === 'load' && hover.id === load.id;
      const color = isSelected ? colors.selected : isHovered ? '#0f172a' : '#b91c1c';
      const definition = load.symbol ? getSymbol(load.symbol) : undefined;
      let hitY = ly + 4;

      if (definition?.render) {
        const symbolScale = 0.8;
        const width = definition.width * symbolScale;
        const height = definition.height * symbolScale;
        const left = bx - width / 2;
        const top = ly;
        hitY = top + height / 2;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, top);
        ctx.stroke();

        drawCatalogSymbol(load.symbol, left, top, symbolScale);
        if (isSelected) drawSelectionOutline(left - 4, top - 4, width + 8, height + 8);

        if (showBusNames) {
          ctx.fillStyle = '#7f1d1d';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${load.pl.toFixed(1)} MW`, bx, top + height + 12);
        }
      } else {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, ly + 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx - 8, ly);
        ctx.lineTo(bx + 8, ly);
        ctx.lineTo(bx, ly + 12);
        ctx.closePath();
        ctx.fill();

        if (showBusNames) {
          ctx.fillStyle = '#7f1d1d';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${load.pl.toFixed(1)} MW`, bx, ly + 26);
        }
      }

      deviceHitsRef.current.push({ kind: 'load', id: load.id, x: bx, y: hitY });
    });

    (system.shunts ?? []).forEach(shunt => {
      const bus = busById.get(shunt.bus);
      if (!bus) return;
      const slot = nextSlot(shunt.bus);
      const bx = bus.x * GRID_UNIT + slot * 26 - 13;
      const by = bus.y * GRID_UNIT;
      const sy = by + 34;
      const isSelected = selected('shunt', shunt.id);
      const isHovered = hover.type === 'shunt' && hover.id === shunt.id;
      const color = isSelected ? colors.selected : isHovered ? '#0f172a' : '#7c3aed';
      const definition = shunt.symbol ? getSymbol(shunt.symbol) : undefined;
      let hitY = sy - 4;

      if (definition?.render) {
        const symbolScale = 0.8;
        const width = definition.width * symbolScale;
        const height = definition.height * symbolScale;
        const left = bx - width / 2;
        const top = sy - 8;
        hitY = top + height / 2;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, top);
        ctx.stroke();

        drawCatalogSymbol(shunt.symbol, left, top, symbolScale);
        if (isSelected) drawSelectionOutline(left - 4, top - 4, width + 8, height + 8);

        if (showBusNames) {
          ctx.fillStyle = '#5b21b6';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${shunt.b.toFixed(3)} pu`, bx, top + height + 12);
        }
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, sy - 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx - 10, sy - 8);
        ctx.lineTo(bx + 10, sy - 8);
        ctx.moveTo(bx - 10, sy);
        ctx.lineTo(bx + 10, sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx, sy);
        ctx.lineTo(bx, sy + 10);
        ctx.stroke();

        if (showBusNames) {
          ctx.fillStyle = '#5b21b6';
          ctx.font = '9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${shunt.b.toFixed(3)} pu`, bx, sy + 22);
        }
      }

      deviceHitsRef.current.push({ kind: 'shunt', id: shunt.id, x: bx, y: hitY });
    });

    system.buses.forEach(bus => {
      const x = bus.x * GRID_UNIT;
      const y = bus.y * GRID_UNIT;
      const isSelected = selected('bus', bus.id);
      const isHovered = hover.type === 'bus' && hover.id === bus.id;
      const result = busResults.get(bus.id);
      let color = colors[bus.type as keyof typeof colors] ?? colors.pq;
      if (result && showVoltageOverlay) color = voltageColor(result.v, bus.vmin, bus.vmax);
      if (isSelected) color = colors.selected;
      else if (isHovered) color = '#0f172a';

      ctx.strokeStyle = color;
      ctx.lineWidth = (isSelected ? 5 : 3.6) / Math.max(0.6, scale);
      ctx.beginPath();
      ctx.moveTo(x - BUS_HALF_WIDTH, y);
      ctx.lineTo(x + BUS_HALF_WIDTH, y);
      ctx.stroke();

      if (bus.type === 'slack') {
        ctx.lineWidth = 1.6 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(x - BUS_HALF_WIDTH, y);
        ctx.lineTo(x - BUS_HALF_WIDTH + 9, y - 11);
        ctx.moveTo(x - BUS_HALF_WIDTH, y);
        ctx.lineTo(x - BUS_HALF_WIDTH + 9, y + 11);
        ctx.stroke();
      } else if (bus.type === 'pv') {
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.8 / Math.max(0.6, scale);
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (bus.type === 'pq') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const labelX = x + BUS_HALF_WIDTH + 7;

      if (showBusNames) {
        ctx.fillStyle = isSelected ? colors.selected : '#1e293b';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(bus.name, labelX, y - 2);
      }

      if (result && showVoltageOverlay) {
        ctx.fillStyle = voltageColor(result.v, bus.vmin, bus.vmax);
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${result.v.toFixed(3)} pu`, labelX, y + 12);
      }

      const faultCurrent = faultCurrents.get(bus.id);
      if (faultCurrent !== undefined) {
        ctx.fillStyle = '#b91c1c';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${faultCurrent.toFixed(2)} kA`, labelX, y + 12);
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '8.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`#${bus.id}`, x - BUS_HALF_WIDTH - 5, y - 2);
    });

    // Specialty components (DC, instruments, controls, protection, composite)
    const genericComponents = system.components ?? [];
    genericComponents.forEach(component => {
      const anchor = componentAnchor(system, component);
      const isSelected = selected('component', component.id);
      const isHovered = hover.type === 'component' && hover.id === component.id;
      const color = isSelected ? colors.selected : isHovered ? '#0f172a' : '#475569';
      const definition = getComponentDefinition(component.type);
      const symbolDefinition = definition?.symbol ? getSymbol(definition.symbol) : undefined;
      const halfExtent = (ux: number, uy: number) =>
        symbolDefinition
          ? (Math.abs(ux) * symbolDefinition.width + Math.abs(uy) * symbolDefinition.height) / 2
          : 0;

      if (component.fromBus && component.toBus) {
        const from = busById.get(component.fromBus);
        const to = busById.get(component.toBus);
        if (from && to) {
          const ax = from.x * GRID_UNIT;
          const ay = from.y * GRID_UNIT;
          const bx = to.x * GRID_UNIT;
          const by = to.y * GRID_UNIT;
          const length = Math.hypot(bx - ax, by - ay) || 1;
          const ux = (bx - ax) / length;
          const uy = (by - ay) / length;
          const half = Math.min(length / 2, halfExtent(ux, uy));
          const midX = (ax + bx) / 2;
          const midY = (ay + by) / 2;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = (isSelected ? 2.8 : 1.4) / Math.max(0.6, scale);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(midX - ux * half, midY - uy * half);
          ctx.moveTo(midX + ux * half, midY + uy * half);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();
        }
      } else if (component.bus) {
        const bus = busById.get(component.bus);
        if (bus) {
          const busX = bus.x * GRID_UNIT;
          const busY = bus.y * GRID_UNIT;
          const length = Math.hypot(anchor.x - busX, anchor.y - busY) || 1;
          const ux = (anchor.x - busX) / length;
          const uy = (anchor.y - busY) / length;
          const half = Math.min(length, halfExtent(ux, uy));
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2 / Math.max(0.6, scale);
          ctx.beginPath();
          ctx.moveTo(busX, busY);
          ctx.lineTo(anchor.x - ux * half, anchor.y - uy * half);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.globalAlpha = component.active === false ? 0.45 : 1;
      if (symbolDefinition) {
        ctx.save();
        ctx.translate(anchor.x - symbolDefinition.width / 2, anchor.y - symbolDefinition.height / 2);
        renderSymbol(ctx, symbolDefinition.type, 0, 0);
        ctx.restore();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = (isSelected ? 2.4 : 1.4) / Math.max(0.6, scale);
        const width = 26;
        const height = 18;
        ctx.beginPath();
        ctx.rect(anchor.x - width / 2, anchor.y - height / 2, width, height);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = 'bold 8px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(componentCategoryShort(component.category), anchor.x, anchor.y + 1);
        ctx.textBaseline = 'alphabetic';
      }

      if (isSelected) {
        const outlineWidth = (symbolDefinition?.width ?? 40) + 6;
        const outlineHeight = (symbolDefinition?.height ?? 32) + 6;
        ctx.setLineDash([4 / Math.max(0.7, scale), 3 / Math.max(0.7, scale)]);
        ctx.strokeStyle = colors.selected;
        ctx.lineWidth = 1.2 / Math.max(0.6, scale);
        ctx.strokeRect(
          anchor.x - outlineWidth / 2,
          anchor.y - outlineHeight / 2,
          outlineWidth,
          outlineHeight
        );
        ctx.setLineDash([]);
      }

      if (showBusNames) {
        ctx.fillStyle = isSelected ? colors.selected : '#334155';
        ctx.font = '8.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(component.name, anchor.x, anchor.y + 25);
      }
      ctx.restore();
    });

    if (marquee) {
      const minX = Math.min(marquee.start.x, marquee.current.x);
      const minY = Math.min(marquee.start.y, marquee.current.y);
      const width = Math.abs(marquee.current.x - marquee.start.x);
      const height = Math.abs(marquee.current.y - marquee.start.y);
      const crossing = marquee.current.x < marquee.start.x;
      ctx.save();
      ctx.fillStyle = crossing ? 'rgba(217,119,6,0.08)' : 'rgba(37,99,235,0.08)';
      ctx.strokeStyle = crossing ? '#d97706' : '#2563eb';
      ctx.lineWidth = 1.2 / Math.max(0.6, scale);
      ctx.setLineDash([5 / Math.max(0.7, scale), 3 / Math.max(0.7, scale)]);
      ctx.fillRect(minX, minY, width, height);
      ctx.strokeRect(minX, minY, width, height);
      ctx.restore();
    }

    if (results && showVoltageOverlay) {
      const legendX = -size.width / 2 / scale + 14 / scale;
      const legendY = -size.height / 2 / scale + 14 / scale;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1 / scale;
      ctx.fillRect(legendX, legendY, 116, 58);
      ctx.strokeRect(legendX, legendY, 116, 58);
      ctx.textAlign = 'left';
      ctx.font = '10px "Segoe UI", sans-serif';
      const rows: [string, string][] = [
        ['#15803d', 'Voltage within limits'],
        ['#d97706', 'Voltage violation'],
        ['#dc2626', 'Severe violation'],
      ];
      rows.forEach(([color, label], index) => {
        ctx.fillStyle = color;
        ctx.fillRect(legendX + 8, legendY + 10 + index * 14, 9, 9);
        ctx.fillStyle = '#334155';
        ctx.fillText(label, legendX + 22, legendY + 18 + index * 14);
      });
    }

    if (system.buses.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Add a bus from the component browser to start the one-line diagram', 0, 0);
    }

    ctx.restore();
  }, [
    busById,
    connectFrom,
    previewMode,
    cursorWorld,
    faultResults,
    hover,
    marquee,
    offset,
    results,
    scale,
    selections,
    showBusNames,
    showFlowOverlay,
    showGrid,
    showVoltageOverlay,
    size,
    system,
    selectedBranches,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

  /**
   * Buses only. The connect gesture uses it so a device drawn next to a bus cannot
   * steal the click that was aimed at the highlighted bus.
   */
  const busHitAt = useCallback(
    (worldX: number, worldY: number, radius = BUS_CLICK_RADIUS, excludeId?: string): Selection =>
      nearestBusInRadius(system.buses, { x: worldX, y: worldY }, radius, GRID_UNIT, excludeId) ?? EMPTY_HIT,
    [system.buses]
  );

  const hitTest = useCallback(
    (worldX: number, worldY: number): Selection => {
      for (const device of deviceHitsRef.current) {
        if (Math.hypot(worldX - device.x, worldY - device.y) < 18) {
          return { type: device.kind, id: device.id };
        }
      }
      for (const component of system.components ?? []) {
        const anchor = componentAnchor(system, component);
        const definition = getComponentDefinition(component.type);
        const symbolDefinition = definition?.symbol ? getSymbol(definition.symbol) : undefined;
        const hitRadius = symbolDefinition
          ? Math.max(22, Math.hypot(symbolDefinition.width, symbolDefinition.height) / 2 + 4)
          : 22;
        if (Math.hypot(worldX - anchor.x, worldY - anchor.y) < hitRadius) {
          return { type: 'component', id: component.id };
        }
        if (component.fromBus && component.toBus) {
          const from = busById.get(component.fromBus);
          const to = busById.get(component.toBus);
          if (
            from &&
            to &&
            pointSegmentDistance(
              worldX,
              worldY,
              from.x * GRID_UNIT,
              from.y * GRID_UNIT,
              to.x * GRID_UNIT,
              to.y * GRID_UNIT
            ) < 12
          ) {
            return { type: 'component', id: component.id };
          }
        }
      }

      const busHit = busHitAt(worldX, worldY);
      if (busHit.type) return busHit;
      for (const line of system.lines) {
        const from = busById.get(line.fromBus);
        const to = busById.get(line.toBus);
        if (!from || !to) continue;
        if (
          pointSegmentDistance(
            worldX,
            worldY,
            from.x * GRID_UNIT,
            from.y * GRID_UNIT,
            to.x * GRID_UNIT,
            to.y * GRID_UNIT
          ) < 12
        ) {
          return { type: 'line', id: line.id };
        }
      }
      for (const txf of system.transformers) {
        const from = busById.get(txf.fromBus);
        const to = busById.get(txf.toBus);
        if (!from || !to) continue;
        if (
          pointSegmentDistance(
            worldX,
            worldY,
            from.x * GRID_UNIT,
            from.y * GRID_UNIT,
            to.x * GRID_UNIT,
            to.y * GRID_UNIT
          ) < 14
        ) {
          return { type: 'transformer', id: txf.id };
        }
      }
      return { type: null, id: null };
    },
    [busById, busHitAt, system]
  );

  const selectedSet = new Set(selections.map(selectionKey));

  const originForSelection = (item: Selection): MoveOrigin | null => {
    if (item.type === 'bus' && item.id) {
      const bus = busById.get(item.id);
      return bus ? { kind: 'bus', id: bus.id, x: bus.x, y: bus.y } : null;
    }
    if (item.type === 'component' && item.id) {
      const component = (system.components ?? []).find(entry => entry.id === item.id);
      if (!component || (component.fromBus && component.toBus)) return null;
      return { kind: 'component', id: component.id, x: component.x, y: component.y };
    }
    return null;
  };

  const draggableOrigins = (items: Selection[]): MoveOrigin[] =>
    items.map(originForSelection).filter((item): item is MoveOrigin => item !== null);

  const beginElementDrag = (hit: Selection, world: { x: number; y: number }, additive: boolean): boolean => {
    if (!hit.type || !hit.id) return false;
    if (additive) {
      onSelect(hit, true);
      return false;
    }
    const alreadySelected = selectedSet.has(selectionKey(hit));
    const origins =
      alreadySelected && selections.length > 1 ? draggableOrigins(selections) : draggableOrigins([hit]);
    if (!alreadySelected) onSelect(hit);
    dragRef.current = { origins, startWorld: world, hit, moved: false };
    return origins.length > 0;
  };

  const collectMarqueeSelection = (rect: RectBounds, crossing: boolean): Selection[] => {
    const items: Selection[] = [];
    const seen = new Set<string>();
    const add = (item: Selection) => {
      const key = selectionKey(item);
      if (!item.type || !item.id || seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };
    const branchSelected = (x1: number, y1: number, x2: number, y2: number) =>
      crossing
        ? segmentIntersectsRect(x1, y1, x2, y2, rect)
        : pointInRect(x1, y1, rect) && pointInRect(x2, y2, rect);
    const boundsAt = (x: number, y: number, halfWidth: number, halfHeight: number): RectBounds => ({
      minX: x - halfWidth,
      maxX: x + halfWidth,
      minY: y - halfHeight,
      maxY: y + halfHeight,
    });
    const selectedByBounds = (x: number, y: number, halfWidth: number, halfHeight: number) => {
      const bounds = boundsAt(x, y, halfWidth, halfHeight);
      return crossing ? rectsIntersect(rect, bounds) : rectContains(rect, bounds);
    };

    system.buses.forEach(bus => {
      if (selectedByBounds(bus.x * GRID_UNIT, bus.y * GRID_UNIT, BUS_HALF_WIDTH, 12)) {
        add({ type: 'bus', id: bus.id });
      }
    });
    system.lines.forEach(line => {
      const from = busById.get(line.fromBus);
      const to = busById.get(line.toBus);
      if (from && to && branchSelected(from.x * GRID_UNIT, from.y * GRID_UNIT, to.x * GRID_UNIT, to.y * GRID_UNIT)) {
        add({ type: 'line', id: line.id });
      }
    });
    system.transformers.forEach(txf => {
      const from = busById.get(txf.fromBus);
      const to = busById.get(txf.toBus);
      if (!from || !to) return;
      const x1 = from.x * GRID_UNIT;
      const y1 = from.y * GRID_UNIT;
      const x2 = to.x * GRID_UNIT;
      const y2 = to.y * GRID_UNIT;
      const marker = boundsAt((x1 + x2) / 2, (y1 + y2) / 2, 22, 22);
      const selected = crossing
        ? segmentIntersectsRect(x1, y1, x2, y2, rect) || rectsIntersect(rect, marker)
        : pointInRect(x1, y1, rect) && pointInRect(x2, y2, rect) && rectContains(rect, marker);
      if (selected) add({ type: 'transformer', id: txf.id });
    });
    deviceHitsRef.current.forEach(device => {
      if (selectedByBounds(device.x, device.y, 20, 20)) add({ type: device.kind, id: device.id });
    });
    (system.components ?? []).forEach(component => {
      if (component.fromBus && component.toBus) {
        const from = busById.get(component.fromBus);
        const to = busById.get(component.toBus);
        if (from && to && branchSelected(from.x * GRID_UNIT, from.y * GRID_UNIT, to.x * GRID_UNIT, to.y * GRID_UNIT)) {
          add({ type: 'component', id: component.id });
        }
        return;
      }
      const anchor = componentAnchor(system, component);
      if (selectedByBounds(anchor.x, anchor.y, 20, 20)) add({ type: 'component', id: component.id });
    });
    return items;
  };

  const handleMouseDown = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (event.button === 1 || tool === 'pan') {
      panRef.current = { x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y };
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;

    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const world = toWorld(event.clientX, event.clientY);

    // The connect gesture comes first: a bend handle on a selected branch must not
    // swallow the click that was meant to finish or cancel the connection.
    if (tool === 'line' || tool === 'transformer') {
      // With a source armed the ring decides: only the ringed bus is a target. Before
      // that there is no ring, so the normal hit order applies and a device under the
      // cursor is not mistaken for the bus behind it.
      // The source bus is skipped, exactly like the preview: otherwise clicking near it
      // cancels a connection the ring is showing on a different bus.
      const hit = connectFrom
        ? pickConnectTarget(busHitAt(world.x, world.y, BUS_SNAP_RADIUS, connectFrom), hitTest(world.x, world.y), EMPTY_HIT)
        : hitTest(world.x, world.y);
      const connect = decideConnectClick(tool, connectFrom, hit);
      if (connect.action === 'start') {
        setConnectFrom(connect.from);
        onSelect(hit);
        onElementClick?.(hit);
      } else if (connect.action === 'finish') {
        onBranchConnect(connect.from, connect.to);
        setConnectFrom(null);
      } else if (connect.action === 'cancel' || connect.action === 'reject') {
        // Say why, so the click does not look swallowed.
        onConnectNotice?.(connect.message);
        setConnectFrom(null);
      }
      return;
    }

    const grabbed = findHandleAt(world);
    if (grabbed) {
      if (grabbed.handle.kind === 'vertex') {
        handleDragRef.current = { kind: grabbed.kind, id: grabbed.branch.id, index: grabbed.handle.index };
      } else {
        // Dragging a midpoint inserts a bend there and keeps dragging it.
        const point = { x: grabbed.handle.point.x / GRID_UNIT, y: grabbed.handle.point.y / GRID_UNIT };
        const route = buildBranchRoute(system, grabbed.branch);
        const at = insertionIndexForRoute(route, grabbed.branch.waypoints ?? [], grabbed.handle.index);
        const inserted = insertWaypointAt(grabbed.branch.waypoints ?? [], point, at);
        onBranchRouting?.(grabbed.kind, { ...grabbed.branch, waypoints: inserted.waypoints });
        handleDragRef.current = { kind: grabbed.kind, id: grabbed.branch.id, index: inserted.index };
      }
      onMoveStart();
      return;
    }

    const hit = hitTest(world.x, world.y);

    if (hit.type && hit.id) {
      if (beginElementDrag(hit, world, additive)) onMoveStart();
      return;
    }

    if (!additive) onSelect({ type: null, id: null });
    updateMarquee({ start: world, current: world, additive });
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const world = toWorld(event.clientX, event.clientY);
    setCursorWorld(world);
    onCursorMove?.(world);

    if (panRef.current) {
      setOffset({
        x: panRef.current.offsetX + (event.clientX - panRef.current.x),
        y: panRef.current.offsetY + (event.clientY - panRef.current.y),
      });
      return;
    }

    if (marquee) {
      updateMarquee(marqueeRef.current ? { ...marqueeRef.current, current: world } : null);
      return;
    }

    if (handleDragRef.current) {
      const { kind, id, index } = handleDragRef.current;
      const branch = kind === 'line'
        ? system.lines.find(line => line.id === id)
        : system.transformers.find(txf => txf.id === id);
      if (branch) {
        let gx = world.x / GRID_UNIT;
        let gy = world.y / GRID_UNIT;
        if (snapToGrid && !event.altKey) {
          gx = Math.round(gx / SNAP) * SNAP;
          gy = Math.round(gy / SNAP) * SNAP;
        }
        onWaypointMove?.(kind, id, index, { x: gx, y: gy });
      }
      return;
    }

    if (dragRef.current) {
      const distance = Math.hypot(
        world.x - dragRef.current.startWorld.x,
        world.y - dragRef.current.startWorld.y
      );
      if (!dragRef.current.moved && distance <= 3 / scale) return;
      dragRef.current.moved = true;
      if (dragRef.current.origins.length === 0) return;
      let dx = (world.x - dragRef.current.startWorld.x) / GRID_UNIT;
      let dy = (world.y - dragRef.current.startWorld.y) / GRID_UNIT;
      if (snapToGrid && !event.altKey) {
        dx = Math.round(dx / SNAP) * SNAP;
        dy = Math.round(dy / SNAP) * SNAP;
      }
      const moves = dragRef.current.origins.map(origin => ({
        kind: origin.kind,
        id: origin.id,
        x: origin.x + dx,
        y: origin.y + dy,
      }));
      onMoveElements(moves);
      return;
    }

    const hit = hitTest(world.x, world.y);
    setHover(prev => (prev.type === hit.type && prev.id === hit.id ? prev : hit));
  };

  const endInteraction = () => {
    if (handleDragRef.current) onMoveEnd();
    handleDragRef.current = null;
    if (dragRef.current) onMoveEnd();
    dragRef.current = null;
    panRef.current = null;
  };

  const handleMouseUp = () => {
    const activeDrag = dragRef.current;
    if (activeDrag && !activeDrag.moved && activeDrag.hit.type && activeDrag.hit.id) {
      onSelect(activeDrag.hit);
      onElementClick?.(activeDrag.hit);
    }
    const activeMarquee = marqueeRef.current;
    if (activeMarquee) {
      const rect: RectBounds = {
        minX: Math.min(activeMarquee.start.x, activeMarquee.current.x),
        minY: Math.min(activeMarquee.start.y, activeMarquee.current.y),
        maxX: Math.max(activeMarquee.start.x, activeMarquee.current.x),
        maxY: Math.max(activeMarquee.start.y, activeMarquee.current.y),
      };
      const crossing = activeMarquee.current.x < activeMarquee.start.x;
      onSelectMany(collectMarqueeSelection(rect, crossing), activeMarquee.additive);
      updateMarquee(null);
      return;
    }
    endInteraction();
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const world = toWorld(event.clientX, event.clientY);
    const hit = hitTest(world.x, world.y);
    onContextMenu(hit, event.clientX, event.clientY);
  };

  const handleDrop = (event: React.DragEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    setDropActive(false);
    const kind = event.dataTransfer.getData('application/x-psat-component');
    if (!kind) return;
    const world = toWorld(event.clientX, event.clientY);
    let x = world.x / GRID_UNIT;
    let y = world.y / GRID_UNIT;
    if (snapToGrid && !event.altKey) {
      x = Math.round(x / SNAP) * SNAP;
      y = Math.round(y / SNAP) * SNAP;
    }
    onDropComponent(kind, { x, y });
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    // While the line or transformer tool is armed the gesture owns the clicks, so a
    // double-click must not select or open the element under the cursor.
    if (tool === 'line' || tool === 'transformer') return;
    const world = toWorld(event.clientX, event.clientY);
    const grabbed = findHandleAt(world);
    if (grabbed && grabbed.handle.kind === 'vertex') {
      const waypoints = removeWaypoint(grabbed.branch.waypoints ?? [], grabbed.handle.index);
      onBranchRouting?.(grabbed.kind, { ...grabbed.branch, waypoints });
      return;
    }
    const hit = hitTest(world.x, world.y);
    if (hit.type && hit.id) {
      onSelect(hit);
      onDoubleClickElement?.(hit);
    }
  };

  const cursor = cursorFor(tool, hover);

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-white" data-testid="canvas">
      <canvas
        ref={canvasRef}
        className="block outline-none"
        tabIndex={0}
        style={{ cursor }}
        title="Drag buses and components to reposition them. Hold Alt to bypass grid snap."
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          updateMarquee(null);
          endInteraction();
          setHover({ type: null, id: null });
          setCursorWorld(null);
          onCursorMove?.(null);
        }}
        onWheel={event => {
          event.preventDefault();
          zoomBy(event.deltaY > 0 ? 0.9 : 1.1, { x: event.clientX, y: event.clientY });
        }}
        onContextMenu={handleContextMenu}
        onDoubleClick={handleDoubleClick}
        onDragOver={event => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!dropActive) setDropActive(true);
        }}
        onDragLeave={() => {
          setDropActive(false);
        }}
        onDrop={handleDrop}
      />
      {dropActive && (
        <div className="pointer-events-none absolute inset-1 flex items-start justify-center rounded border-2 border-dashed border-[#1f4d85]/60 bg-[#1f4d85]/5 pt-2">
          <span className="rounded bg-[#1f4d85] px-2 py-0.5 text-[10px] font-medium text-white">
            Drop to place · hold Alt for free positioning
          </span>
        </div>
      )}
      {connectFrom && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white shadow">
          Select the second bus to create the {tool === 'line' ? 'line' : 'transformer'} (Esc to cancel)
        </div>
      )}
    </div>
  );
});

export default Canvas;
