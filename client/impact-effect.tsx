import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

export const impactDurationMs = 720;

// The spray favors the center of the viewport. Mirror these offsets for Codex.
const sparks = [
  { x: 48, y: -7, width: 8, height: 4, color: "#fff5b0" },
  { x: 39, y: -24, width: 6, height: 6, color: "#ffb42e" },
  { x: 22, y: -39, width: 5, height: 8, color: "#fffbd9" },
  { x: 2, y: -46, width: 5, height: 7, color: "#ffd353" },
  { x: -17, y: -34, width: 6, height: 6, color: "#fff5b0" },
  { x: -32, y: -20, width: 7, height: 4, color: "#ffa640" },
  { x: -35, y: 2, width: 8, height: 5, color: "#ffdc68" },
  { x: -22, y: 17, width: 5, height: 5, color: "#fff5b0" },
  { x: -5, y: 24, width: 5, height: 6, color: "#ffa640" },
  { x: 22, y: 19, width: 5, height: 5, color: "#fff5b0" },
  { x: 37, y: 11, width: 8, height: 4, color: "#ffb42e" },
] as const;

export function ImpactEffect({ leftSide: isLeft, damage, combo }: {
  leftSide: boolean;
  damage: number;
  combo: number;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const inward = isLeft ? 1 : -1;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: impactDurationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  return (
    <View style={styles.effect} pointerEvents="none" testID="playground-hit-vfx">
      <Animated.View testID="playground-impact-ring" style={[styles.ring, {
        opacity: progress.interpolate({ inputRange: [0, 0.12, 0.35, 0.59, 1], outputRange: [0.86, 1, 0.55, 0, 0] }),
        transform: [{ scale: progress.interpolate({ inputRange: [0, 0.22, 0.59, 1], outputRange: [0.48, 1.08, 1.55, 1.55] }) }],
      }]} />
      <Animated.View style={[styles.burst, {
        opacity: progress.interpolate({ inputRange: [0, 0.10, 0.19, 0.31, 1], outputRange: [1, 1, 0.6, 0, 0] }),
        transform: [{ scale: progress.interpolate({ inputRange: [0, 0.11, 0.31, 1], outputRange: [0.65, 1.12, 1.45, 1.45] }) }],
      }]}>
        <View style={styles.glow} />
        <View style={[styles.ray, { transform: [{ rotate: "-30deg" }] }]} />
        <View style={[styles.ray, { transform: [{ rotate: "60deg" }] }]} />
        <View style={styles.core} />
      </Animated.View>
      <Animated.View style={[styles.burst, {
        opacity: progress.interpolate({ inputRange: [0, 0.10, 0.35, 0.68, 1], outputRange: [0.88, 1, 0.95, 0, 0] }),
      }]}>
        {sparks.map(({ x, y, width, height, color }, index) => (
          <Animated.View key={x} testID={`playground-impact-spark-${index}`} style={[styles.spark, {
            left: 32 - width / 2,
            top: 32 - height / 2,
            width,
            height,
            backgroundColor: color,
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 0.16, 0.42, 0.68, 1], outputRange: [x * inward * 0.32, x * inward * 0.77, x * inward * 0.96, x * inward, x * inward] }) },
              { translateY: progress.interpolate({ inputRange: [0, 0.16, 0.42, 0.68, 1], outputRange: [y * 0.32, y * 0.77, y * 0.96, y + 5, y + 5] }) },
              { scale: progress.interpolate({ inputRange: [0, 0.16, 0.42, 0.68, 1], outputRange: [0.8, 1, 0.85, 0.55, 0.55] }) },
            ],
          }]} />
        ))}
      </Animated.View>
      <Animated.View style={[styles.readout, isLeft ? styles.readoutLeft : styles.readoutRight, {
        opacity: progress.interpolate({ inputRange: [0, 0.08, 0.66, 1], outputRange: [0.88, 1, 1, 0] }),
        transform: [
          { translateX: progress.interpolate({ inputRange: [0, 0.24, 1], outputRange: [0, 6 * inward, 9 * inward] }) },
          { translateY: progress.interpolate({ inputRange: [0, 0.24, 1], outputRange: [7, -3, -20] }) },
          { scale: progress.interpolate({ inputRange: [0, 0.13, 0.32, 1], outputRange: [0.84, 1.12, 1, 1] }) },
        ],
      }]}>
        <Text style={styles.damage} testID="playground-impact">−{damage}</Text>
        <Text style={styles.hitLabel} testID="playground-hit-label">
          {combo > 1 ? `${combo} HIT COMBO` : "HIT!"}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Center on the 48px sprite inside the 68px badge.
  effect: { position: "absolute", left: 2, bottom: -8, width: 64, height: 64 },
  ring: {
    position: "absolute", left: 3, top: 3, width: 58, height: 58, borderRadius: 29,
    borderWidth: 3, borderColor: "#ffe082", boxShadow: "0 0 8px #ee9e34",
  },
  burst: { position: "absolute", inset: 0 },
  glow: {
    position: "absolute", left: 20, top: 20, width: 24, height: 24,
    backgroundColor: "#ffbd46", boxShadow: "0 0 14px 3px #ff9c28", transform: [{ rotate: "45deg" }],
  },
  ray: { position: "absolute", left: 11, top: 29, width: 42, height: 6, backgroundColor: "#ffe27b" },
  core: {
    position: "absolute", left: 23, top: 23, width: 18, height: 18,
    backgroundColor: "#fff9de", transform: [{ rotate: "45deg" }],
  },
  spark: { position: "absolute", boxShadow: "0 0 5px #ef9d30" },
  readout: { position: "absolute", bottom: 37, width: 122 },
  readoutLeft: { left: 55, alignItems: "flex-start" },
  readoutRight: { right: 55, alignItems: "flex-end" },
  damage: {
    color: "#fff176", fontFamily: "monospace", fontSize: 29, fontWeight: "900", lineHeight: 31,
    textShadowColor: "#351804", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5,
  },
  hitLabel: {
    color: "#ffd85c", fontFamily: "monospace", fontSize: 13, fontWeight: "900", lineHeight: 17,
    letterSpacing: 0.5, textShadowColor: "#281505", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4,
  },
});
