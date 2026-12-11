import type { Bounds, Point } from "./strike";

type MascotKind = "claude" | "codex";
export type MascotPosition = { x: number; y: number };
export type MascotPositions = { claude: MascotPosition | null; codex: MascotPosition | null };

export const defaultPositions: MascotPositions = { claude: null, codex: null };

const halfBadgeWidth = 34;
const topClearance = 58;
const bottomClearance = 8 + 24;

function safeArea({ width, height }: Bounds) {
  const left = Math.min(halfBadgeWidth, width / 2);
  const top = Math.min(topClearance, height * topClearance / (topClearance + bottomClearance));
  return { left, right: width - left, top, bottom: Math.max(top, height - bottomClearance) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mascotCenter(kind: MascotKind, bounds: Bounds, position: MascotPosition | null): Point {
  const { left, right, top, bottom } = safeArea(bounds);
  if (position) {
    return {
      x: left + clamp(position.x, 0, 1) * (right - left),
      y: top + clamp(position.y, 0, 1) * (bottom - top),
    };
  }
  const inset = Math.min(90, Math.max(54, bounds.width * 0.105)) * 0.65;
  return { x: clamp(kind === "claude" ? inset : bounds.width - inset, left, right), y: bottom };
}

export function positionFromCenter(center: Point, bounds: Bounds): MascotPosition {
  const { left, right, top, bottom } = safeArea(bounds);
  return {
    x: left === right ? 0.5 : clamp((center.x - left) / (right - left), 0, 1),
    y: top === bottom ? 0.5 : clamp((center.y - top) / (bottom - top), 0, 1),
  };
}

interface DragHandlers {
  start(kind: MascotKind, point: Point): boolean;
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

const claudeHandle = "playground-drag-claude";
const codexHandle = "playground-drag-codex";
const handleSelector = `[data-testid="${claudeHandle}"], [data-testid="${codexHandle}"]`;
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
    const handle = target?.closest?.(handleSelector)?.getAttribute("data-testid");
    if (handle !== claudeHandle && handle !== codexHandle) return;
    const kind = handle === claudeHandle ? "claude" : "codex";
    if (!handlers.start(kind, localPoint(event))) return;
    active = { kind, pointerId: event.pointerId };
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
