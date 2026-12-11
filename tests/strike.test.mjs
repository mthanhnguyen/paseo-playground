import assert from "node:assert/strict";
import test from "node:test";
import { contactMs, nearestTarget, sampleStrike, strikeDurationMs, swingMs } from "../client/strike.ts";

const bounds = { width: 880, height: 634 };
const right = { x: 821.5, y: 602 };
const left = { x: bounds.width - right.x, y: right.y };

test("the side-on swing loads behind the wrist and extends laterally into the target", () => {
  const windup = sampleStrike(bounds, right, swingMs);
  const contact = sampleStrike(bounds, right, contactMs);
  assert.ok(windup.curve[0].x - windup.curve.at(-1).x > 85);
  assert.ok(contact.arm.grip.x - windup.arm.grip.x > 65);
  assert.ok(Math.abs(contact.arm.grip.y - windup.arm.grip.y) < 52);
  assert.ok(contact.arm.elbow.x > contact.arm.shoulder.x);
  assert.ok(contact.arm.grip.x > contact.arm.elbow.x);
  assert.equal(contact.arm.direction, 1);
  assert.deepEqual(contact.curve.at(-1), right);
  assert.equal(contact.opacity, 1);
  assert.equal(sampleStrike(bounds, right, strikeDurationMs).opacity, 0);
});

test("the attack mirrors around both mascots and stays within the viewport", () => {
  for (let time = 0; time <= strikeDurationMs; time += 12) {
    const a = sampleStrike(bounds, left, time).curve;
    const b = sampleStrike(bounds, right, time).curve;
    for (let i = 0; i < a.length; i++) {
      assert.ok(a[i].x >= 0 && a[i].x <= bounds.width && a[i].y >= 0 && a[i].y <= bounds.height);
      assert.ok(Math.abs(a[i].x + b[i].x - bounds.width) < 1e-8);
      assert.ok(Math.abs(a[i].y - b[i].y) < 1e-8);
    }
  }
});

test("a click far from both mascots starts the lash and arm near the pointer and reaches the nearest one", () => {
  const origin = { x: 635, y: 109 };
  const target = nearestTarget(origin, [left, right]);
  assert.equal(target, right);
  const start = sampleStrike(bounds, target, 0, origin);
  assert.deepEqual(start.curve[0], origin);
  assert.ok(Math.hypot(start.arm.grip.x - origin.x, start.arm.grip.y - origin.y) < 21);
  assert.ok(Math.abs(Math.hypot(start.arm.elbow.x - start.arm.grip.x, start.arm.elbow.y - start.arm.grip.y) - 70) < 1e-6);
  assert.ok(Math.abs(Math.hypot(start.arm.elbow.x - start.arm.shoulder.x, start.arm.elbow.y - start.arm.shoulder.y) - 61) < 1e-6);
  assert.deepEqual(sampleStrike(bounds, target, contactMs, origin).curve.at(-1), target);
});
