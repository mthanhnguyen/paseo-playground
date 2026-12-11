import { useActionHandler, useActionScope, type PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { z } from "zod";
import { ImpactEffect, impactDurationMs } from "./impact-effect";
import { MascotArt } from "./mascot-art";
import { defaultPositions, listenForMascotDrags, mascotCenter, positionFromCenter, type MascotPosition, type MascotPositions } from "./mascot-position";
import { observeNativeChatSurface, type NativeChatSurface } from "./native-chat-surface";
import { createPlaygroundSound } from "./sound";
import { listenForStageClicks } from "./stage-click";
import { contactMs, nearestTarget, sampleStrike, strikeDurationMs, swingMs, type Bounds, type Point } from "./strike";
import { TurboEffect } from "./turbo-effect";
import { useWardrobe, type MascotLook } from "./wardrobe";
import { WardrobeControls } from "./wardrobe-controls";
import { createWhipCanvas } from "./web";

const mascots = [
  { kind: "claude", label: "CLAUDE", color: "#f99a77" },
  { kind: "codex", label: "CODEX", color: "#a3bdff" },
] as const;
type Mascot = (typeof mascots)[number];
type Kind = Mascot["kind"];
type MascotChoice = "both" | Kind;
const choices = [
  { id: "both", label: "Both" },
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
] as const;
const mascotsByChoice = { both: mascots, claude: [mascots[0]], codex: [mascots[1]] };
const fullHealth = { claude: 100, codex: 100 };
const spriteCenter = 24;
const badgeWidth = 68;
export const strikeScope = "playground-strike";
const comboWindowMs = 2600;
const turboDurationMs = 6000;
const positionSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).nullable();
const positionsSchema = z.object({ claude: positionSchema, codex: positionSchema });
const fixedPosition = "fixed" as ViewStyle["position"];
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };

interface Impact {
  time: number;
  damage: number;
  combo: number;
}

export function Playground(props: PluginChatFooterItemProps) {
  if (Platform.OS !== "web") return null;
  return <NativePlayground key={`${props.host.id}:${props.agentId}`} {...props} />;
}

function NativePlayground({ agentId, host, theme }: PluginChatFooterItemProps) {
  const anchor = useRef<View>(null);
  const [surface, setSurface] = useState<NativeChatSurface | null>(null);
  useEffect(() => observeNativeChatSurface(anchor.current, setSurface), []);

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
            positionKey={`paseo-playground:positions:${host.id}:${agentId}`}
          />
        </View>
      )}
    </View>
  );
}

function readPositions(key: string): MascotPositions {
  try {
    const parsed = positionsSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
    if (parsed.success) return parsed.data;
  } catch {}
  return defaultPositions;
}

