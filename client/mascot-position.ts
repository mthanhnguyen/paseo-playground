import type { Bounds, Point } from "./strike";
import type { MascotKind } from "./wardrobe";

export type MascotPosition = { x: number; y: number };
export type MascotPositions = Record<MascotKind, MascotPosition | null>;

export const defaultPositions: MascotPositions = { claude: null, codex: null, custom: null };
export const resizeCorners = ["nw", "ne", "sw", "se"] as const;
export type ResizeCorner = (typeof resizeCorners)[number];
export const minMascotScale = 0.75;
export const maxMascotScale = 3;
export const defaultCustomScale = 1.25;

const halfBadgeWidth = 34;
const topClearance = 58;
const bottomClearance = 8 + 24;
const edgeInset = 8;
const nameplateClearance = 45;

function safeArea({ width, height }: Bounds, artSize?: number, kind: MascotKind = "custom") {
  const half = artSize === undefined ? 0 : artSize / 2;
  const left = Math.min(Math.max(halfBadgeWidth, half + edgeInset), width / 2);
  const upperInset = Math.max(topClearance, half + (kind === "custom" ? nameplateClearance : 34));
  const lowerInset = Math.max(bottomClearance, half + edgeInset);
  const top = Math.min(upperInset, height * upperInset / (upperInset + lowerInset));
  return { left, right: width - left, top, bottom: Math.max(top, height - lowerInset) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function constrainMascotScale(scale: number): number {
  return clamp(scale, minMascotScale, maxMascotScale);
}

export function fitMascotScale(scale: number, bounds: Bounds, spriteSize: number): number {
  const available = Math.min(bounds.width - 2 * edgeInset, bounds.height - nameplateClearance - edgeInset);
  return Math.min(scale, Math.max(1, available) / spriteSize);
}

export function scaleFromCorner(scale: number, delta: Point, corner: ResizeCorner, spriteSize: number): number {
  const horizontal = corner.endsWith("e") ? delta.x : -delta.x;
  const vertical = corner.startsWith("s") ? delta.y : -delta.y;
  return constrainMascotScale(Math.round((scale + (horizontal + vertical) / spriteSize) * 100) / 100);
}

export function mascotCenter(kind: MascotKind, bounds: Bounds, position: MascotPosition | null, artSize?: number): Point {
  const { left, right, top, bottom } = safeArea(bounds, artSize, kind);
  if (position) {
    return {
      x: left + clamp(position.x, 0, 1) * (right - left),
      y: top + clamp(position.y, 0, 1) * (bottom - top),
    };
  }
  if (kind === "custom") return { x: bounds.width / 2, y: bottom };
  const inset = Math.min(90, Math.max(54, bounds.width * 0.105)) * 0.65;
  return { x: clamp(kind === "claude" ? inset : bounds.width - inset, left, right), y: bottom };
}

export function positionFromCenter(center: Point, bounds: Bounds, artSize?: number, kind?: MascotKind): MascotPosition {
  const { left, right, top, bottom } = safeArea(bounds, artSize, kind);
  return {
    x: left === right ? 0.5 : clamp((center.x - left) / (right - left), 0, 1),
    y: top === bottom ? 0.5 : clamp((center.y - top) / (bottom - top), 0, 1),
  };
}

interface DragHandlers {
  start(kind: MascotKind, point: Point, corner?: ResizeCorner): boolean;
  move(kind: MascotKind, point: Point): void;
  end(kind: MascotKind, point: Point): void;
  cancel(): void;
}

interface StagePointerEvent {
  button: number;
  clientX: number;
  clientY: number;
  pointerId: number;
  target: unknown;
  preventDefault(): void;
}

interface DragSurface {
  ownerDocument?: {
    defaultView: {
      addEventListener(name: "blur", listener: () => void): void;
      removeEventListener(name: "blur", listener: () => void): void;
    } | null;
  };
  getBoundingClientRect(): { left: number; top: number };
  addEventListener(name: string, listener: (event: StagePointerEvent) => void, options: { capture: boolean }): void;
  removeEventListener(name: string, listener: (event: StagePointerEvent) => void, options: { capture: boolean }): void;
  setPointerCapture(pointerId: number): void;
  hasPointerCapture(pointerId: number): boolean;
  releasePointerCapture(pointerId: number): void;
}

interface DragTarget {
  closest?(selector: string): { getAttribute(name: "data-testid"): string | null } | null;
}

const handles = new Map<string, { kind: MascotKind; corner?: ResizeCorner }>();
for (const kind of ["claude", "codex", "custom"] as const) {
  handles.set(`playground-drag-${kind}`, { kind });
  for (const corner of resizeCorners) handles.set(`playground-resize-${kind}-${corner}`, { kind, corner });
}
const handleSelector = Array.from(handles.keys(), (id) => `[data-testid="${id}"]`).join(", ");
const capture = { capture: true };

export function listenForMascotDrags(ref: unknown, handlers: DragHandlers): () => void {
  const element = ref as DragSurface | null;
  if (!element?.getBoundingClientRect || !element.setPointerCapture) return () => {};
  const stage = element;
  const stageWindow = stage.ownerDocument?.defaultView;
  let active: { kind: MascotKind; pointerId: number } | undefined;

  function localPoint({ clientX, clientY }: StagePointerEvent): Point {
    const { left, top } = stage.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }

  function clearDrag() {
    const drag = active;
    active = undefined;
    if (drag && stage.hasPointerCapture(drag.pointerId)) stage.releasePointerCapture(drag.pointerId);
    return drag;
  }

  function cancel() {
    if (clearDrag()) handlers.cancel();
  }

  function down(event: StagePointerEvent) {
    if (active || event.button !== 0) return;
    const target = event.target as DragTarget | null;
    const id = target?.closest?.(handleSelector)?.getAttribute("data-testid");
    const handle = id ? handles.get(id) : undefined;
    if (!handle || !handlers.start(handle.kind, localPoint(event), handle.corner)) return;
    active = { kind: handle.kind, pointerId: event.pointerId };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      cancel();
      return;
    }
    event.preventDefault();
  }

  function move(event: StagePointerEvent) {
    if (active?.pointerId === event.pointerId) handlers.move(active.kind, localPoint(event));
  }

  function up(event: StagePointerEvent) {
    if (active?.pointerId !== event.pointerId) return;
    const { kind } = active;
    clearDrag();
    handlers.end(kind, localPoint(event));
  }

  function pointerCancel(event: StagePointerEvent) {
    if (active?.pointerId === event.pointerId) cancel();
  }

  function lostCapture(event: StagePointerEvent) {
    if (event.target === stage) pointerCancel(event);
  }

  stage.addEventListener("pointerdown", down, capture);
  stage.addEventListener("pointermove", move, capture);
  stage.addEventListener("pointerup", up, capture);
  stage.addEventListener("pointercancel", pointerCancel, capture);
  stage.addEventListener("lostpointercapture", lostCapture, capture);
  stageWindow?.addEventListener("blur", cancel);
  return () => {
    stage.removeEventListener("pointerdown", down, capture);
    stage.removeEventListener("pointermove", move, capture);
    stage.removeEventListener("pointerup", up, capture);
    stage.removeEventListener("pointercancel", pointerCancel, capture);
    stage.removeEventListener("lostpointercapture", lostCapture, capture);
    stageWindow?.removeEventListener("blur", cancel);
    cancel();
  };
}
