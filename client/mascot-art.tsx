import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, Platform, StyleSheet, View } from "react-native";
import { drawingSpriteSize, makeDrawingSprite } from "./mascot-drawing";
import { getWardrobeClothing, getWardrobeHat, getWardrobeSprite, wardrobeHatOffset } from "./wardrobe-art";
import { originalLook, type MascotKind, type MascotLook, type PresetMascotKind } from "./wardrobe";

export const presetMascotFrameSize = 48;

type Mode = "idle" | "armed" | "hit" | "turbo";
type Pose = {
  ms: number;
  x?: number;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  roll?: number;
  flash?: "white" | "gold";
  blink?: boolean;
  hoodX?: number;
  hoodY?: number;
  hoodScaleY?: number;
  hoodRoll?: number;
};

const animations: Record<PresetMascotKind, Record<Mode, readonly Pose[]>> = {
  claude: {
    idle: [
      { ms: 320 },
      { ms: 125, scaleY: 0.9, blink: true },
      { ms: 150, x: -2, y: -6 },
      { ms: 145, y: -3 },
      { ms: 150, x: 2, scaleX: 1.06, scaleY: 0.9 },
      { ms: 335 },
    ],
    armed: [
      { ms: 160, x: -2, scaleX: 1.1, scaleY: 0.78, blink: true },
      { ms: 120, x: -3, y: -3, scaleY: 0.88 },
      { ms: 180, x: -1, scaleX: 1.08, scaleY: 0.84 },
    ],
    turbo: [
      { ms: 62, x: 2, y: -4, scaleY: 0.93, roll: 5 },
      { ms: 49, x: 1, y: -2, scaleY: 0.86, roll: 3 },
      { ms: 62, x: 3, y: -4, scaleY: 0.92, roll: 7 },
      { ms: 49, x: 2, y: -1, scaleY: 0.86, roll: 4 },
    ],
    hit: [
      { ms: 80, x: 8, y: -1, scaleX: 1.28, scaleY: 0.57, roll: -8, flash: "white" },
      { ms: 74, x: 22, y: -29, scaleX: 0.8, scaleY: 1.28, roll: -19, flash: "gold" },
      { ms: 105, x: 38, y: -48, scaleX: 0.84, scaleY: 1.22, roll: -26, blink: true },
      { ms: 93, x: 30, y: -32, roll: 12 },
      { ms: 75, x: 10, y: -2, scaleX: 1.22, scaleY: 0.74, roll: 11, blink: true },
      { ms: 93, x: 5, y: -9, scaleX: 0.96, scaleY: 1.07, roll: -5 },
      { ms: 0 },
    ],
  },
  codex: {
    idle: [
      { ms: 240 },
      { ms: 190, y: -3, hoodX: -2 },
      { ms: 190, y: -6, hoodX: 1 },
      { ms: 190, y: -3, hoodX: 2 },
      { ms: 270, hoodScaleY: 0.93 },
    ],
    armed: [
      { ms: 150, x: 2, hoodX: 3, hoodScaleY: 0.84 },
      { ms: 185, x: 1, y: -2, hoodX: 2, hoodScaleY: 0.94 },
      { ms: 170, x: 3, hoodX: 1, hoodScaleY: 0.88 },
    ],
    turbo: [
      { ms: 62, x: -1, y: -4, scaleY: 0.95, roll: -5, hoodX: -1 },
      { ms: 49, x: -2, y: -2, scaleY: 0.89, roll: -3, hoodY: 1 },
      { ms: 62, x: -3, y: -4, scaleY: 0.93, roll: -7, hoodX: -2 },
      { ms: 49, x: -2, y: -1, scaleY: 0.88, roll: -4, hoodY: 1 },
    ],
    hit: [
      { ms: 76, x: -9, y: -9, scaleX: 1.1, scaleY: 0.84, roll: 15, flash: "white", hoodX: 3, hoodY: -3, hoodScaleY: 0.66, hoodRoll: 12 },
      { ms: 88, x: -27, y: -25, scaleY: 1.14, roll: 24, flash: "gold", hoodX: 4, hoodY: -6, hoodRoll: -22 },
      { ms: 94, x: -35, y: -43, scaleX: 0.96, scaleY: 1.04, roll: 20, hoodX: -3, hoodY: -8, hoodScaleY: 1.15, hoodRoll: -26 },
      { ms: 92, x: -21, y: -21, scaleY: 1.05, roll: -15, hoodX: 3, hoodY: -3, hoodRoll: 17 },
      { ms: 82, x: -7, scaleX: 1.14, scaleY: 0.78, roll: -8, hoodX: 1, hoodScaleY: 0.8, hoodRoll: -8 },
      { ms: 88, x: -4, y: -7, scaleY: 1.03, roll: 7, hoodY: -3, hoodScaleY: 1.08, hoodRoll: 6 },
      { ms: 0 },
    ],
  },
};
const claudeEyeCovers = {
  original: "#cc7658", rose: "#d5839e", mint: "#73bca4", violet: "#a890d8",
  sunset: "#efae5a", ocean: "#599fd0", slate: "#7c899f",
};
const pixelatedDrawing = { resizeMode: "contain", imageRendering: "pixelated" } as const;