function PlaygroundScene({ theme, clickSurface, positionKey }: {
  theme: PluginChatFooterItemProps["theme"];
  clickSurface: unknown;
  positionKey: string;
}) {
  const playStrike = useRef<(kind: Kind, origin?: Point) => void>(() => {});
  const sound = useRef<ReturnType<typeof createPlaygroundSound> | null>(null);
  const stageRef = useRef<View>(null);
  const whipMount = useRef<View>(null);
  const [choice, setChoice] = useState<MascotChoice>("both");
  const visibleMascots = mascotsByChoice[choice];
  const [bounds, setBounds] = useState<Bounds>({ width: 0, height: 0 });
  const [armed, setArmed] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const looks = useWardrobe();
  const [editing, setEditing] = useState(false);
  const [positions, setPositions] = useState(() => readPositions(positionKey));
  const [preview, setPreview] = useState<{ kind: Kind; position: MascotPosition }>();
  const [whipping, setWhipping] = useState(false);
  const [muted, setMuted] = useState(false);
  const [health, setHealth] = useState(fullHealth);
  const [hitCount, setHitCount] = useState(0);
  const [impacts, setImpacts] = useState<Partial<Record<Kind, Impact>>>({});
  const [turbo, setTurbo] = useState<Partial<Record<Kind, number>>>({});
  const healthRef = useRef(fullHealth);
  const combo = useRef({ count: 0, lastHit: -Infinity });
  const turboTimers = useRef<Partial<Record<Kind, ReturnType<typeof setTimeout>>>>({});

  const canStrike = armed && !editing && !wardrobeOpen;
  const actionScope = useActionScope(strikeScope, { active: !wardrobeOpen && (armed || editing || controlsOpen) });
  useActionHandler("strike-claude", () => playStrike.current("claude"), { scope: actionScope, enabled: canStrike });
  useActionHandler("strike-codex", () => playStrike.current("codex"), { scope: actionScope, enabled: canStrike });
  useActionHandler("disarm-whip", () => {
    if (editing) setEditing(false);
    else if (controlsOpen) setControlsOpen(false);
    else setArmed(false);
  }, { scope: actionScope });

  useEffect(() => {
    try {
      localStorage.setItem(positionKey, JSON.stringify(positions));
    } catch {}
  }, [positionKey, positions]);

  useEffect(() => {
    if (!editing || !bounds.width || !bounds.height) return;
    let drag: { start: Point; offset: Point } | undefined;

    function dragPosition(point: Point): MascotPosition {
      const offset = drag?.offset ?? { x: 0, y: 0 };
      return positionFromCenter({ x: point.x + offset.x, y: point.y + offset.y }, bounds);
    }

    const unlisten = listenForMascotDrags(stageRef.current, {
      start(kind, point) {
        const center = mascotCenter(kind, bounds, positions[kind]);
        drag = { start: point, offset: { x: center.x - point.x, y: center.y - point.y } };
        return true;
      },
      move(kind, point) {
        if (drag) setPreview({ kind, position: dragPosition(point) });
      },
      end(kind, point) {
        if (drag && Math.hypot(point.x - drag.start.x, point.y - drag.start.y) > 2) {
          setPositions({ ...positions, [kind]: dragPosition(point) });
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
  }, [editing, bounds, positions]);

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
    const typing = visibleMascots.filter(({ kind }) => turbo[kind] !== undefined);
    if (!typing.length) return;
    let index = 0;
    const timer = setInterval(() => {
      const kind = typing[index].kind;
      sound.current?.play("key", positionPan(mascotCenter(kind, bounds, positions[kind]), bounds));
      index = (index + 1) % typing.length;
    }, 112);
    return () => clearInterval(timer);
  }, [turbo, visibleMascots, bounds, positions]);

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
      const target = mascotCenter(kind, bounds, positions[kind]);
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

    const targets = visibleMascots.map(({ kind }) => ({ ...mascotCenter(kind, bounds, positions[kind]), kind }));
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
  }, [canStrike, bounds, clickSurface, positions, visibleMascots]);

  return (
    <View style={styles.root} pointerEvents="box-none" testID="playground">
      <View
        style={styles.controlDock}
        pointerEvents="box-none"
      >
        <View style={styles.launcherRow} pointerEvents="box-none">
          {editing && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPositions(defaultPositions)}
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
                onPress={() => setArmed((current) => !current)}
                style={[styles.controlButton, styles.whipButton, armed && styles.whipButtonArmed]}
                testID="playground-whip-toggle"
              >
                <Text style={styles.buttonText}>{armed ? "Whip on" : "Arm whip"}</Text>
              </Pressable>
              <View style={styles.mascotChoices} accessibilityLabel="Mascots" accessibilityRole="radiogroup">
                {choices.map(({ id, label }) => (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: choice === id }}
                    onPress={() => setChoice(id)}
                    style={[styles.mascotChoice, { backgroundColor: choice === id ? theme.colors.surface2 : theme.colors.surface0 }]}
                    testID={`playground-show-${id}`}
                  >
                    <Text style={{ color: choice === id ? theme.colors.foreground : theme.colors.foregroundMuted, fontSize: 12 }}>{label}</Text>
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
                <Text style={styles.buttonText}>Move mascots</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={muted ? "Unmute effects" : "Mute effects"}
                onPress={() => {
                  sound.current?.setMuted(!muted);
                  if (muted) sound.current?.unlock();
                  setMuted(!muted);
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
            {armed && <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>Click to whip · 1 Claude · 2 Codex · Esc</Text>}
          </View>
        )}
      </View>
      {wardrobeOpen && (
        <Modal title="Wardrobe" open={wardrobeOpen} onOpenChange={setWardrobeOpen}>
          <Modal.Content>
            <WardrobeControls theme={theme} looks={looks} onDone={() => setWardrobeOpen(false)} />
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
            const center = mascotCenter(kind, bounds, preview?.kind === kind ? preview.position : positions[kind]);
            return (
              <MascotBadge
                key={kind}
                mascot={mascot}
                look={looks[kind]}
                center={center}
                stageWidth={bounds.width}
                bottom={bounds.height - center.y - spriteCenter}
                leftSide={center.x < bounds.width / 2}
                health={health[kind]}
                armed={canStrike}
                editing={editing}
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

function MascotBadge({ mascot, look, center, stageWidth, bottom, leftSide, health, armed, editing, impact, turboUntil, onStrike }: {
  mascot: Mascot;
  look: MascotLook;
  center: Point;
  stageWidth: number;
  bottom: number;
  leftSide: boolean;
  health: number;
  armed: boolean;
  editing: boolean;
  impact?: Impact;
  turboUntil?: number;
  onStrike: () => void;
}) {
  const hit = impact !== undefined;
  const boosting = turboUntil !== undefined;
  const nickname = look.name.trim();
  const name = nickname || mascot.label;
  const nameplateWidth = boosting || !nickname
    ? badgeWidth
    : Math.max(badgeWidth, Math.min(stageWidth, 156, Array.from(name).length * 8 + 24));
  const nameplateLeft = Math.max(0, Math.min(center.x - nameplateWidth / 2, stageWidth - nameplateWidth));
  const [remainingMs, setRemainingMs] = useState(0);
  useEffect(() => {
    setRemainingMs(turboUntil === undefined ? 0 : Math.max(0, turboUntil - Date.now()));
  }, [turboUntil]);
  return (
    <View
      pointerEvents={editing ? "auto" : "box-none"}
      style={[styles.mascot, { left: center.x - badgeWidth / 2, bottom }, editing && styles.mascotEditing]}
      testID={editing ? `playground-drag-${mascot.kind}` : `playground-${mascot.kind}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Whip ${name}`}
        disabled={!armed}
        pointerEvents={armed ? "auto" : "none"}
        onPress={onStrike}
        style={styles.target}
        testID={`playground-strike-${mascot.kind}`}
      >
        <View style={[styles.nameplate, {
          width: nameplateWidth,
          transform: [
            { translateX: nameplateLeft - center.x + nameplateWidth / 2 },
            { translateY: look.hat === "none" ? 0 : -8 },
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
        <MascotArt kind={mascot.kind} look={look} hit={hit} armed={armed} hitId={impact?.time} turbo={boosting} />
      </Pressable>
      {impact && <ImpactEffect key={impact.time} leftSide={leftSide} damage={impact.damage} combo={impact.combo} />}
      {boosting && remainingMs > 0 && <TurboEffect key={turboUntil} kind={mascot.kind} leftSide={leftSide} durationMs={remainingMs} />}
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
  launcherRow: { flexDirection: "row", gap: 4 },
  controls: { width: "100%", maxWidth: 248, gap: 6, padding: 7, borderWidth: 1, borderRadius: 6 },
  controlRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 },
  controlButton: { borderRadius: 4, paddingVertical: 3, paddingHorizontal: 8, borderWidth: 1 },
  whipButton: { borderColor: "#535b68", backgroundColor: "#262c38" },
  whipButtonArmed: { borderColor: "#e1bd74", backgroundColor: "#473522" },
  buttonText: { color: "#fff2d8", fontSize: 12, fontWeight: "700" },
  mascotChoices: { flexDirection: "row", alignItems: "center", gap: 1 },
  mascotChoice: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  soundToggle: { paddingHorizontal: 7, paddingVertical: 3 },
  score: { flexDirection: "row", alignItems: "center", marginLeft: "auto", gap: 4 },
  scoreLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 1.5 },
  scoreNumber: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stage: { position: "relative", flex: 1, minHeight: 0, overflow: "hidden" },
  gameLayer: { ...StyleSheet.absoluteFillObject, overflow: "hidden", zIndex: 1 },
  whipLayer: { ...StyleSheet.absoluteFillObject, zIndex: 2 },
  mascot: { position: "absolute", width: badgeWidth, alignItems: "center" },
  mascotEditing: { cursor: "pointer", borderRadius: 4, boxShadow: "0 0 0 1px #e1bd74" },
  nameplate: { width: badgeWidth, paddingHorizontal: 4, paddingVertical: 2, borderWidth: 1, borderRadius: 2, borderColor: "#39424d", backgroundColor: "#161d29" },
  nameplateHit: { borderColor: "#ffd286" },
  nameplateBoosted: { borderColor: "#6bc9a3", backgroundColor: "#17362c" },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, marginBottom: 2 },
  name: { flexShrink: 1, color: "#fbfcff", fontFamily: "monospace", fontSize: 9, fontWeight: "800", letterSpacing: 0.4 },
  boostedLabel: { color: "#a2ffd2" },
  boostFill: { height: 2, backgroundColor: "#71eeb2" },
  hp: { color: "#e6eaf2", fontSize: 8, fontVariant: ["tabular-nums"] },
  healthTrack: { height: 2, backgroundColor: "#334155" },
  target: { width: badgeWidth, alignItems: "center" },
});
