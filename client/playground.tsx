import { useActionHandler, useActionScope, type PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { ImpactEffect, impactDurationMs } from "./impact-effect";
import { MascotArt, presetMascotFrameSize } from "./mascot-art";
import { drawingSpriteSize } from "./mascot-drawing";
import {
  constrainMascotScale, defaultPositions, fitMascotScale, listenForMascotDrags, mascotCenter,
  maxMascotScale, minMascotScale, positionFromCenter, resizeCorners, scaleFromCorner,
  type ResizeCorner, type MascotPosition,
} from "./mascot-position";
import { observeNativeChatSurface, raisePlaygroundForEditing, type NativeChatSurface } from "./native-chat-surface";
import { setPlaygroundPreferences, setSharedMascotPosition, usePlaygroundPreferences } from "./preferences";
import { createPlaygroundSound } from "./sound";
import { listenForStageClicks } from "./stage-click";
import { contactMs, nearestTarget, sampleStrike, strikeDurationMs, swingMs, type Bounds, type Point } from "./strike";
import { TurboEffect } from "./turbo-effect";
import { setMascotLook, useWardrobe, type MascotKind, type MascotLook } from "./wardrobe";
import { WardrobeControls } from "./wardrobe-controls";
import { createWhipCanvas } from "./web";

const mascots = [
  { kind: "claude", label: "CLAUDE", color: "#f99a77" },
  { kind: "codex", label: "CODEX", color: "#a3bdff" },
  { kind: "custom", label: "CUSTOM", color: "#99e0bf" },
] as const;
type Mascot = (typeof mascots)[number];
type Kind = Mascot["kind"];
const choices = [
  { id: "all", label: "All" },
  { id: "both", label: "Both" },
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
  { id: "custom", label: "Custom" },
] as const;
const fullHealth = { claude: 100, codex: 100, custom: 100 };
const sizeStep = 0.25;
const spriteCenter = 24;
const badgeWidth = 68;
export const strikeScope = "playground-strike";
const comboWindowMs = 2600;
const turboDurationMs = 6000;
const fixedPosition = "fixed" as ViewStyle["position"];
const dragSurfaceStyle = { touchAction: "none", userSelect: "none" } as ViewStyle;

interface Impact {
  time: number;
  damage: number;
  combo: number;
}

interface LayoutPreview {
  kind: Kind;
  position: MascotPosition;
  scale?: number;
}

export function Playground(props: PluginChatFooterItemProps) {
  if (Platform.OS !== "web") return null;
  return <NativePlayground key={`${props.host.id}:${props.agentId}`} {...props} />;
}

function NativePlayground({ agentId, host, theme }: PluginChatFooterItemProps) {
  const anchor = useRef<View>(null);
  const [surface, setSurface] = useState<NativeChatSurface | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => observeNativeChatSurface(anchor.current, setSurface), []);
  const viewport = surface?.viewport;
  useEffect(() => {
    if (editing && viewport) return raisePlaygroundForEditing(anchor.current);
  }, [editing, viewport]);

  return (
    <View ref={anchor} style={styles.anchor} pointerEvents="box-none" testID="playground-chat-anchor">
      {surface && (
        <View
          pointerEvents="box-none"
          style={{
            position: fixedPosition,
            left: surface.left,
            top: surface.top,
            width: surface.width,
            height: surface.height,
            zIndex: 3,
          }}
          testID="playground-native-overlay"
        >
          <PlaygroundScene
            theme={theme}
            clickSurface={surface.viewport}
            hostId={host.id}
            agentId={agentId}
            editing={editing}
            setEditing={setEditing}
          />
        </View>
      )}
    </View>
  );
}

