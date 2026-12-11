import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { blankDrawing, drawingColors, drawingSize, drawLine } from "./mascot-drawing";

type Theme = PluginChatFooterItemProps["theme"];
type Point = { x: number; y: number };
type Stroke = { pointerId: number; point: Point | null; color: number; changed: boolean };

interface CanvasPen {
  fillStyle: string;
  clearRect(x: number, y: number, width: number, height: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
}

interface CanvasPointer {
  button: number;
  buttons: number;
  clientX: number;
  clientY: number;
  pointerId: number;
  pointerType: string;
  preventDefault(): void;
}

interface CanvasElement {
  width: number;
  height: number;
  style: { cssText: string };
  setAttribute(name: string, value: string): void;
  getContext(kind: "2d"): CanvasPen | null;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  addEventListener(type: string, listener: (event: CanvasPointer) => void): void;
  removeEventListener(type: string, listener: (event: CanvasPointer) => void): void;
  setPointerCapture(pointerId: number): void;
  hasPointerCapture(pointerId: number): boolean;
  releasePointerCapture(pointerId: number): void;
  remove(): void;
}

interface CanvasMount {
  ownerDocument: { createElement(tag: "canvas"): CanvasElement };
  appendChild(canvas: CanvasElement): void;
}

const maxUndo = 24;
const defaultColor = 2;
const colorNames = [
  "Eraser", "Ink", "White", "Amber", "Yellow", "Coral", "Berry", "Pink",
  "Violet", "Indigo", "Sky blue", "Blue", "Mint", "Teal", "Brown", "Slate",
];
const cellSize = `${100 / drawingSize}%`;
const canvasStyle = `
  position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;
  image-rendering:pixelated;touch-action:none;user-select:none;
  background-image:linear-gradient(to right,#191b284f 1px,transparent 1px),
    linear-gradient(to bottom,#191b284f 1px,transparent 1px),
    conic-gradient(#383c4c 25%,#484c5d 0 50%,#383c4c 0 75%,#484c5d 0);
  background-size:${cellSize} ${cellSize},${cellSize} ${cellSize},25% 25%;
`;

function renderPixels(pen: CanvasPen, pixels: string, previous = blankDrawing) {
  for (let index = 0; index < pixels.length; index++) {
    if (pixels[index] === previous[index]) continue;
    const x = index % drawingSize;
    const y = Math.floor(index / drawingSize);
    const color = drawingColors[Number.parseInt(pixels[index], 16)];
    if (color) {
      pen.fillStyle = color;
      pen.fillRect(x, y, 1, 1);
    } else {
      pen.clearRect(x, y, 1, 1);
    }
  }
}

function pointOnCanvas(canvas: CanvasElement, event: CanvasPointer): Point | null {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  if (width <= 0 || height <= 0) return null;
  const x = (event.clientX - left) / width;
  const y = (event.clientY - top) / height;
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
  return { x: Math.floor(x * drawingSize), y: Math.floor(y * drawingSize) };
}

export function DrawingEditor({ theme, initialPixels, onUse, onCancel }: {
  theme: Theme;
  initialPixels: string | null;
  onUse(pixels: string): void;
  onCancel(): void;
}) {
  const mountRef = useRef<View>(null);
  const surface = useRef<{ canvas: CanvasElement; pen: CanvasPen } | null>(null);
  const pixels = useRef(initialPixels ?? blankDrawing);
  const history = useRef<string[]>([]);
  const stroke = useRef<Stroke | null>(null);
  const brush = useRef(defaultColor);
  const [color, setColor] = useState(defaultColor);
  const [blank, setBlank] = useState(pixels.current === blankDrawing);
  const [canUndo, setCanUndo] = useState(false);

  const replacePixels = useCallback((next: string) => {
    const previous = pixels.current;
    if (next === previous) return;
    pixels.current = next;
    if (surface.current) renderPixels(surface.current.pen, next, previous);
    setBlank(next === blankDrawing);
  }, []);

  const remember = useCallback((previous: string) => {
    history.current.push(previous);
    if (history.current.length > maxUndo) history.current.shift();
    setCanUndo(true);
  }, []);

  const finishStroke = useCallback(() => {
    const pointerId = stroke.current?.pointerId;
    stroke.current = null;
    const canvas = surface.current?.canvas;
    if (pointerId !== undefined && canvas?.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
  }, []);

  useEffect(() => {
    const mount = mountRef.current as Partial<CanvasMount> | null;
    if (!mount?.ownerDocument || !mount.appendChild) return;
    const canvas = mount.ownerDocument.createElement("canvas");
    canvas.width = drawingSize;
    canvas.height = drawingSize;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    canvas.style.cssText = canvasStyle;
    canvas.setAttribute("aria-label", "32 by 32 pixel drawing canvas");
    canvas.setAttribute("data-testid", "playground-drawing-surface");
    mount.appendChild(canvas);
    surface.current = { canvas, pen };
    renderPixels(pen, pixels.current);

    function paint(active: Stroke, point: Point | null) {
      const start = active.point ?? point;
      active.point = point;
      if (!start || !point) return;
      const previous = pixels.current;
      const next = drawLine(previous, start, point, active.color);
      if (next === previous) return;
      if (!active.changed) remember(previous);
      active.changed = true;
      replacePixels(next);
    }

    function pointerDown(event: CanvasPointer) {
      if (event.button !== 0 || stroke.current) return;
      const point = pointOnCanvas(canvas, event);
      if (!point) return;
      event.preventDefault();
      const active = { pointerId: event.pointerId, point: null, color: brush.current, changed: false };
      stroke.current = active;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Without capture, pointerleave ends the stroke.
      }
      paint(active, point);
    }

    function pointerMove(event: CanvasPointer) {
      const active = stroke.current;
      if (!active || active.pointerId !== event.pointerId) return;
      if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
        finishStroke();
      } else {
        paint(active, pointOnCanvas(canvas, event));
      }
    }

    function pointerUp(event: CanvasPointer) {
      const active = stroke.current;
      if (!active || active.pointerId !== event.pointerId) return;
      paint(active, pointOnCanvas(canvas, event));
      finishStroke();
    }

    function pointerEnd(event: CanvasPointer) {
      if (stroke.current?.pointerId === event.pointerId) finishStroke();
    }

    function pointerLeave(event: CanvasPointer) {
      if (!canvas.hasPointerCapture(event.pointerId)) pointerEnd(event);
    }

    const listeners = {
      pointerdown: pointerDown,
      pointermove: pointerMove,
      pointerup: pointerUp,
      pointercancel: pointerEnd,
      lostpointercapture: pointerEnd,
      pointerleave: pointerLeave,
    };
    for (const [type, listener] of Object.entries(listeners)) canvas.addEventListener(type, listener);
    return () => {
      for (const [type, listener] of Object.entries(listeners)) canvas.removeEventListener(type, listener);
      finishStroke();
      surface.current = null;
      canvas.remove();
    };
  }, [finishStroke, remember, replacePixels]);

