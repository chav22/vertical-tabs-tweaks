# Vertical Tabs Tweaks

A small personal companion plugin and working prototype for [**Vertical Tabs Lite**](https://github.com/Sumi1124/vertical-tabs-lite) by **Sumi1124** (desktop Obsidian).

> **Note:** This is **not** a fork or a replacement for Vertical Tabs Lite. It requires Vertical Tabs Lite to be installed and never modifies any of its files. This repository was created purely to share a live prototype alongside GitHub issue discussions — if these ideas are ever integrated into Vertical Tabs Lite itself, this companion becomes unnecessary. All code here is MIT-licensed, so the author is completely free to reuse any CSS or JS ideas directly.

## What it does

- **Single-click fix** — defers Vertical Tabs Lite list re-renders while a mouse button is held down inside `.vt-list`, preventing dropped clicks when focusing the sidebar from the editor.
- **Group headings styling** — high-contrast text (`--text-normal`), optional normal case vs uppercase (`CAPS`), configurable font size (`11–18 px`) and weight (`400–700`).
- **Grouped tabs indentation & sizing** — smaller tab font size (`10–16 px`, icons scale proportionally), vertical padding control (`1–8 px`), full-row left indent (`0–32 px`, applied only when grouping is active), and an optional vertical indent guide line.
- **Recently closed** — intentionally left untouched (uses direct child selectors `.vt-list > ...` so `.vt-closed` stays muted).

## Manual installation

1. Click **Code → Download ZIP** on this page and extract the archive.
2. Copy `manifest.json`, `main.js`, and `styles.css` into `<your vault>/.obsidian/plugins/vertical-tabs-tweaks/`.
3. Reload Obsidian and enable **Vertical Tabs Tweaks** in **Settings → Community plugins**.
4. Adjust options in **Settings → Vertical Tabs Tweaks**.

## License

[MIT](LICENSE)
