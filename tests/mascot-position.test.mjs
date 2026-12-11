import assert from "node:assert/strict";
import test from "node:test";
import { defaultPositions, fitMascotScale, listenForMascotDrags, mascotCenter, positionFromCenter, scaleFromCorner } from "../client/mascot-position.ts";

const bounds = { width: 880, height: 574 };

test("unset positions retain the original mirrored floor positions as the stage resizes", () => {
  assert.deepEqual(defaultPositions, { claude: null, codex: null, custom: null });
  assert.deepEqual(mascotCenter("claude", bounds, defaultPositions.claude), { x: 58.5, y: 542 });
  assert.deepEqual(mascotCenter("codex", bounds, defaultPositions.codex), { x: 821.5, y: 542 });
  assert.deepEqual(mascotCenter("claude", { width: 480, height: 340 }, null), { x: 35.1, y: 308 });
});

test("a large custom mascot has room for its art and handles at every edge", () => {
  assert.deepEqual(mascotCenter("custom", bounds, null, 120), { x: 440, y: 506 });
  const upperLeft = { x: -100, y: -100 };
  const position = positionFromCenter(upperLeft, bounds, 120);
  assert.deepEqual(position, { x: 0, y: 0 });
  assert.deepEqual(mascotCenter("custom", bounds, position, 120), { x: 68, y: 105 });
  assert.equal(fitMascotScale(3, { width: 70, height: 350 }, 40), 1.35);
});

test("corner drags scale uniformly, reverse direction with the corner and clamp before crossing the center", () => {
  assert.equal(scaleFromCorner(1.25, { x: 40, y: -40 }, "ne", 40), 3);
  assert.equal(scaleFromCorner(1.25, { x: -10, y: -10 }, "nw", 40), 1.75);
  assert.equal(scaleFromCorner(1.25, { x: 40, y: -40 }, "sw", 40), 0.75);
  assert.equal(scaleFromCorner(1.25, { x: 20, y: -20 }, "se", 40), 1.25);
});

test("drag coordinates clamp within the overlay bounds", () => {
  const bottomLeft = positionFromCenter({ x: -150, y: 800 }, bounds);
  const topRight = positionFromCenter({ x: 1100, y: -100 }, bounds);
  assert.deepEqual(bottomLeft, { x: 0, y: 1 });
  assert.deepEqual(topRight, { x: 1, y: 0 });
  assert.deepEqual(mascotCenter("claude", bounds, bottomLeft), { x: 34, y: 542 });
  assert.deepEqual(mascotCenter("codex", bounds, topRight), { x: 846, y: 58 });
  assert.deepEqual(mascotCenter("codex", bounds, { x: 2, y: -1 }), { x: 846, y: 58 });
});

test("a stored position preserves its fraction of the safe area after resizing", () => {
  const position = positionFromCenter({ x: 237, y: 421 }, bounds);
  assert.deepEqual(position, { x: 0.25, y: 0.75 });
  assert.deepEqual(mascotCenter("codex", bounds, position), { x: 237, y: 421 });
  assert.deepEqual(mascotCenter("codex", { width: 468, height: 282 }, position), { x: 134, y: 202 });
});

test("collapsed bounds keep both the stored and default centers on the visible stage", () => {
  const tiny = { width: 40, height: 40 };
  assert.deepEqual(positionFromCenter({ x: 10, y: 90 }, tiny), { x: 0.5, y: 0.5 });
  for (const position of [null, { x: 0, y: 1 }]) {
    const center = mascotCenter("codex", tiny, position);
    assert.equal(center.x, 20);
    assert.ok(center.y >= 0 && center.y <= 40);
  }
  assert.deepEqual(mascotCenter("codex", { width: 0, height: 0 }, null), { x: 0, y: 0 });
});

class PointerStage extends EventTarget {
  ownerDocument = { defaultView: new EventTarget() };
  captures = new Set();

  getBoundingClientRect() {
    return { left: 120, top: 65 };
  }

  setPointerCapture(pointerId) {
    this.captures.add(pointerId);
  }

  hasPointerCapture(pointerId) {
    return this.captures.has(pointerId);
  }

  releasePointerCapture(pointerId) {
    this.captures.delete(pointerId);
    this.pointer("lostpointercapture", { pointerId });
  }

