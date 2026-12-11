import type { Bounds, Point } from "./strike";

declare const window: {
  devicePixelRatio?: number;
  matchMedia?(query: string): { matches: boolean };

};

interface CanvasContext {
  globalAlpha: number;
  lineWidth: number;
  lineCap: "round";
  lineJoin: "round";
  strokeStyle: string;
  fillStyle: string;
  shadowBlur: number;
  shadowColor: string;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  stroke(): void;
  fill(): void;
}

interface CanvasElement {
  width: number;
  height: number;
  style: { cssText: string };
  setAttribute(name: string, value: string): void;
  getContext(kind: "2d"): CanvasContext | null;
  remove(): void;
}

interface CanvasMount {
  ownerDocument: { createElement(tag: "canvas"): CanvasElement };
  appendChild(canvas: CanvasElement): void;
}

interface WhipPose {
  shoulder?: Point;
  elbow: Point;
  grip: Point;
  direction?: -1 | 1;
}

const crackLifetime = 125;

export function createWhipCanvas(ref: unknown, bounds: Bounds) {
  const mount = ref as Partial<CanvasMount> | null;
  if (!mount?.ownerDocument || !mount.appendChild || typeof window === "undefined") return null;
  const canvas = mount.ownerDocument.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) return null;

  const { width, height } = bounds;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  canvas.setAttribute("aria-hidden", "true");
  mount.appendChild(canvas);
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.lineCap = "round";
  pen.lineJoin = "round";

  let crack: { time: number; point: Point; angle: number } | undefined;

  return {
    draw(curve: Point[], time: number, opacity: number, pose?: WhipPose) {
      pen.clearRect(0, 0, width, height);
      trace(pen, curve, "#344055", 4.1, opacity * 0.44);
      pen.shadowBlur = 7;
      pen.shadowColor = "#ebf4ff";
      trace(pen, curve, "#edf7ff", 2.3, opacity * 0.52);
      pen.shadowBlur = 0;
      paintRibbon(pen, curve, opacity);
      if (pose) paintArm(pen, pose, curve[0]);
      if (crack) paintCrack(pen, crack.point, crack.angle, (time - crack.time) / crackLifetime);

      pen.globalAlpha = 1;
    },
    flash(point: Point, direction: Point, time: number) {
      if (reducedMotion) return;
      crack = { point, time, angle: Math.atan2(direction.y, direction.x) };
    },
    clear() {
      crack = undefined;
      pen.clearRect(0, 0, width, height);
    },
    dispose() {
      canvas.remove();
    },
  };
}

function paintArm(pen: CanvasContext, { shoulder, elbow, grip, direction = 1 }: WhipPose, attachment: Point): void {
  if (shoulder) {
    const upperX = elbow.x - shoulder.x;
    const upperY = elbow.y - shoulder.y;
    const shoulderX = -Math.hypot(upperX, upperY);
    const upper = polygonPainter(pen, elbow, Math.atan2(upperY, upperX), direction);

    upper("#476677", [[shoulderX - 6, -9], [shoulderX + 4, -17], [shoulderX + 18, -18], [-14, -13], [6, -10], [11, -2], [8, 10], [-8, 13], [shoulderX + 19, 16], [shoulderX + 4, 14], [shoulderX - 6, 7]], "#192b3a");
    upper("#7295a0", [[shoulderX, -8], [shoulderX + 7, -14], [shoulderX + 18, -15], [-16, -10], [-9, -6], [shoulderX + 17, -9], [shoulderX + 5, -5]]);
    upper("#304f61", [[shoulderX + 1, 5], [shoulderX + 18, 8], [-12, 6], [7, 6], [4, 10], [-8, 12], [shoulderX + 19, 15], [shoulderX + 6, 13]]);
  }

  const armX = grip.x - elbow.x;
  const armY = grip.y - elbow.y;
  const elbowX = -Math.hypot(armX, armY);
  const forearm = polygonPainter(pen, grip, Math.atan2(armY, armX), direction);

  forearm("#567e8d", [[elbowX - 6, -5], [elbowX, -12], [elbowX + 12, -13], [elbowX * 0.59, -11], [-23, -8], [-15, -6], [-15, 6], [-26, 9], [elbowX * 0.66, 12], [elbowX + 5, 11], [elbowX - 4, 6]], "#192b3a");
  forearm("#8aa8ae", [[elbowX + 1, -8], [elbowX + 12, -10], [elbowX * 0.59, -8], [-24, -6], [-27, -4], [elbowX * 0.6, -5], [elbowX + 5, -5]]);
  forearm("#35596a", [[elbowX + 1, 5], [elbowX * 0.7, 7], [-22, 4], [-15, 6], [-26, 8], [elbowX * 0.66, 11], [elbowX + 5, 10]]);
  forearm("#d5a07b", [[-20, -6], [-8, -6], [-4, -3], [-5, 5], [-18, 6]], "#513a31");
  forearm("#2c4956", [[-26, -9], [-16, -8], [-14, -6], [-14, 7], [-25, 9]], "#1d2d38");
  forearm("#a2b8b5", [[-23, -6.5], [-19.5, -6], [-18.5, 5.5], [-22, 6]]);

  const handleX = attachment.x - grip.x;
  const handleY = attachment.y - grip.y;
  const tip = Math.hypot(handleX, handleY);
  const handle = polygonPainter(pen, grip, Math.atan2(handleY, handleX), direction);
  const ferrule = Math.max(0, tip - 5);

  handle("#895239", [[-16, -4], [-13, -5], [ferrule, -3], [tip, -2], [tip, 2], [ferrule, 3], [-13, 5], [-16, 4]], "#34231d");
  handle("#cb8c57", [[-14, -3], [ferrule, -2.5], [ferrule, -0.9], [-14, -1]]);
  handle("#d5a45d", [[-17, -3.4], [-14, -4.2], [-13, 4.2], [-16, 4.5]], "#553729");
  handle("#e9b45f", [[ferrule, -3.7], [tip, -2.5], [tip, 2.5], [ferrule, 3.7]], "#654429");
  handle("#f9db95", [[ferrule + 0.7, -2.7], [tip - 0.6, -1.9], [tip - 0.6, -0.7], [ferrule + 0.7, -1]]);

  forearm("#ba805d", [[-13, -5], [-6, -7], [5, -7], [11, -5], [14, -1], [14, 3], [11, 7], [5, 9], [-5, 8], [-13, 5]], "#4d342a");
  forearm("#985d46", [[-12, 3], [-5, 4.7], [5, 5.3], [12, 2.7], [11, 6.5], [5, 8], [-5, 7.3], [-12, 5]]);
  forearm("#7e4e3e", [[13, 1], [8, 1.8], [6, 3], [9, 2.9], [13, 2.1]]);
  forearm("#7e4e3e", [[11.5, 4.2], [7.5, 5.2], [6.4, 6.4], [10.5, 5.6]]);
  forearm("#dea37c", [[-10, -4.7], [-7, -8], [-1, -10], [6, -9], [11, -6], [12, -3.3], [10, -1.4], [6, -2.2], [1, -4.9], [-4, -3.3], [-6.3, -1.8]], "#704a36");
  forearm("#efbe94", [[-6.5, -7], [-1, -8.8], [5.7, -8], [9, -6.1], [4.2, -6.5], [-1.2, -7.2]]);
}

