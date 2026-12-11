import type { Point } from "./strike";

interface StagePointerEvent {
  button: number;
  clientX: number;
  clientY: number;
  pointerId: number;
  target: { closest?(selector: string): unknown } | null;
}

interface ClickSurface {
  getBoundingClientRect(): { left: number; top: number };
  addEventListener(name: string, listener: (event: StagePointerEvent) => void, capture: boolean): void;
  removeEventListener(name: string, listener: (event: StagePointerEvent) => void, capture: boolean): void;
}

const controls = "button, a, input, textarea, select, [role=button], [role=link], [role=textbox], [role=dialog], [contenteditable], [data-playground-strike-control]";

export function listenForStageClicks(ref: unknown, onClick: (point: Point) => void, originRef: unknown = ref): () => void {
  const element = ref as ClickSurface | null;
  const origin = originRef as Pick<ClickSurface, "getBoundingClientRect"> | null;
  if (!element?.getBoundingClientRect || !origin?.getBoundingClientRect) return () => {};

  let press: StagePointerEvent | undefined;
  function down(event: StagePointerEvent) {
    press = event.button === 0 && !event.target?.closest?.(controls) ? event : undefined;
  }

  function up(event: StagePointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return;
    const start = press;
    press = undefined;
    if (event.target?.closest?.(controls) || Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8) return;
    const rect = origin?.getBoundingClientRect();
    if (rect) onClick({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function cancel() {
    press = undefined;
  }

  element.addEventListener("pointerdown", down, true);
  element.addEventListener("pointerup", up, true);
  element.addEventListener("pointercancel", cancel, true);
  return () => {
    element.removeEventListener("pointerdown", down, true);
    element.removeEventListener("pointerup", up, true);
    element.removeEventListener("pointercancel", cancel, true);
  };
}
