// Pixel sprites redrawn from the supplied character references, bundled for offline rendering.
export const mascotSprites = {
  claude: {
    width: 48,
    height: 32,
    uri: "data:image/png;base64," +
      "iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAYAAABU1PscAAAA0klEQVR42u1Yuw2DUAw8W4giQzFEKsZIxRxMwhCpsxNUSImxnyBK" +
      "FB95J1EBT2f7/HtyaVtY3G9XAJiRBwIA3ThtXmhAPiU8bspCPoKyEbZOljUHHO+7OeDp8N3I2bMK50j0L10EXAkxan/lrIzkn42g" +
      "l1CTrGFFCDnKY+hn+iSuBlQDqgHcZVSOlq5f7QPnlJA3XbKgGyfeCLyM08xR0NKikt375+sDJgpSKF9inm9/E66h+smanKITZ86F" +
      "XRdbdRbKYABTSVXG2v8fOZBJRiUuC6zQNP5gaV0MAAAAAElFTkSuQmCC",
  },
  codex: {
    width: 39,
    height: 46,
    uri: "data:image/png;base64," +
      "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" +
      "AElFTkSuQmCC",
  },
} as const;