function polygonPainter(pen: CanvasContext, origin: Point, angle: number, direction: -1 | 1) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return (color: string, vertices: [number, number][], outline?: string) => {
    pen.beginPath();
    vertices.forEach(([x, y], index) => {
      const screenX = origin.x + x * cosine - y * sine * direction;
      const screenY = origin.y + x * sine + y * cosine * direction;
      if (index === 0) pen.moveTo(screenX, screenY);
      else pen.lineTo(screenX, screenY);
    });
    pen.closePath();
    pen.fillStyle = color;
    pen.fill();
    if (outline) {
      pen.lineWidth = 1.15;
      pen.strokeStyle = outline;
      pen.stroke();
    }
  };
}

function trace(pen: CanvasContext, curve: Point[], color: string, width: number, opacity: number): void {
  pen.lineWidth = width;
  pen.strokeStyle = color;
  pen.globalAlpha = opacity;
  pen.beginPath();
  pen.moveTo(curve[0].x, curve[0].y);
  for (const point of curve.slice(1)) pen.lineTo(point.x, point.y);
  pen.stroke();
}

function paintRibbon(pen: CanvasContext, curve: Point[], opacity: number): void {
  const last = curve.length - 1;
  const ribbon = curve.map((point, index) => {
    const before = curve[Math.max(index - 1, 0)];
    const after = curve[Math.min(index + 1, last)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.max(0.1, Math.hypot(dx, dy));
    const radius = 0.68 + 0.72 * Math.sin(Math.PI * (index + last * 0.15) / (last * 1.2));
    return { point, x: -dy * radius / length, y: dx * radius / length };
  });

  pen.beginPath();
  const first = ribbon[0];
  pen.moveTo(first.point.x + first.x, first.point.y + first.y);
  for (const { point, x, y } of ribbon.slice(1)) pen.lineTo(point.x + x, point.y + y);
  for (let index = last; index >= 0; index--) {
    const { point, x, y } = ribbon[index];
    pen.lineTo(point.x - x, point.y - y);
  }
  pen.closePath();
  pen.fillStyle = "#fffefe";
  pen.globalAlpha = opacity;
  pen.fill();
}

function paintCrack(pen: CanvasContext, point: Point, direction: number, progress: number): void {
  if (progress >= 1) return;
  pen.lineWidth = 1.8;
  pen.strokeStyle = "#fff0bd";
  pen.globalAlpha = 1 - progress;
  pen.beginPath();
  for (const offset of [-1.24, -0.55, 0.34, 1.04]) {
    const angle = direction + offset;
    const from = 2 + progress * 9;
    const to = from + 9 - Math.abs(offset) * 2;
    pen.moveTo(point.x + Math.cos(angle) * from, point.y + Math.sin(angle) * from);
    pen.lineTo(point.x + Math.cos(angle) * to, point.y + Math.sin(angle) * to);
  }
  pen.stroke();
}
