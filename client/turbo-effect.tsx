import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import type { MascotKind } from "./wardrobe";

const snippets = ["git diff", "let n = 0", "run()", "=> ok", "await task", "n++", "parse(x)", "return true"];
const effectHeight = 48;
const codeIntervalMs = 400;
const codeLifetimeMs = 1050;
const tapFrames = [0, 0.16, 0.34, 0.5, 0.66, 0.84, 1];
const keyOffsets = [5, 10, 15, 20, 25, 30, 35];
const colors = {
  claude: { sleeve: "#9e4a39", hand: "#ffc19a", accent: "#86f7b8" },
  codex: { sleeve: "#414b79", hand: "#d1e0fb", accent: "#92d9ff" },
  custom: { sleeve: "#744597", hand: "#f6c1ed", accent: "#dca1ff" },
};

export function TurboEffect({ kind, durationMs, leftSide: isLeft, scale = 1 }: {
  kind: MascotKind;
  durationMs: number;
  leftSide: boolean;
  scale?: number;
}) {
  const elapsed = useRef(new Animated.Value(0)).current;
  const tap = useRef(new Animated.Value(0)).current;
  const inward = isLeft ? 1 : -1;
  const palette = colors[kind];

  useEffect(() => {
    if (durationMs <= 0) return;
    elapsed.setValue(0);
    tap.setValue(0);
    const typing = Animated.loop(Animated.timing(tap, {
      toValue: 1,
      duration: 222,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: false,
    }));
    const clock = Animated.timing(elapsed, {
      toValue: durationMs,
      duration: durationMs,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: false,
    });

    typing.start();
    clock.start(({ finished }) => {
      if (finished) typing.stop();
    });
    return () => {
      clock.stop();
      typing.stop();
    };
  }, [durationMs, elapsed, tap]);

  if (durationMs <= 0) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.effect, { transform: [{ translateY: effectHeight * (1 - scale) / 2 }, { scale }] }]}
      testID={`playground-turbo-${kind}`}
    >
      <View
        style={styles.codeLayer}
        aria-hidden={true}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`playground-turbo-code-${kind}`}
      >
        {Array.from({ length: Math.ceil(durationMs / codeIntervalMs) }, (_, index) => {
          const start = index * codeIntervalMs;
          const end = start + codeLifetimeMs;
          const accent = kind === "custom"
            ? (index % 2 === 0 ? palette.accent : palette.hand)
            : (index % 2 === 0 ? "#86f7b8" : "#92d9ff");
          return (
            <Animated.View key={start} style={[styles.code, isLeft ? styles.codeLeft : styles.codeRight, {
              bottom: 15 + (index % 3) * 4,
              opacity: elapsed.interpolate({
                inputRange: [start, start + 95, start + 700, end],
                outputRange: [index === 0 ? 0.75 : 0, 1, 0.93, 0],
                extrapolate: "clamp",
              }),
              transform: [
                { translateX: elapsed.interpolate({ inputRange: [start, end], outputRange: [0, 32 * inward], extrapolate: "clamp" }) },
                { translateY: elapsed.interpolate({ inputRange: [start, end], outputRange: [0, -54], extrapolate: "clamp" }) },
              ],
            }]}>
              <Text style={[styles.snippet, { color: accent }]}>{snippets[index % snippets.length]}</Text>
            </Animated.View>
          );
        })}
      </View>
      <View style={styles.desk}>
        <View style={[styles.leg, { left: 3 }]} />
        <View style={[styles.leg, { right: 3 }]} />
        <View style={styles.deskTop} />
        <View style={styles.keyboard} testID={`playground-turbo-keyboard-${kind}`}>
          {keyOffsets.map((left) => <View key={left} style={[styles.key, { left }]} />)}
          <View style={styles.spacebar} />
          {[false, true].map((right) => {
            const press = tap.interpolate({
              inputRange: tapFrames,
              outputRange: right ? [0, 0, 0, 0, 1, 1, 0] : [0, 1, 1, 0, 0, 0, 0],
            });
            return (
              <View key={String(right)} style={[styles.keyGroup, { left: right ? 25 : 8 }]}>
                <Animated.View style={[styles.liveKey, { opacity: press, backgroundColor: palette.accent }]} />
                <Animated.View style={[styles.sleeve, {
                  backgroundColor: palette.sleeve,
                  transform: [{ translateY: Animated.multiply(press, 3) }],
                }]}>
                  <View style={[styles.hand, { backgroundColor: palette.hand }]} />
                </Animated.View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  effect: { position: "absolute", left: 0, right: 0, bottom: 0, height: effectHeight },
  codeLayer: { ...StyleSheet.absoluteFillObject },
  code: { position: "absolute", width: 102 },
  codeLeft: { left: 50, alignItems: "flex-start" },
  codeRight: { right: 50, alignItems: "flex-end" },
  snippet: {
    backgroundColor: "#0a1620", borderWidth: 1, borderColor: "#284651", borderRadius: 2,
    fontFamily: "monospace", fontSize: 11, fontWeight: "700", lineHeight: 14, paddingHorizontal: 4,
  },
  desk: { position: "absolute", left: 7, bottom: -3, width: 54, height: 22 },
  leg: { position: "absolute", bottom: 0, width: 4, height: 11, backgroundColor: "#684b3e" },
  deskTop: { position: "absolute", top: 6, width: 54, height: 6, backgroundColor: "#92674f", borderTopWidth: 2, borderTopColor: "#d39970" },
  keyboard: {
    position: "absolute", top: 0, left: 6, width: 42, height: 10,
    backgroundColor: "#24384a", borderWidth: 1, borderTopColor: "#859cac", borderColor: "#0e1822",
  },
  key: { position: "absolute", top: 2, width: 3, height: 2, backgroundColor: "#adbed0" },
  spacebar: { position: "absolute", left: 10, top: 5, width: 20, height: 2, backgroundColor: "#6f839a" },
  keyGroup: { position: "absolute", top: 1, width: 7, height: 5 },
  liveKey: { position: "absolute", left: 2, top: 2, width: 7, height: 3 },
  sleeve: { position: "absolute", left: 0, top: -7, width: 7, height: 7, borderTopWidth: 1, borderTopColor: "#151b24" },
  hand: { position: "absolute", bottom: -1, width: 8, height: 4, borderBottomWidth: 1, borderBottomColor: "#2d2530" },
});
