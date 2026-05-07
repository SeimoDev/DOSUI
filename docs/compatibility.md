# Compatibility

## Web

The Web renderer writes to a single `<pre>` node with inline `<span>` styles. It avoids React/Vue, CSS variables, CSS Grid, Shadow DOM, and browser APIs that are unreliable in IE11-era runtimes.

The legacy Web build imports `core-js/stable`, bundles as an IIFE, and targets ES5 syntax. Application code should avoid platform APIs that cannot be polyfilled in IE11.

## TUI

The TUI renderer uses ANSI escape sequences and full-line diffing. It normalizes arrow keys, Enter, Escape, Tab, plain characters, and Ctrl-letter combinations.

## Termux Browser

Android/Termux-style browser environments use smaller character sizing, responsive screen dimensions, and optional fixed touch controls for direction, confirm, and escape actions.