function PlaygroundScene({ theme, clickSurface, hostId, agentId, editing, setEditing }: {
  theme: PluginChatFooterItemProps["theme"];
  clickSurface: unknown;
  hostId: string;
  agentId: string;
  editing: boolean;
  setEditing(value: boolean): void;
}) {
  const playStrike = useRef<(kind: Kind, origin?: Point) => void>(() => {});
  const sound = useRef<ReturnType<typeof createPlaygroundSound> | null>(null);
  const stageRef = useRef<View>(null);
  const whipMount = useRef<View>(null);
  const { choice, armed, muted, positions } = usePlaygroundPreferences(hostId, agentId);
  const [bounds, setBounds] = useState<Bounds>({ width: 0, height: 0 });
  const [controlsOpen, setControlsOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const looks = useWardrobe();
  const hasCustom = looks.custom.drawing !== null;
  const selectedChoice = !hasCustom && (choice === "all" || choice === "custom") ? "both" : choice;
  const visibleMascots = useMemo(() => mascots.filter(({ kind }) =>
    (kind !== "custom" || hasCustom) &&
    (selectedChoice === "all" || selectedChoice === kind || (selectedChoice === "both" && kind !== "custom")),
  ), [selectedChoice, hasCustom]);
  const customVisible = visibleMascots.some(({ kind }) => kind === "custom");
  const claudeScale = looks.claude.scale;
  const codexScale = looks.codex.scale;
  const customScale = looks.custom.scale;
  const geometry = useMemo(() => {
    function measure(baseSize: number, savedScale: number) {
      const scale = fitMascotScale(savedScale, bounds, baseSize);
      return { baseSize, scale, size: baseSize * scale, limit: fitMascotScale(maxMascotScale, bounds, baseSize) };
    }
    return {
      claude: measure(presetMascotFrameSize, claudeScale),
      codex: measure(presetMascotFrameSize, codexScale),
      custom: measure(drawingSpriteSize, customScale),
    };
  }, [bounds, claudeScale, codexScale, customScale]);
  const [sizeTarget, setSizeTarget] = useState<Kind>("custom");
  const sizingMascot = visibleMascots.find(({ kind }) => kind === sizeTarget) ?? visibleMascots[0];
  const [preview, setPreview] = useState<LayoutPreview>();
  const [whipping, setWhipping] = useState(false);
  const [health, setHealth] = useState(fullHealth);
  const [hitCount, setHitCount] = useState(0);
  const [impacts, setImpacts] = useState<Partial<Record<Kind, Impact>>>({});
  const [turbo, setTurbo] = useState<Partial<Record<Kind, number>>>({});
  const healthRef = useRef(fullHealth);
  const combo = useRef({ count: 0, lastHit: -Infinity });
  const turboTimers = useRef<Partial<Record<Kind, ReturnType<typeof setTimeout>>>>({});
  const centerFor = useCallback((kind: MascotKind) =>
    mascotCenter(kind, bounds, positions[kind], geometry[kind].size),
  [bounds, positions, geometry]);

  const canStrike = armed && !editing && !wardrobeOpen;
  const actionScope = useActionScope(strikeScope, { active: !wardrobeOpen && (armed || editing || controlsOpen) });
  useActionHandler("strike-claude", () => playStrike.current("claude"), { scope: actionScope, enabled: canStrike });
  useActionHandler("strike-codex", () => playStrike.current("codex"), { scope: actionScope, enabled: canStrike });
  useActionHandler("strike-custom", () => playStrike.current("custom"), { scope: actionScope, enabled: canStrike && customVisible });
  useActionHandler("disarm-whip", () => {
    if (editing) setEditing(false);
    else if (controlsOpen) setControlsOpen(false);
    else setPlaygroundPreferences({ armed: false });
  }, { scope: actionScope });

  useEffect(() => {
    if (!editing || !bounds.width || !bounds.height) return;
    let drag: { start: Point; center: Point; corner?: ResizeCorner } | undefined;

    function draftLayout(kind: Kind, point: Point): LayoutPreview | undefined {
      if (!drag) return;
      const { start, center, corner } = drag;
      const delta = { x: point.x - start.x, y: point.y - start.y };
      const { baseSize, limit, scale: originalScale, size } = geometry[kind];
      if (corner) {
        const scale = Math.min(limit, scaleFromCorner(originalScale, delta, corner, baseSize));
        if (scale === originalScale) return;
        return { kind, position: positionFromCenter(center, bounds, baseSize * scale, kind), scale };
      }
      const destination = { x: center.x + delta.x, y: center.y + delta.y };
      return { kind, position: positionFromCenter(destination, bounds, size, kind) };
    }

    const unlisten = listenForMascotDrags(stageRef.current, {
      start(kind, point, corner) {
        setSizeTarget(kind);
        drag = { start: point, center: centerFor(kind), corner };
        return true;
      },
      move(kind, point) {
        setPreview(draftLayout(kind, point));
      },
      end(kind, point) {
        if (drag && Math.hypot(point.x - drag.start.x, point.y - drag.start.y) > 2) {
          const next = draftLayout(kind, point);
          if (next) {
            setSharedMascotPosition(kind, next.position);
            if (next.scale !== undefined) setMascotLook(kind, { scale: next.scale });
          }
        }
        drag = undefined;
        setPreview(undefined);
      },
      cancel() {
        drag = undefined;
        setPreview(undefined);
      },
    });
    return () => {
      unlisten();
      setPreview(undefined);
    };
  }, [editing, bounds, centerFor, geometry]);

  useEffect(() => {
    const player = createPlaygroundSound();
    sound.current = player;
    const timers = turboTimers.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
      player.dispose();
      sound.current = null;
    };
  }, []);

  useEffect(() => {
    sound.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const typing = visibleMascots.filter(({ kind }) => turbo[kind] !== undefined);
    if (!typing.length) return;
    let index = 0;
    const timer = setInterval(() => {
      const kind = typing[index].kind;
      sound.current?.play("key", positionPan(centerFor(kind), bounds));
      index = (index + 1) % typing.length;
    }, 112);
    return () => clearInterval(timer);
  }, [turbo, visibleMascots, bounds, centerFor]);

  useEffect(() => {
    if (!canStrike || !bounds.width || !bounds.height) return;
    const canvas = createWhipCanvas(whipMount.current, bounds);
    if (!canvas) return;
    const renderer = canvas;
    let frame: number | null = null;
    const impactTimers: Partial<Record<Kind, ReturnType<typeof setTimeout>>> = {};

    function finishStrike() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      renderer.clear();
      setWhipping(false);
    }

    function showImpact(kind: Kind, target: Point, time: number) {
      renderer.flash(target, { x: target.x < bounds.width / 2 ? -1 : 1, y: 1 }, time);
      const pan = positionPan(target, bounds);
      sound.current?.play("hit", pan);
      const damage = Math.min(15, healthRef.current[kind]);
      healthRef.current = { ...healthRef.current, [kind]: healthRef.current[kind] - damage };
      setHealth(healthRef.current);
      combo.current.count = time - combo.current.lastHit <= comboWindowMs ? combo.current.count + 1 : 1;
      combo.current.lastHit = time;
      setHitCount((count) => count + 1);
      const impact = { time, damage, combo: combo.current.count };
      setImpacts((current) => ({ ...current, [kind]: impact }));
      const timer = impactTimers[kind];
      if (timer !== undefined) clearTimeout(timer);
      impactTimers[kind] = setTimeout(() => {
        setImpacts((current) => ({ ...current, [kind]: undefined }));
      }, impactDurationMs);

      if (healthRef.current[kind] === 0) {
        sound.current?.play("depleted", pan);
        turboTimers.current[kind] = setTimeout(() => {
          setTurbo((current) => ({ ...current, [kind]: Date.now() + turboDurationMs }));
          sound.current?.play("turbo-start", pan);
          turboTimers.current[kind] = setTimeout(() => {
            delete turboTimers.current[kind];
            healthRef.current = { ...healthRef.current, [kind]: 100 };
            setHealth(healthRef.current);
            setTurbo((current) => ({ ...current, [kind]: undefined }));
            sound.current?.play("turbo-end", pan);
          }, turboDurationMs);
        }, impactDurationMs);
      }
    }

    playStrike.current = (kind, origin) => {
      const mascot = visibleMascots.find((entry) => entry.kind === kind);
      if (!mascot || frame !== null) return;
      const target = centerFor(kind);
      const pan = positionPan(target, bounds);
      sound.current?.unlock();
      sound.current?.play("windup", pan);
      let start: number | undefined;
      let swung = false;
      let landed = false;
      setWhipping(true);

      function draw(time: number) {
        start ??= time;
        const elapsed = time - start;
        if (!swung && elapsed >= swingMs) {
          swung = true;
          sound.current?.play("swing", pan);
        }
        if (!landed && elapsed >= contactMs) {
          landed = true;
          sound.current?.play("crack", pan);
          if (healthRef.current[kind] > 0) showImpact(kind, target, time);
        }
        if (elapsed >= strikeDurationMs) {
          finishStrike();
          return;
        }
        const { curve, arm, opacity } = sampleStrike(bounds, target, elapsed, origin);
        renderer.draw(curve, time, opacity, arm);
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    };

    const targets = visibleMascots.map(({ kind }) => ({ ...centerFor(kind), kind }));
    const unlisten = listenForStageClicks(clickSurface, (origin) => {
      if (origin.y < 0 || origin.y > bounds.height || origin.x < 0 || origin.x > bounds.width) return;
      const target = nearestTarget(origin, targets);
      if (target) playStrike.current(target.kind, origin);
    }, stageRef.current);

    return () => {
      unlisten();
      playStrike.current = () => {};
      finishStrike();
      renderer.dispose();
      Object.values(impactTimers).forEach(clearTimeout);
      setImpacts({});
    };
  }, [canStrike, bounds, clickSurface, centerFor, visibleMascots]);

  function stepMascotSize(kind: Kind, delta: number) {
    const { baseSize, limit, scale: originalScale } = geometry[kind];
    const scale = Math.min(limit, constrainMascotScale(Math.round((originalScale + delta) * 100) / 100));
    if (scale === originalScale) return;
    const position = positionFromCenter(centerFor(kind), bounds, baseSize * scale, kind);
    setSharedMascotPosition(kind, position);
    setMascotLook(kind, { scale });
  }

  return (
    <View style={styles.root} pointerEvents="box-none" testID="playground">
      <View
        style={styles.controlDock}
        pointerEvents="box-none"
      >
        <View style={styles.launcherRow} pointerEvents="box-none">
          {editing && sizingMascot && (
            <View style={[styles.sizeControls, { backgroundColor: theme.colors.surface0, borderColor: theme.colors.border }]}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Mascot to resize" style={styles.mascotChoices}>
                {visibleMascots.map(({ kind, label }) => (
                  <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: sizingMascot.kind === kind }}
                    onPress={() => setSizeTarget(kind)} style={[styles.sizeStep, sizingMascot.kind === kind && { backgroundColor: theme.colors.surface2 }]}
                    testID={`playground-size-select-${kind}`}>
                    <Text style={{ color: theme.colors.foreground, fontSize: 10 }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Smaller ${sizingMascot.label} mascot`}
                disabled={geometry[sizingMascot.kind].scale <= minMascotScale}
                onPress={() => stepMascotSize(sizingMascot.kind, -sizeStep)} style={styles.sizeStep}>
                <Text style={{ color: theme.colors.foreground }}>−</Text>
              </Pressable>
              <Text style={{ color: theme.colors.foreground, fontSize: 11 }} testID={`playground-${sizingMascot.kind}-scale`}>
                {Math.round(((preview?.kind === sizingMascot.kind ? preview.scale : undefined) ?? geometry[sizingMascot.kind].scale) * 100)}%
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Larger ${sizingMascot.label} mascot`}
                disabled={geometry[sizingMascot.kind].scale >= geometry[sizingMascot.kind].limit}
                onPress={() => stepMascotSize(sizingMascot.kind, sizeStep)} style={styles.sizeStep}>
                <Text style={{ color: theme.colors.foreground }}>+</Text>
              </Pressable>
            </View>
          )}
          {editing && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPlaygroundPreferences({ positions: defaultPositions })}
              style={[styles.controlButton, { backgroundColor: theme.colors.surface0, borderColor: theme.colors.border }]}
              testID="playground-position-reset"
            >
              <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>Reset positions</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? "Done" : "Playground"}
            accessibilityState={editing ? undefined : { expanded: controlsOpen }}
            onPress={() => {
              if (editing) setEditing(false);
              else setControlsOpen((current) => !current);
            }}
            style={[styles.controlButton, { backgroundColor: theme.colors.surface0, borderColor: theme.colors.border }, editing && styles.whipButtonArmed]}
            testID="playground-controls-toggle"
          >
            <Text style={{ color: editing ? "#fff2d8" : theme.colors.foreground, fontSize: 11, fontWeight: "600" }}>
              {editing ? "Done" : controlsOpen ? "Playground ▴" : "Playground ▾"}
            </Text>
          </Pressable>
        </View>
        {controlsOpen && (
          <View
            style={[styles.controls, { backgroundColor: theme.colors.surface0, borderColor: theme.colors.border }]}
            testID="playground-controls"
          >
            <View style={styles.controlRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: armed }}
                onPress={() => setPlaygroundPreferences({ armed: !armed })}
                style={[styles.controlButton, styles.whipButton, armed && styles.whipButtonArmed]}
                testID="playground-whip-toggle"
              >
                <Text style={styles.buttonText}>{armed ? "Whip on" : "Arm whip"}</Text>
              </Pressable>
              <View style={styles.mascotChoices} accessibilityLabel="Mascots" accessibilityRole="radiogroup">
                {choices.filter(({ id }) => (id !== "all" && id !== "custom") || hasCustom).map(({ id, label }) => (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selectedChoice === id }}
                    onPress={() => setPlaygroundPreferences({ choice: id })}
                    style={[styles.mascotChoice, { backgroundColor: selectedChoice === id ? theme.colors.surface2 : theme.colors.surface0 }]}
                    testID={`playground-show-${id}`}
                  >
                    <Text style={{ color: selectedChoice === id ? theme.colors.foreground : theme.colors.foregroundMuted, fontSize: 12 }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.controlRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setControlsOpen(false);
                  setEditing(true);
                }}
                style={[styles.controlButton, styles.whipButton]}
                testID="playground-position-toggle"
              >
                <Text style={styles.buttonText}>Move / resize mascots</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={muted ? "Unmute effects" : "Mute effects"}
                onPress={() => {
                  sound.current?.setMuted(!muted);
                  if (muted) sound.current?.unlock();
                  setPlaygroundPreferences({ muted: !muted });
                }}
                style={styles.soundToggle}
                testID="playground-sound-toggle"
              >
                <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>{muted ? "Sound off" : "Sound on"}</Text>
              </Pressable>
              <View style={styles.score}>
                <Text style={[styles.scoreLabel, { color: theme.colors.foregroundMuted }]}>HITS</Text>
                <Text style={[styles.scoreNumber, { color: theme.colors.foreground }]} testID="playground-hit-count">
                  {hitCount}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Wardrobe"
              style={[styles.controlButton, { borderColor: theme.colors.border }]}
              onPress={() => {
                setControlsOpen(false);
                setWardrobeOpen(true);
              }}
              testID="playground-wardrobe-toggle"
            >
              <Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "600" }}>Wardrobe ›</Text>
            </Pressable>
            {armed && <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              Click to whip · 1 Claude · 2 Codex{hasCustom ? " · 3 Custom" : ""} · Esc
            </Text>}
          </View>
        )}
      </View>
      {wardrobeOpen && (
        <Modal title="Wardrobe" open={wardrobeOpen} onOpenChange={setWardrobeOpen}>
          <Modal.Content>
            <WardrobeControls
              theme={theme}
              looks={looks}
              onDone={() => setWardrobeOpen(false)}
              onUseDrawing={() => { setPlaygroundPreferences({ choice: "all" }); setWardrobeOpen(false); }}
            />
          </Modal.Content>
        </Modal>
      )}
      <View
        ref={stageRef}
        style={styles.stage}
        pointerEvents="box-none"
        testID="playground-stage"
        onLayout={({ nativeEvent: { layout: { width, height } } }) => {
          setBounds((current) => current.width === width && current.height === height ? current : { width, height });
        }}
      >
        <View
          style={styles.gameLayer}
          pointerEvents="box-none"
          testID="playground-game-layer"
        >
          {bounds.width > 0 && bounds.height > 0 && visibleMascots.map((mascot) => {
            const { kind } = mascot;
            const draft = preview?.kind === kind ? preview : undefined;
            const scale = draft?.scale ?? geometry[kind].scale;
            const size = geometry[kind].baseSize * scale;
            const center = draft ? mascotCenter(kind, bounds, draft.position, size) : centerFor(kind);
            return (
              <MascotBadge
                key={kind}
                mascot={mascot}
                look={looks[kind]}
                center={center}
                stageWidth={bounds.width}
                bottom={bounds.height - center.y - size / 2}
                scale={scale}
                artSize={size}
                leftSide={center.x < bounds.width / 2}
                health={health[kind]}
                armed={canStrike}
                editing={editing}
                selected={editing && sizingMascot?.kind === kind}
                impact={impacts[kind]}
                turboUntil={turbo[kind]}
                onStrike={() => playStrike.current(kind)}
              />
            );
          })}
        </View>
        <View
          ref={whipMount}
          style={styles.whipLayer}
          pointerEvents="none"
          testID={whipping ? "playground-whip" : undefined}
        />
      </View>
    </View>
  );
}