  pointer(type, { pointerId = 1, button = 0, x = 0, y = 0, testId } = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), { pointerId, button, clientX: x, clientY: y });
    if (testId) {
      Object.defineProperty(event, "target", {
        value: {
          closest: (selector) => selector.includes(`[data-testid="${testId}"]`)
            ? { getAttribute: (attribute) => attribute === "data-testid" ? testId : null }
            : null,
        },
      });
    }
    this.dispatchEvent(event);
    return event;
  }
}

test("only an accepted drag handle starts capture and reports stage-local coordinates", () => {
  const stage = new PointerStage();
  const calls = [];
  const dispose = listenForMascotDrags(stage, {
    start(kind, point) {
      calls.push(["start", kind, point]);
      return kind === "claude";
    },
    move: (kind, point) => calls.push(["move", kind, point]),
    end: (kind, point) => calls.push(["end", kind, point]),
    cancel: () => calls.push(["cancel"]),
  });

  assert.equal(stage.pointer("pointerdown", { testId: "playground-chat" }).defaultPrevented, false);
  assert.equal(stage.pointer("pointerdown", { testId: "playground-drag-claude", button: 2 }).defaultPrevented, false);
  assert.equal(stage.pointer("pointerdown", { testId: "playground-drag-codex", x: 150, y: 120 }).defaultPrevented, false);
  assert.equal(stage.hasPointerCapture(1), false);
  assert.equal(stage.pointer("pointerdown", { testId: "playground-drag-claude", x: 160, y: 130 }).defaultPrevented, true);
  assert.equal(stage.hasPointerCapture(1), true);
  stage.pointer("pointermove", { pointerId: 2, x: 180, y: 140 });
  stage.pointer("pointermove", { x: 190, y: 150 });
  stage.pointer("pointerup", { x: 200, y: 170 });
  dispose();
  stage.pointer("pointerdown", { testId: "playground-drag-claude" });

  assert.deepEqual(calls, [
    ["start", "codex", { x: 30, y: 55 }],
    ["start", "claude", { x: 40, y: 65 }],
    ["move", "claude", { x: 70, y: 85 }],
    ["end", "claude", { x: 80, y: 105 }],
  ]);
  assert.equal(stage.hasPointerCapture(1), false);
});

test("each mascot's corners and body start distinct gestures", () => {
  const stage = new PointerStage();
  const starts = [];
  const dispose = listenForMascotDrags(stage, {
    start(kind, point, corner) {
      starts.push([kind, corner]);
      return true;
    },
    move: () => {},
    end: () => {},
    cancel: () => {},
  });

  for (const kind of ["claude", "codex", "custom"]) {
    stage.pointer("pointerdown", { testId: `playground-resize-${kind}-ne` });
    stage.pointer("pointerup");
    stage.pointer("pointerdown", { testId: `playground-drag-${kind}` });
    stage.pointer("pointerup");
  }
  dispose();
  assert.deepEqual(starts, [
    ["claude", "ne"], ["claude", undefined], ["codex", "ne"], ["codex", undefined],
    ["custom", "ne"], ["custom", undefined],
  ]);
});

test("pointer cancellation, lost capture, window blur and disposal each end an active drag once", () => {
  const stage = new PointerStage();
  const completed = [];
  const dispose = listenForMascotDrags(stage, {
    start: () => true,
    move: () => {},
    end: () => completed.push("end"),
    cancel: () => completed.push("cancel"),
  });
  const start = () => stage.pointer("pointerdown", { testId: "playground-drag-codex" });

  start();
  stage.pointer("lostpointercapture", { testId: "playground-drag-codex" });
  stage.pointer("pointercancel", { pointerId: 2 });
  assert.deepEqual(completed, []);
  stage.pointer("pointercancel");
  stage.pointer("pointerup");
  start();
  stage.releasePointerCapture(1);
  start();
  stage.ownerDocument.defaultView.dispatchEvent(new Event("blur"));
  start();
  dispose();
  stage.ownerDocument.defaultView.dispatchEvent(new Event("blur"));

  assert.deepEqual(completed, ["cancel", "cancel", "cancel", "cancel"]);
  assert.equal(stage.hasPointerCapture(1), false);
});
