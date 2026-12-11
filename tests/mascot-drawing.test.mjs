import assert from "node:assert/strict";
import test from "node:test";
import { blankDrawing, drawLine, drawingSize, isMascotDrawing, makeDrawingSprite } from "../client/mascot-drawing.ts";

test("a fast diagonal stroke paints each cell and can be erased", () => {
  const start = { x: 0, y: 0 };
  const end = { x: drawingSize - 1, y: drawingSize - 1 };
  const pixels = drawLine(blankDrawing, start, end, 12);
  assert.equal(pixels.length, drawingSize ** 2);
  for (let row = 0; row < drawingSize; row++) {
    assert.equal(pixels[row * drawingSize + row], "c");
  }
  assert.equal(pixels.replaceAll("0", "").length, drawingSize);
  assert.equal(drawLine(pixels, end, start, 0), blankDrawing);
});

test("drawing data requires a correctly sized palette grid and at least one painted pixel", () => {
  assert.equal(isMascotDrawing(blankDrawing), false);
  assert.equal(isMascotDrawing("1"), false);
  assert.equal(isMascotDrawing("g" + blankDrawing.slice(1)), false);
  assert.equal(isMascotDrawing("f" + blankDrawing.slice(1) + "\n"), false);
  assert.equal(isMascotDrawing("f" + blankDrawing.slice(1)), true);
});

function recordDrawing(t, pixels) {
  const rectangles = [];
  const context = {
    fillStyle: "",
    fillRect(x, y, width, height) {
      rectangles.push([x, y, width, height, this.fillStyle]);
    },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toDataURL: () => "data:image/png;base64,",
  };
  globalThis.document = { createElement: () => canvas };
  t.after(() => { delete globalThis.document; });
  const sprite = makeDrawingSprite(pixels);
  return { sprite, rectangles };
}

test("a one-pixel drawing fills the sprite regardless of its location on the grid", (t) => {
  const point = { x: 23, y: 7 };
  const pixels = drawLine(blankDrawing, point, point, 12);
  const { sprite, rectangles } = recordDrawing(t, pixels);
  assert.equal(sprite.width, 40);
  assert.equal(sprite.height, 40);
  assert.deepEqual(rectangles, [[0, 0, 40, 40, "#72db92"]]);
});

test("a rectangular drawing fills its longest side with crisp, adjacent cells", (t) => {
  const pixels = drawLine(blankDrawing, { x: 7, y: 15 }, { x: 19, y: 15 }, 12);
  const drawing = drawLine(pixels, { x: 19, y: 16 }, { x: 19, y: 18 }, 10);
  const { rectangles } = recordDrawing(t, drawing);
  assert.deepEqual(rectangles[0], [0, 14, 3, 3, "#72db92"]);
  assert.deepEqual(rectangles[6], [18, 14, 4, 3, "#72db92"]);
  assert.deepEqual(rectangles.at(-1), [37, 23, 3, 3, "#68c6ff"]);
  assert.deepEqual(rectangles.slice(0, 13).map(([x, , width]) => x + width),
    [3, 6, 9, 12, 15, 18, 22, 25, 28, 31, 34, 37, 40]);
});