  function undo() {
    finishStroke();
    const previous = history.current.pop();
    if (previous === undefined) return;
    replacePixels(previous);
    setCanUndo(history.current.length > 0);
  }

  function clear() {
    finishStroke();
    if (pixels.current === blankDrawing) return;
    remember(pixels.current);
    replacePixels(blankDrawing);
  }

  const { colors } = theme;
  const text = { color: colors.foreground };
  const muted = { color: colors.foregroundMuted };
  const button = { borderColor: colors.border, backgroundColor: colors.surface2 };

  return (
    <View style={styles.editor} testID="playground-drawing-editor">
      <View style={styles.row}>
        <Text style={[styles.title, text]}>Draw a Custom mascot</Text>
        <Text style={[styles.label, muted]}>{drawingSize} × {drawingSize}</Text>
      </View>
      <View ref={mountRef} style={[styles.board, { borderColor: colors.border }]} />
      <View style={styles.palette} accessibilityRole="radiogroup" accessibilityLabel="Brush">
        {drawingColors.map((swatch, index) => {
          const active = color === index;
          return (
            <View key={index} style={styles.paletteCell}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={colorNames[index]}
                accessibilityState={{ checked: active }}
                onPress={() => { brush.current = index; setColor(index); }}
                style={[styles.swatch, { borderColor: active ? colors.foreground : colors.border, backgroundColor: colors.surface2 }]}
                testID={swatch ? `playground-drawing-color-${index}` : "playground-drawing-erase"}
              >
                {swatch
                  ? <View style={[styles.swatchColor, { backgroundColor: swatch }]} />
                  : <Text style={[styles.eraser, text]}>Erase</Text>}
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.row}>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={!canUndo} onPress={undo} style={[styles.action, button, !canUndo && styles.disabled]} testID="playground-drawing-undo">
            <Text style={[styles.label, text]}>Undo</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={blank} onPress={clear} style={[styles.action, button, blank && styles.disabled]} testID="playground-drawing-clear">
            <Text style={[styles.label, text]}>Clear</Text>
          </Pressable>
        </View>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.action} testID="playground-drawing-cancel">
            <Text style={[styles.label, text]}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={blank}
            onPress={() => { if (pixels.current !== blankDrawing) onUse(pixels.current); }}
            style={[styles.action, { backgroundColor: colors.foreground }, blank && styles.disabled]}
            testID="playground-drawing-use"
          >
            <Text style={[styles.label, { color: colors.surface0, fontWeight: "600" }]}>Use drawing</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { width: "100%", maxWidth: 320, alignSelf: "center", gap: 8 },
  board: { width: "100%", aspectRatio: 1, borderWidth: 1, borderRadius: 5, overflow: "hidden" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", rowGap: 5 },
  title: { fontSize: 13, fontWeight: "600" },
  label: { fontSize: 12 },
  palette: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -2 },
  paletteCell: { width: "12.5%", padding: 2 },
  swatch: { height: 32, borderWidth: 2, borderRadius: 4, padding: 2, justifyContent: "center", alignItems: "center" },
  swatchColor: { width: "100%", height: "100%", borderRadius: 2 },
  eraser: { fontSize: 9, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 5 },
  action: { minHeight: 32, borderWidth: 1, borderColor: "transparent", borderRadius: 4, justifyContent: "center", paddingHorizontal: 7 },
  disabled: { opacity: 0.45 },
});
