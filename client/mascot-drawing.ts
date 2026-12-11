export const drawingSize = 32;
export const drawingSpriteSize = 40;
export const blankDrawing = "0".repeat(drawingSize * drawingSize);
export const drawingColors = [
  null, "#141421", "#f5f5fa", "#eca64d", "#f0de65", "#e16f67", "#a63b61", "#f4a9cf",
  "#8e6ada", "#4d60cd", "#68c6ff", "#338bb4", "#72db92", "#2d9476", "#ad7149", "#8b96ac",
] as const;

const invalidPixel = /[^0-9a-f]/;

export function isMascotDrawing(pixels: string): boolean {
  return pixels.length === blankDrawing.length && !invalidPixel.test(pixels) && pixels !== blankDrawing;
}

type GridPoint = { x: number; y: number };

export function drawLine(pixels: string, start: GridPoint, end: GridPoint, color: number): string {
  const cells = pixels.split("");
  const value = color.toString(16);
  let { x, y } = start;
  const width = Math.abs(end.x - x);
  const height = -Math.abs(end.y - y);
  const stepX = x < end.x ? 1 : -1;
  const stepY = y < end.y ? 1 : -1;
  let error = width + height;

  while (true) {
    cells[y * drawingSize + x] = value;
    if (x === end.x && y === end.y) break;
    const doubledError = error * 2;
    if (doubledError >= height) {
      error += height;
      x += stepX;
    }
    if (doubledError <= width) {
      error += width;
      y += stepY;
    }
  }
  return cells.join("");
}

interface SpriteCanvas {
  width: number;
  height: number;
  getContext(kind: "2d"): {
    fillStyle: string;
    fillRect(x: number, y: number, width: number, height: number): void;
  } | null;
  toDataURL(type: "image/png"): string;
}

declare const document: { createElement(tag: "canvas"): SpriteCanvas };

export function makeDrawingSprite(pixels: string) {
  if (typeof document === "undefined" || !isMascotDrawing(pixels)) return null;
  const canvas = document.createElement("canvas");
  const size = drawingSpriteSize;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;

  let left = drawingSize, right = 0, top = drawingSize, bottom = 0;
  for (let index = 0; index < pixels.length; index++) {
    if (pixels[index] === "0") continue;
    const x = index % drawingSize;
    const y = Math.floor(index / drawingSize);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }

  const width = right - left + 1;
  const height = bottom - top + 1;
  const scale = size / Math.max(width, height);
  const offsetX = Math.floor((size - Math.round(width * scale)) / 2);
  const offsetY = Math.floor((size - Math.round(height * scale)) / 2);
  // Round shared edges so fractional scales keep adjoining cells sharp and flush.
  for (let y = top; y <= bottom; y++) {
    const startY = Math.round((y - top) * scale);
    const endY = Math.round((y - top + 1) * scale);
    for (let x = left; x <= right; x++) {
      const color = drawingColors[parseInt(pixels[y * drawingSize + x], 16)];
      if (!color) continue;
      const startX = Math.round((x - left) * scale);
      const endX = Math.round((x - left + 1) * scale);
      context.fillStyle = color;
      context.fillRect(offsetX + startX, offsetY + startY, endX - startX, endY - startY);
    }
  }
  return { uri: canvas.toDataURL("image/png"), width: size, height: size };
}