function positionPan(center: Point, bounds: Bounds): number {
  return bounds.width ? (center.x / bounds.width - 0.5) * 1.05 : 0;
}

function MascotBadge({ mascot, look, center, stageWidth, bottom, scale, artSize, leftSide, health, armed, editing, selected, impact, turboUntil, onStrike }: {
  mascot: Mascot;
  look: MascotLook;
  center: Point;
  stageWidth: number;
  bottom: number;
  scale: number;
  artSize: number;
  leftSide: boolean;
  health: number;
  armed: boolean;
  editing: boolean;
  selected: boolean;
  impact?: Impact;
  turboUntil?: number;
  onStrike: () => void;
}) {
  const hit = impact !== undefined;
  const boosting = turboUntil !== undefined;
  const nickname = look.name.trim();
  const name = nickname || mascot.label;
  const width = Math.max(badgeWidth, artSize);
  const effectLeft = (width - badgeWidth) / 2;
  const impactBottom = artSize / 2 - spriteCenter;
  const baseNameplateWidth = mascot.kind === "custom" ? Math.min(stageWidth, 80) : badgeWidth;
  const nameplateWidth = boosting || !nickname
    ? baseNameplateWidth
    : Math.max(baseNameplateWidth, Math.min(stageWidth, 156, Array.from(name).length * 8 + 24));
  const nameplateLeft = Math.max(0, Math.min(center.x - nameplateWidth / 2, stageWidth - nameplateWidth));
  const [remainingMs, setRemainingMs] = useState(0);
  useEffect(() => {
    setRemainingMs(turboUntil === undefined ? 0 : Math.max(0, turboUntil - Date.now()));
  }, [turboUntil]);
  return (
    <View
      pointerEvents={editing ? "auto" : "box-none"}
      style={[
        styles.mascot, { width, left: center.x - width / 2, bottom },
        editing && dragSurfaceStyle, editing && styles.mascotEditing, selected && styles.selectedMascot,
      ]}
      testID={editing ? `playground-drag-${mascot.kind}` : `playground-${mascot.kind}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Whip ${name}`}
        disabled={!armed}
        pointerEvents={armed ? "auto" : "none"}
        onPress={onStrike}
        style={{ width, alignItems: "center" }}
        testID={`playground-strike-${mascot.kind}`}
      >
        <View style={[styles.nameplate, {
          width: nameplateWidth,
          transform: [
            { translateX: nameplateLeft - center.x + nameplateWidth / 2 },
            { translateY: look.hat === "none" || (look.art === "drawing" && look.drawing) ? 0 : -8 },
          ],
        }, hit && styles.nameplateHit, boosting && styles.nameplateBoosted]}>
          <View style={styles.nameRow}>
            {boosting ? (
              <Text style={[styles.name, styles.boostedLabel]} testID={`playground-${mascot.kind}-boosted`}>BOOSTED</Text>
            ) : (
              <>
                <Text
                  style={styles.name}
                  numberOfLines={nickname ? 2 : 1}
                  accessibilityLabel={name}
                  testID={`playground-${mascot.kind}-name`}
                >{name}</Text>
                <Text style={styles.hp} testID={`playground-${mascot.kind}-hp`}>{health}</Text>
              </>
            )}
          </View>
          <View style={styles.healthTrack}>
            {boosting ? (
              <BoostFill remainingMs={remainingMs} />
            ) : (
              <View style={{ width: `${health}%`, height: 2, backgroundColor: mascot.color }} />
            )}
          </View>
        </View>
        <MascotArt kind={mascot.kind} look={look} hit={hit} armed={armed} hitId={impact?.time} turbo={boosting}
          scale={scale} staticPose={editing} />
      </Pressable>
      {editing && (
        <View pointerEvents="box-none" style={[
          styles.resizeBox, { width: artSize, height: artSize, left: (width - artSize) / 2 },
        ]}>
          {resizeCorners.map((corner) => (
            <View
              key={corner}
              style={[styles.resizeHandle, {
                cursor: (corner === "nw" || corner === "se" ? "nwse-resize" : "nesw-resize") as ViewStyle["cursor"],
                [corner.startsWith("n") ? "top" : "bottom"]: -6,
                [corner.endsWith("w") ? "left" : "right"]: -6,
              }]}
              testID={`playground-resize-${mascot.kind}-${corner}`}
            />
          ))}
        </View>
      )}
      {impact && (
        <View pointerEvents="none" style={[styles.effectAnchor, { left: effectLeft, bottom: impactBottom }]}>
          <ImpactEffect key={impact.time} leftSide={leftSide} damage={impact.damage} combo={impact.combo} />
        </View>
      )}
      {boosting && remainingMs > 0 && (
        <View pointerEvents="none" style={[styles.effectAnchor, { left: effectLeft, bottom: 0 }]}>
          <TurboEffect key={turboUntil} kind={mascot.kind} leftSide={leftSide} durationMs={remainingMs} scale={scale} />
        </View>
      )}
    </View>
  );
}