export const MascotArt = memo(function MascotArt({
  kind,
  hit,
  armed = false,
  turbo = false,
  hitId,
  look = originalLook,
  preview = false,
  scale = 1,
  staticPose = false,
}: {
  kind: MascotKind;
  hit: boolean;
  armed?: boolean;
  turbo?: boolean;
  hitId?: number;
  look?: MascotLook;
  preview?: boolean;
  scale?: number;
  staticPose?: boolean;
}) {
  const drawing = useMemo(
    () => kind === "custom" && look.drawing ? makeDrawingSprite(look.drawing) : null,
    [kind, look.drawing],
  );
  const requestedFacing = drawing && look.facing === "back" ? "front" : look.facing;
  const [facing, setFacing] = useState(requestedFacing);
  const turnScale = useRef(new Animated.Value(1)).current;
  const back = facing === "back";
  const sprite = kind === "custom" ? drawing : getWardrobeSprite(kind, look.skin, back, look.shape);
  const hasSprite = sprite !== null;
  const clothing = kind === "custom" ? undefined : getWardrobeClothing(kind, look.clothes, back, look.shape);
  const hat = kind === "custom" ? undefined : getWardrobeHat(kind, look.hat, back, look.shape);
  const mode = staticPose ? "idle" : hit ? "hit" : turbo ? "turbo" : armed ? "armed" : "idle";
  const sequence = animations[kind === "custom" ? "claude" : kind][mode];
  const reaction = hit ? hitId : undefined;
  const [frame, setFrame] = useState<{ sequence: readonly Pose[]; reaction?: number; index: number }>();
  const index = !staticPose && frame?.sequence === sequence && frame.reaction === reaction ? frame.index : 0;

  useEffect(() => {
    if (preview || staticPose || !hasSprite) return;
    let index = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function showPose() {
      setFrame({ sequence, reaction, index });
      if (mode === "hit" && index === sequence.length - 1) return;
      timer = setTimeout(() => {
        index = (index + 1) % sequence.length;
        showPose();
      }, sequence[index].ms);
    }

    showPose();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [mode, reaction, sequence, preview, staticPose, hasSprite]);

  useEffect(() => {
    let unturn: ReturnType<typeof Animated.timing> | undefined;
    if (preview || Platform.OS !== "web" || facing === requestedFacing) {
      setFacing(requestedFacing);
      turnScale.setValue(1);
      return;
    }
    const turn = Animated.timing(turnScale, { toValue: 0.28, duration: 85, useNativeDriver: false, isInteraction: false });
    turn.start(({ finished }) => {
      if (!finished) return;
      setFacing(requestedFacing);
      unturn = Animated.timing(turnScale, { toValue: 1, duration: 105, useNativeDriver: false, isInteraction: false });
      unturn.start();
    });
    return () => { turn.stop(); unturn?.stop(); };
  // Keep both halves of the turn together when the displayed sprite changes midway.
  }, [requestedFacing, preview, turnScale]);

  const heading = facing === "left" ? -0.87 : facing === "right" ? 0.87 : 1;
  const turnedWidth = useMemo(() => Animated.multiply(turnScale, heading), [turnScale, heading]);
  if (!sprite) return null;

  const {
    x = 0, y = 0, scaleX = 1, scaleY = 1, roll = 0, flash, blink,
    hoodX = 0, hoodY = 0, hoodScaleY = 1, hoodRoll = 0,
  } = sequence[index];
  const size = { width: sprite.width, height: sprite.height };
  const frameSize = (kind === "custom" ? drawingSpriteSize : presetMascotFrameSize) * scale;
  const spriteId = preview ? undefined : `playground-${kind}-sprite`;
  const tint = flash ? { tintColor: flash === "white" ? "#fffdf5" : kind === "custom" ? "#f7b6f5" : "#ffd477" } : undefined;
  const glow = Platform.OS === "web" && flash
    ? (kind === "custom" ? styles.customGlow : flash === "white" ? styles.whiteGlow : styles.goldGlow)
    : undefined;
  const hoodTransform = {
    transform: [
      { translateX: hoodX },
      { translateY: hoodY + hoodHeight * (1 - hoodScaleY) / 2 },
      { rotate: `${hoodRoll}deg` as const },
      { scaleY: hoodScaleY },
    ],
  };
  const hoodSize = { width: sprite.width, height: hoodHeight };

  return (
    <View pointerEvents="none" style={[styles.frame, { width: frameSize, height: frameSize }]}>
      <View
        testID={preview ? undefined : `playground-${kind}-pose-${mode}-${index}`}
        style={[styles.pose, size, {
          transform: [
            // Keep the original bottom edge fixed as the layered pose scales.
            { translateY: size.height * (1 - scale) / 2 },
            { scale },
            { translateX: x },
            { translateY: y + size.height * (1 - scaleY) / 2 },
            { rotate: `${roll}deg` },
            { scaleX },
            { scaleY },
          ],
        }]}
      >
        <Animated.View
          style={[size, glow, { transform: [{ scaleX: turnedWidth }] }]}
          {...(preview ? {} : { dataSet: { art: drawing ? "drawing" : "preset", facing, shape: look.shape, skin: look.skin, clothes: look.clothes, hat: look.hat } })}
          testID={preview ? undefined : `playground-${kind}-model`}
        >
          {flash && <View pointerEvents="none" style={StyleSheet.absoluteFillObject} testID={`playground-${kind}-hit-flash`} />}
          {drawing ? (
            <Image source={drawing} style={[size, Platform.OS === "web" && pixelatedDrawing, tint]} resizeMode="contain" testID={spriteId} />
          ) : kind === "claude" ? (
            <>
              <Image source={sprite} style={[size, tint]} resizeMode="contain" testID={spriteId} />
              {blink && !back && (
                <>
                  <View style={[styles.eye, { left: 12, width: 5, backgroundColor: claudeEyeCovers[look.skin] }]} />
                  <View style={[styles.eye, { left: 31, width: 4, backgroundColor: claudeEyeCovers[look.skin] }]} />
                </>
              )}
            </>
          ) : (
            <>
              <View style={[styles.crop, { top: hoodHeight, width: sprite.width, height: sprite.height - hoodHeight }]}>
                <Image source={sprite} style={[size, tint, styles.slice, { top: -hoodHeight }]} resizeMode="contain" />
              </View>
              <View style={[styles.slice, hoodSize, hoodTransform]}>
                <View style={[styles.crop, hoodSize]}>
                  <Image source={sprite} style={[size, tint, styles.slice]} resizeMode="contain" testID={spriteId} />
                </View>
              </View>
            </>
          )}
          {clothing && (
            <Image source={clothing} style={[size, styles.slice, tint]} resizeMode="contain" testID={preview ? undefined : `playground-${kind}-clothing`} />
          )}
          {hat && (
            <View style={[styles.slice, kind === "codex" ? hoodSize : size, kind === "codex" && hoodTransform]}>
              <Image source={hat} style={[{ width: hat.width, height: hat.height }, styles.slice, styles.hat, tint]} resizeMode="contain" testID={preview ? undefined : `playground-${kind}-hat`} />
            </View>
          )}
        </Animated.View>
      </View>
    </View>
  );
});

// The hood ends where the torso starts in the source sprite.
const hoodHeight = 32;

const styles = StyleSheet.create({
  frame: { alignItems: "center", justifyContent: "flex-end" },
  pose: { flexShrink: 0 },
  whiteGlow: { filter: "drop-shadow(0 0 3px #fff3c8) drop-shadow(0 0 11px #ff9c28)" },
  goldGlow: { filter: "drop-shadow(0 0 5px #ffac38)" },
  customGlow: { filter: "drop-shadow(0 0 3px #f8c7ff) drop-shadow(0 0 9px #b857e9)" },
  crop: { position: "absolute", left: 0, overflow: "hidden" },
  slice: { position: "absolute", left: 0, top: 0 },
  hat: { top: wardrobeHatOffset },
  eye: {
    position: "absolute",
    top: 4,
    height: 6,
    borderBottomColor: "#0a0606",
    borderBottomWidth: 1,
  },
});
