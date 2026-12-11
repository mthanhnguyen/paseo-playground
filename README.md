# Paseo Playground

Paseo Playground adds two pixel mascots and a cartoon whip to the conversation pane in Paseo Desktop. The mascots appear automatically above the composer when you open an agent chat.

![Claude and Codex mascots in a sample Paseo Desktop chat](assets/demo-en.png)

## Install from source

Playground has been tested with Paseo Desktop 0.20.3 on Windows. Enable plugins on the Paseo host you use for agent chats.

Install the tagged release from GitHub with `paseo plugin install git:mthanhnguyen/paseo-playground --ref v0.4.0`, then allow Paseo to load the plugin if prompted.

For a local installation:

1. Keep a copy of this repository or an extracted release on the machine running the Paseo host.
2. Open **Settings → Plugins**, select that host, and choose **⋯ → Install from source**. Enter the full path to the folder containing `paseo-plugin.json`.
3. Choose **Allow** if Paseo asks whether to load the plugin in this app, then open an agent chat on that host.

You can also install a local checkout with the Paseo CLI. Keep the checkout at the same path after installation.

```powershell
paseo plugin install "C:\path\to\paseo-playground"
paseo plugin ls paseo-playground
```

[Hướng dẫn cài đặt bằng tiếng Việt](INSTALL.vi.md)

## Play and customize

- Open **Playground** in the chat pane to show either mascot or both. While the whip is on, click in the conversation pane to aim from the pointer, or use `1` for Claude and `2` for Codex. Use the whip toggle to disarm it. `Esc` exits position editing, collapses the controls, or disarms the whip, depending on what is open.
- Hits play a whip crack, a recoil animation, and pixel sparks. Consecutive hits build a combo. At zero health, the mascot shows a six-second **BOOSTED** typing animation with sample code, then recovers. You can mute the effects in the Playground controls.
- Choose **Move mascots** to drag the mascots and keep their placement for that chat. **Wardrobe** has a live preview and saves each mascot’s name, shape, facing direction, skin color, clothes, and hat across chats on this device. Clear the name to use the default label. **Reset** restores the selected mascot’s name and appearance.

![English wardrobe controls showing a back-facing customized mascot](assets/wardrobe-en.png)

## Compatibility and data

The plugin mounts through Paseo’s public chat footer and measures the desktop conversation viewport for placement. The overlay stays hidden when the viewport is unavailable. Changes to the chat layout in later Paseo versions may affect compatibility.

The game runs locally with bundled pixel art, synthesized sound, and preset code snippets. The plugin saves wardrobe choices and per-chat positions in local storage. It does not read chat messages, call agent providers, send prompts, or collect telemetry. Mascot health and **BOOSTED** are game states.

The pixel mascots are independent interpretations of Claude Code and OpenAI Codex based on visual references. Paseo Playground is an independent project unaffiliated with Paseo, Anthropic, or OpenAI.

## Develop

```powershell
npm ci
npm run typecheck
npm test
```

To remove a development install, use **Settings → Plugins → ⋯ → Remove** or run `paseo plugin remove paseo-playground` on the same host.
