import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MascotArt } from "./mascot-art";
import { originalLook, setMascotLook, type MascotKind, type MascotLook } from "./wardrobe";

type Theme = PluginChatFooterItemProps["theme"];
type Option<Value extends string> = { id: Value; label: string; color?: string };

const characters: readonly Option<MascotKind>[] = [
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
];
const facings: readonly Option<MascotLook["facing"]>[] = [
  { id: "front", label: "Front" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "back", label: "Back" },
];
const skins: readonly Option<MascotLook["skin"]>[] = [
  { id: "original", label: "Original" },
  { id: "rose", label: "Rose", color: "#e96f9d" },
  { id: "mint", label: "Mint", color: "#5ac9a5" },
  { id: "violet", label: "Violet", color: "#a08af1" },
];
const clothes: readonly Option<MascotLook["clothes"]>[] = [
  { id: "none", label: "None" },
  { id: "hoodie", label: "Hoodie" },
  { id: "jacket", label: "Jacket" },
];
const hats: readonly Option<MascotLook["hat"]>[] = [
  { id: "none", label: "None" },
  { id: "cap", label: "Cap" },
  { id: "beanie", label: "Beanie" },
  { id: "crown", label: "Crown" },
];

export function WardrobeControls({ theme, looks, onDone }: {
  theme: Theme;
  looks: Readonly<Record<MascotKind, MascotLook>>;
  onDone(): void;
}) {
  const [kind, setKind] = useState<MascotKind>("claude");
  const look = looks[kind];
  return (
    <View style={styles.panel} testID="playground-wardrobe">
      <View style={styles.characterRow}>
        <Options<MascotKind> theme={theme} title="Mascot" id="" options={characters} selected={kind} onSelect={setKind} />
        <View style={[styles.preview, { backgroundColor: theme.colors.surface2 }]}>
          <MascotArt key={kind} kind={kind} look={look} hit={false} preview />
        </View>
      </View>
      <Options theme={theme} title="Facing" id="facing" options={facings} selected={look.facing} onSelect={(facing) => setMascotLook(kind, { facing })} />
      <Options theme={theme} title="Skin color" id="skin" options={skins} selected={look.skin} onSelect={(skin) => setMascotLook(kind, { skin })} />
      <Options theme={theme} title="Clothing" id="clothes" options={clothes} selected={look.clothes} onSelect={(clothes) => setMascotLook(kind, { clothes })} />
      <Options theme={theme} title="Hats" id="hat" options={hats} selected={look.hat} onSelect={(hat) => setMascotLook(kind, { hat })} />
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reset ${kind === "claude" ? "Claude" : "Codex"}'s appearance`}
          onPress={() => setMascotLook(kind, originalLook)}
          style={styles.option}
          testID="playground-wardrobe-reset"
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>Reset</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          style={[styles.option, { backgroundColor: theme.colors.surface2, borderColor: theme.colors.border }]}
          testID="playground-wardrobe-done"
        >
          <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>Done</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Options<Value extends string>({ theme, title, id, options, selected, onSelect }: {
  theme: Theme;
  title: string;
  id: string;
  options: readonly Option<Value>[];
  selected: Value;
  onSelect(value: Value): void;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{title}</Text>
      <View style={styles.options}>
        {options.map((option) => {
          const active = selected === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              style={[styles.option, {
                backgroundColor: active ? theme.colors.surface2 : theme.colors.surface0,
                borderColor: active ? theme.colors.foregroundMuted : theme.colors.border,
              }]}
              onPress={() => onSelect(option.id)}
              testID={`playground-wardrobe-${id ? id + "-" : ""}${option.id}`}
            >
              {!!option.color && <View style={[styles.swatch, { backgroundColor: option.color }]} />}
              <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  characterRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 4 },
  preview: { borderRadius: 5, width: 58, height: 62, alignItems: "center", justifyContent: "flex-end", paddingBottom: 4 },
  group: { gap: 3 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  option: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 5, paddingVertical: 3, borderWidth: 1, borderColor: "transparent", borderRadius: 4 },
  swatch: { width: 7, height: 7, borderRadius: 2 },
});