function BoostFill({ remainingMs }: { remainingMs: number }) {
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fill.setValue(remainingMs / turboDurationMs);
    if (remainingMs <= 0) return;
    const timer = Animated.timing(fill, {
      toValue: 0,
      duration: remainingMs,
      easing: Easing.linear,
      useNativeDriver: false,
      isInteraction: false,
    });
    timer.start();
    return () => timer.stop();
  }, [fill, remainingMs]);
  return (
    <Animated.View
      testID="playground-boost-time"
      style={[styles.boostFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
    />
  );
}

const styles = StyleSheet.create({
  anchor: { height: 0, width: 0 },
  root: { flex: 1, minHeight: 0 },
  controlDock: { position: "absolute", top: 6, right: 14, left: 8, alignItems: "flex-end", gap: 4, zIndex: 3 },
  launcherRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 4 },
  sizeControls: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 4, borderWidth: 1 },
  sizeStep: { paddingHorizontal: 6 },
  controls: { width: "100%", maxWidth: 248, gap: 6, padding: 7, borderWidth: 1, borderRadius: 6 },
  controlRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 },
  controlButton: { borderRadius: 4, paddingVertical: 3, paddingHorizontal: 8, borderWidth: 1 },
  whipButton: { borderColor: "#535b68", backgroundColor: "#262c38" },
  whipButtonArmed: { borderColor: "#e1bd74", backgroundColor: "#473522" },
  buttonText: { color: "#fff2d8", fontSize: 12, fontWeight: "700" },
  mascotChoices: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 1 },
  mascotChoice: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  soundToggle: { paddingHorizontal: 7, paddingVertical: 3 },
  score: { flexDirection: "row", alignItems: "center", marginLeft: "auto", gap: 4 },
  scoreLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 1.5 },
  scoreNumber: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stage: { position: "relative", flex: 1, minHeight: 0, overflow: "hidden" },
  gameLayer: { ...StyleSheet.absoluteFillObject, overflow: "hidden", zIndex: 1 },
  whipLayer: { ...StyleSheet.absoluteFillObject, zIndex: 2 },
  mascot: { position: "absolute", alignItems: "center" },
  mascotEditing: { cursor: "move" as ViewStyle["cursor"] },
  selectedMascot: { zIndex: 1 },
  effectAnchor: { position: "absolute", width: badgeWidth, height: spriteCenter * 2 },
  resizeBox: { position: "absolute", bottom: 0, borderWidth: 1, borderColor: "#e1bd74" },
  resizeHandle: { position: "absolute", width: 10, height: 10, borderWidth: 1, borderColor: "#181a20", backgroundColor: "#ffe1a6" },
  nameplate: { width: badgeWidth, paddingHorizontal: 4, paddingVertical: 2, borderWidth: 1, borderRadius: 2, borderColor: "#39424d", backgroundColor: "#161d29" },
  nameplateHit: { borderColor: "#ffd286" },
  nameplateBoosted: { borderColor: "#6bc9a3", backgroundColor: "#17362c" },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, marginBottom: 2 },
  name: { flexShrink: 1, color: "#fbfcff", fontFamily: "monospace", fontSize: 9, fontWeight: "800", letterSpacing: 0.4 },
  boostedLabel: { color: "#a2ffd2" },
  boostFill: { height: 2, backgroundColor: "#71eeb2" },
  hp: { color: "#e6eaf2", fontSize: 8, fontVariant: ["tabular-nums"] },
  healthTrack: { height: 2, backgroundColor: "#334155" },
});
