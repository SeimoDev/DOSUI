# Compatibility

## Web

The Web renderer writes to a single `<pre>` node with inline `<span>` styles. It avoids React/Vue, CSS variables, CSS Grid, Shadow DOM, and browser APIs that are unreliable in IE11-era runtimes.

The legacy Web build imports `core-js/stable`, bundles as an IIFE, and targets ES5 syntax. Application code should avoid platform APIs that cannot be polyfilled in IE11.

High-resolution Web viewports are automatically rendered through a low-resolution compositor. By default DOSUI lays out the character surface at 540p when the viewport exceeds the 960x540 target, then scales that surface back up with nearest-neighbor-style rendering so adjacent device pixels are visually merged. Narrow portrait/mobile viewports keep native responsive layout to avoid collapsing the character grid. Disable it with `targets.web.pixelMerge: false` or change the target with `targets.web.pixelMerge.targetHeight`.

CRT simulation is a Web-only visual layer. When `crt.enabled` is true, DOSUI wraps the character screen in a single warped viewport that applies continuous SVG displacement for barrel-style edge curvature, glass highlight/darkening, inset vignette, scanlines, text glow, random brightness flicker, and sub-pixel jitter. Edge refraction does not duplicate the character screen or change the virtual character buffer.

Mouse capture is also Web-only. When `mouse.enabled` is true, pointer movement is mapped to character-cell coordinates. With the default hooked cursor mode, the browser cursor is hidden over the DOSUI viewport and DOSUI draws a single glowing character-cell cursor at the mapped position. Set `mouse.cursor` to `"hidden"` for a fully hidden pointer or `"system"` to keep the browser pointer. Legacy builds keep the same API, but older browsers may show reduced visual CRT fidelity.

Web and legacy Web builds include `/tui.sh`, a self-contained Linux bash launcher that embeds the same app's Node TUI bundle. It requires Node.js 20 or newer on the client machine and reconnects stdin to `/dev/tty` so `curl -fsSL https://site.example/tui.sh | bash` can still hand keyboard input to the terminal UI.

## TUI

The TUI renderer uses ANSI escape sequences and full-line diffing. It normalizes arrow keys, Enter, Escape, Tab, Backspace, Delete, plain characters, and Ctrl-letter combinations.

Focus management is shared by Web and TUI. `Tab` and `Shift+Tab` are handled by the runtime after route/widget render registration, so applications should not need to bind those keys only to move between focus areas.

## Termux Browser

Android/Termux-style browser environments use smaller character sizing, responsive screen dimensions, and optional fixed touch controls for direction, confirm, and escape actions.
