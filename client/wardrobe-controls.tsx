import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { DrawingEditor } from "./drawing-editor";
import { MascotArt } from "./mascot-art";
import { maxMascotNameLength, originalCustomLook, originalLook, setMascotLook, type MascotKind, type MascotLook, type PresetMascotKind } from "./wardrobe";

type Theme = PluginChatFooterItemProps["theme"];
type Option<Value extends string> = { id: Value; label: string; color?: string };

const presets: readonly Option<PresetMascotKind>[] = [
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
];
const characters: readonly Option<MascotKind>[] = [...presets, { id: "custom", label: "Custom" }];
const facings: readonly Option<MascotLook["facing"]>[] = [
  { id: "front", label: "Front" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "back", label: "Back" },
];
const drawingFacings = facings.filter(({ id }) => id !== "back");
const shapes: readonly Option<MascotLook["shape"]>[] = [
  { id: "classic", label: "Classic" },
  { id: "round", label: "Round" },
  { id: "robot", label: "Robot" },
];
const skins: readonly Option<MascotLook["skin"]>[] = [
  { id: "original", label: "Original" },
  { id: "rose", label: "Rose", color: "#e96f9d" },
  { id: "mint", label: "Mint", color: "#5ac9a5" },
  { id: "violet", label: "Violet", color: "#a08af1" },
  { id: "sunset", label: "Sunset", color: "#efae5a" },
  { id: "ocean", label: "Ocean", color: "#599fd0" },
  { id: "slate", label: "Slate", color: "#7c899f" },
];
const clothes: readonly Option<MascotLook["clothes"]>[] = [
  { id: "none", label: "None" },
  { id: "hoodie", label: "Hoodie" },
  { id: "jacket", label: "Jacket" },
  { id: "raincoat", label: "Raincoat" },
  { id: "space", label: "Spacesuit" },
  { id: "tux", label: "Tuxedo" },
];
const hats: readonly Option<MascotLook["hat"]>[] = [
  { id: "none", label: "None" },
  { id: "cap", label: "Cap" },
  { id: "beanie", label: "Beanie" },
  { id: "crown", label: "Crown" },
  { id: "bucket", label: "Bucket hat" },
  { id: "helmet", label: "Helmet" },
  { id: "wizard", label: "Wizard hat" },
];

export function WardrobeControls({ theme, looks, onDone, onUseDrawing }: {
  theme: Theme;
  looks: Readonly<Record<MascotKind, MascotLook>>;
  onDone(): void;
  onUseDrawing(): void;
}) {
  const [kind, setKind] = useState<MascotKind>("claude");
  const [draft, setDraft] = useState<{ initialPixels: string | null } | null>(null);
  const look = looks[kind];
  const isCustom = kind === "custom";
  const customDrawing = looks.custom.drawing;
  const defaultName = isCustom ? "Custom" : kind === "claude" ? "Claude" : "Codex";
  const controlColors = { backgroundColor: theme.colors.surface2, borderColor: theme.colors.border };
  const controlText = { color: theme.colors.foreground, fontSize: 11 };
  const mutedText = { color: theme.colors.foregroundMuted, fontSize: 11 };

  function openDrawing(initialPixels: string | null) {
    setKind("custom");
    setDraft({ initialPixels });
  }

  if (draft) {
    return (
      <DrawingEditor
        theme={theme}
        initialPixels={draft.initialPixels}
        onUse={(pixels) => {
          setMascotLook("custom", { drawing: pixels });
          setDraft(null);
          onUseDrawing();
        }}
        onCancel={() => setDraft(null)}
      />
    );
  }

  return (
    <View style={styles.panel} testID="playground-wardrobe">
      <View style={styles.characterRow}>
        <Options<MascotKind> theme={theme} title="Mascot" id="" options={characters} selected={kind} onSelect={setKind} />
        <View style={[styles.preview, { backgroundColor: theme.colors.surface2 }, isCustom && !customDrawing && styles.emptyPreview]}>
          {isCustom && !customDrawing
            ? <Text style={mutedText}>No drawing</Text>
            : <MascotArt key={kind} kind={kind} look={look} hit={false} preview />}
        </View>
      </View>
      <View style={styles.group}>
        <Text style={mutedText}>Name</Text>
        <TextInput
          key={kind}
          accessibilityLabel={`Name for ${defaultName}`}
          maxLength={maxMascotNameLength}
          onChangeText={(name) => setMascotLook(kind, { name })}
          placeholder={defaultName}
          placeholderTextColor={theme.colors.foregroundMuted}
          style={[styles.nameInput, { color: theme.colors.foreground, borderColor: theme.colors.border }]}
          testID="playground-wardrobe-name"
          value={look.name}
        />
      </View>
      <View style={styles.options}>
        <Pressable
          accessibilityRole="button"
          onPress={() => openDrawing(customDrawing)}
          style={[styles.option, controlColors]}
          testID="playground-wardrobe-draw"
        >
          <Text style={controlText}>{customDrawing ? "Edit Custom drawing" : "Draw a Custom mascot"}</Text>
        </Pressable>
        {isCustom && presets.map(({ id, label }) => {
          const previousDrawing = looks[id].drawing;
          if (!previousDrawing || previousDrawing === customDrawing) return null;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              onPress={() => openDrawing(previousDrawing)}
              style={[styles.option, controlColors]}
              testID={`playground-wardrobe-previous-${id}`}
            >
              <Text style={controlText}>Open previous {label} drawing</Text>
            </Pressable>
          );
        })}
      </View>
      <Options
        theme={theme}
        title="Facing"
        id="facing"
        options={isCustom ? drawingFacings : facings}
        selected={look.facing}
        onSelect={(facing) => setMascotLook(kind, { facing })}
      />
      {isCustom && customDrawing && (
        <Text style={mutedText}>In chat, open Move / resize mascots and drag a corner of Custom to resize it.</Text>
      )}
      {!isCustom && (
        <>
          <Options theme={theme} title="Shape" id="shape" options={shapes} selected={look.shape} onSelect={(shape) => setMascotLook(kind, { shape })} />
          <Options theme={theme} title="Skin color" id="skin" options={skins} selected={look.skin} onSelect={(skin) => setMascotLook(kind, { skin })} />
          <Options theme={theme} title="Clothing" id="clothes" options={clothes} selected={look.clothes} onSelect={(clothes) => setMascotLook(kind, { clothes })} />
          <Options theme={theme} title="Hats" id="hat" options={hats} selected={look.hat} onSelect={(hat) => setMascotLook(kind, { hat })} />
        </>
      )}
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reset ${defaultName}'s name and appearance`}
          onPress={() => setMascotLook(kind, isCustom ? { ...originalCustomLook, drawing: customDrawing } : originalLook)}
          style={styles.option}
          testID="playground-wardrobe-reset"
        >
          <Text style={mutedText}>Reset</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          style={[styles.option, controlColors]}
          testID="playground-wardrobe-done"
        >
          <Text style={controlText}>Done</Text>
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
  emptyPreview: { justifyContent: "center", paddingBottom: 0 },
  group: { gap: 3 },
  nameInput: { borderWidth: 1, borderRadius: 4, paddingVertical: 5, paddingHorizontal: 7, fontSize: 12, maxWidth: 230 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  option: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 5, paddingVertical: 3, borderWidth: 1, borderColor: "transparent", borderRadius: 4 },
  swatch: { width: 7, height: 7, borderRadius: 2 },
});
