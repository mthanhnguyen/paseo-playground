export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  width: number;
  height: number;
}

export const swingMs = 132;
export const contactMs = 264;
export const strikeDurationMs = 490;

interface StrikePose {
  time: number;
  wrist: [number, number];
  handleAngle: number;
  tipX: number;
  tipY: number;
  aim: number;
  opacity: number;
}

// In profile, positive x runs from the shoulder toward the target. Angles are measured in that plane.
const poses: StrikePose[] = [
  { time: 0, wrist: [72, -10], handleAngle: -0.42, tipX: 0.31, tipY: -0.2, aim: 0, opacity: 0.56 },
  { time: 64, wrist: [57, -26], handleAngle: -1.48, tipX: -0.1, tipY: -0.45, aim: 0, opacity: 0.92 },
  { time: swingMs, wrist: [46, -43], handleAngle: -2.64, tipX: -0.93, tipY: -0.47, aim: 0, opacity: 1 },
  { time: 198, wrist: [94, -33], handleAngle: -0.58, tipX: -0.92, tipY: -0.69, aim: 0.12, opacity: 1 },
  { time: contactMs, wrist: [127, -7], handleAngle: 0.12, tipX: 0, tipY: 0, aim: 1, opacity: 1 },
  { time: 318, wrist: [125, 21], handleAngle: 0.47, tipX: 0.23, tipY: 0.13, aim: 1, opacity: 0.86 },
  { time: 402, wrist: [101, 34], handleAngle: 0.68, tipX: 0.56, tipY: 0.16, aim: 0.72, opacity: 0.43 },
  { time: strikeDurationMs, wrist: [75, 23], handleAngle: 0.72, tipX: 0.47, tipY: 0.1, aim: 0.43, opacity: 0 },
];

const upperArm = 61;
const forearm = 70;
const handle = 20;

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(max, value));
}

function between(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function nearestTarget<T extends Point>(origin: Point, targets: readonly T[]): T | undefined {
  let nearest: T | undefined;
  let distance = Infinity;
  for (const target of targets) {
    const next = (target.x - origin.x) ** 2 + (target.y - origin.y) ** 2;
    if (next >= distance) continue;
    nearest = target;
    distance = next;
  }
  return nearest;
}

export function sampleStrike(bounds: Bounds, target: Point, elapsed: number, origin?: Point) {
  const time = Math.min(strikeDurationMs, Math.max(0, elapsed));
  const next = poses.findIndex((pose, index) => index > 0 && time <= pose.time);
  const from = poses[next - 1];
  const to = poses[next];
  const progress = (time - from.time) / (to.time - from.time);
  const blend = progress * progress * (3 - 2 * progress);
  const defaultDirection = target.x < bounds.width / 2 ? -1 : 1;
  const direction: -1 | 1 = origin && Math.abs(target.x - origin.x) >= 55
    ? target.x > origin.x ? 1 : -1
    : defaultDirection;
  const start = origin ?? { x: target.x - direction * Math.min(148, bounds.width * 0.22), y: target.y - 42 };
  const opening = poses[0];
  const shoulder = {
    x: start.x - direction * (opening.wrist[0] + Math.cos(opening.handleAngle) * handle),
    y: start.y - opening.wrist[1] - Math.sin(opening.handleAngle) * handle,
  };
  const wx = between(from.wrist[0], to.wrist[0], blend);
  const wy = between(from.wrist[1], to.wrist[1], blend);
  const reach = Math.hypot(wx, wy);
  const near = (upperArm ** 2 - forearm ** 2 + reach ** 2) / (2 * reach);
  const fold = Math.sqrt(Math.max(0, upperArm ** 2 - near ** 2));
  const elbow = {
    x: shoulder.x + direction * (wx * near - wy * fold) / reach,
    y: shoulder.y + (wy * near + wx * fold) / reach,
  };
  const grip = { x: shoulder.x + direction * wx, y: shoulder.y + wy };
  const angle = between(from.handleAngle, to.handleAngle, blend);
  const axis = { x: direction * Math.cos(angle), y: Math.sin(angle) };
  const hand = { x: grip.x + axis.x * handle, y: grip.y + axis.y * handle };
  const lashLength = Math.min(330, bounds.width * 0.58, bounds.height * 0.7);
  const aim = between(from.aim, to.aim, blend);
  const tip = {
    x: clamp(between(start.x, target.x, aim) + direction * lashLength * between(from.tipX, to.tipX, blend), bounds.width),
    y: clamp(between(start.y, target.y, aim) + lashLength * between(from.tipY, to.tipY, blend), bounds.height),
  };
  const tipDistance = Math.hypot(tip.x - hand.x, tip.y - hand.y);
  const lead = Math.min(134, tipDistance * 0.48);
  const firstBend = { x: hand.x + axis.x * lead, y: hand.y + axis.y * lead };
  const secondBend = {
    x: between(hand.x, tip.x, 0.76),
    y: between(hand.y, tip.y, 0.72) - Math.min(90, tipDistance * 0.22),
  };
  const curve = Array.from({ length: 33 }, (_, index) => {
    const t = index / 32;
    const u = 1 - t;
    return {
      x: clamp(u ** 3 * hand.x + 3 * u * u * t * firstBend.x + 3 * u * t * t * secondBend.x + t ** 3 * tip.x, bounds.width),
      y: clamp(u ** 3 * hand.y + 3 * u * u * t * firstBend.y + 3 * u * t * t * secondBend.y + t ** 3 * tip.y, bounds.height),
    };
  });

  return { curve, arm: { shoulder, elbow, grip, direction }, opacity: between(from.opacity, to.opacity, blend) };
}
