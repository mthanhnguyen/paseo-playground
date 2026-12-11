import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Playground, strikeScope } from "./client/playground";

export default function contribute(client: PluginClientContext): () => void {
  const removeOverlay = client.addChatFooterItem({
    id: "playground",
    Component: Playground,
  });
  const shortcuts = [
    { action: "strike-claude", title: "Whip Claude", combo: "1" },
    { action: "strike-codex", title: "Whip Codex", combo: "2" },
    { action: "strike-custom", title: "Whip custom mascot", combo: "3" },
    { action: "disarm-whip", title: "Turn off the Playground whip", combo: "Escape" },
  ].map(({ action, title, combo }) => {
    const removeAction = client.addAction({ id: action, title, context: "global" });
    const removeBinding = client.addKeybinding({ action, combo, when: { scope: strikeScope } });
    return () => {
      removeBinding();
      removeAction();
    };
  });
  return () => {
    shortcuts.forEach((remove) => remove());
    removeOverlay();
  };
}
