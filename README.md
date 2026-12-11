# Paseo Playground

Paseo Playground adds pixel mascots and a cartoon whip to the Paseo conversation pane. Claude and Codex appear above the composer by default. Draw a third mascot in the Wardrobe to play with your own pixel art.

![Claude and Codex mascots in a sample Paseo Desktop chat](assets/demo-en.png)

## Install

Playground requires Paseo 0.20.3 or later and has been tested with Paseo Desktop 0.20.3 on Windows. Enable plugins under **Settings → Plugins** on the Paseo host you use for agent chats.

### From the Paseo registry

```powershell
paseo plugin install mthanhnguyen/playground
```

The registry installs the last release approved by Paseo. Registry installs and updates stay on that version until Paseo approves the new pin. [Paseo plugin quickstart](https://paseo.sh/docs/plugins)

### Install 0.5.0 directly

Use the Git tag to install 0.5.0 while registry review is pending.

```powershell
paseo plugin install git:mthanhnguyen/paseo-playground --ref v0.5.0
```

For a local install, put a checkout or an extracted release copy on the machine running the Paseo host. [0.5.0 release on GitHub](https://github.com/mthanhnguyen/paseo-playground/releases/tag/v0.5.0)

In **Settings → Plugins**, select that host, choose **⋯ → Install from source**, and enter the full path to the folder containing `paseo-plugin.json`. You can also install that directory from the CLI. Keep the directory at the same path after installation.

```powershell
paseo plugin install "C:\path\to\paseo-playground-0.5.0"
paseo plugin ls paseo-playground
```

Choose **Allow** if Paseo asks whether to load Playground in the app, then open an agent chat on that host.

[Hướng dẫn cài đặt bằng tiếng Việt](INSTALL.vi.md)

## Play and customize

- Open **Playground** in the chat pane to show all mascots, both presets, or one at a time. While the whip is on, click in the conversation pane to aim from the pointer. Use `1` for Claude, `2` for Codex, or `3` for Custom. `Esc` exits position editing, collapses the controls, or disarms the whip, depending on what is open.
- Hits play a whip crack, a recoil animation, and pixel sparks. Consecutive hits build a combo. At zero health, the mascot shows a six-second **BOOSTED** typing animation with sample code, then recovers. The desk and keyboard scale with the mascot. You can mute the effects in the Playground controls.
- **Wardrobe** previews changes to the mascot's name and facing direction. For Claude and Codex, it also previews shape, skin color, clothes, and hats. Clear the name to use the default label. **Reset** restores the selected mascot’s default name, appearance, and size.
- Open **Wardrobe → Draw a Custom mascot**, paint a 32 × 32 pixel creature, and choose **Use drawing** to add it as a third mascot. **Edit Custom drawing** reopens the saved picture.
- Choose **Move / resize mascots** and drag the body of any visible mascot to move it. Drag a corner of its frame or select the mascot and use **−** and **+** to resize it from 75% to 300%, subject to the space available in the pane. **Reset positions** restores the default placement. Choose **Done** or press `Esc` to exit.

![English wardrobe controls showing a back-facing customized mascot](assets/wardrobe-en.png)

## Compatibility and data

The desktop overlay mounts through Paseo’s public chat footer and requires a compatible conversation viewport. It stays hidden if the viewport is unavailable and in the native mobile app.

The game runs locally with bundled pixel art, synthesized sound, and preset code snippets. All chats in the same app profile share each mascot’s position, size, and wardrobe settings, including the Custom drawing. They also share which mascots are visible and whether the whip and sound are on. Hits, HP, and **BOOSTED** are temporary play state in each chat.

When Playground creates shared preferences for the first time, it uses the first visible chat’s saved placement if it contains customized positions. Otherwise it uses a previously customized placement, if one exists. The previous position records remain in local storage.

The plugin does not read chat messages, call agent providers, send prompts, or collect telemetry.

The pixel mascots are independent interpretations of Claude Code and OpenAI Codex based on visual references. Paseo Playground is an independent project unaffiliated with Paseo, Anthropic, or OpenAI.

## Develop

```powershell
npm ci
npm run typecheck
npm test
```

To remove a development install, use **Settings → Plugins → ⋯ → Remove** or run `paseo plugin remove paseo-playground` on the same host.
