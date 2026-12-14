# Container Home Studio

An interactive **2D + 3D** container home layout designer that runs entirely in the browser. Drag shipping containers onto a real-world-scale floor plan, cut in doors and windows, place walls and furniture, stack floors, and walk around your design in 3D — then export PNG or PDF plans with a built-in cost estimate.

Originally built as a simple 2D drag-and-drop visualizer; rebuilt from the ground up with Three.js for true 3D, real-world dimensions, and a professional designer-grade UI.

**Live tool:** open `index.html` in any modern browser, or visit the [GitHub Pages site](https://oasiseng.github.io/container_home_layout_tool/) once Pages is enabled.

## Features

### Design
- **Two synchronized views** — 2D top-down floor plan and a full 3D walk-around (Three.js, with sun, shadows, ground, and orbit controls). Toggle anytime.
- **Real dimensions in feet and inches** — everything snaps to 0.5 ft, cursor readout in the status bar, live dimension callouts on selected containers, scale bar in the corner.
- **Four shipping container types** — 20' Standard, 20' High Cube, 40' Standard, 40' High Cube, with correct heights (8.5' vs 9.5') reflected in 3D.

### Building elements
- **Walls** — interior partitions (4") and thin partitions (2"), draggable endpoints.
- **Doors and windows** — single, double, and sliding doors; standard, large, and picture windows. They automatically attach to the nearest container wall and slide along it. In 3D they cut real openings with proper headers and sills.
- **Furniture** — 40-piece library covering bedroom, living, kitchen, dining, bathroom, office, and utility. Every piece is real-world sized and rendered as a scaled box in 3D at the correct height.
- **Outdoor and structure** — resizable decks and patios, stairs (rendered as steps in 3D), flat and pitched roofs.
- **Multi-floor** — add 2nd / 3rd floors that automatically stack at the correct elevation in 3D. Click a floor tab to rename, right-click to delete.

### Cost and export
- **Live cost estimate** — bill of materials updates as you build: raw containers, openings, walls (per linear foot), outdoor structures, and interior finish allowance.
- **Save / load** — JSON file save, JSON load, plus automatic browser autosave so you never lose work between sessions.
- **PNG export** — high-resolution snapshot of whichever view (2D or 3D) is active.
- **PDF export** — 3-page printable: light-theme floor plan, 3D visualization, and bill of materials, all branded "Oasis Engineering."

### UX
- **Keyboard shortcuts** — `R` rotate, `Del` delete, `D` duplicate, `Space+drag` pan, scroll to zoom, `Ctrl+Z/Y/S` for undo/redo/save, `1`/`2` to switch view, `?` for the help modal.
- **Undo / redo** with a 50-step history.
- **Dark designer-grade UI** with sticky Oasis Engineering CTA card in the palette panel and a "get a real quote" link in the cost panel.

## Usage

1. Open `index.html` in Chrome, Firefox, Safari, or Edge.
2. Drag containers, walls, doors, windows, furniture, or outdoor elements from the left palette onto the canvas.
3. Click any item to edit its position, rotation, type, or dimensions in the right panel.
4. Switch to **3D** to walk around your design with the mouse (left-drag to orbit, right-drag to pan, scroll to zoom).
5. Use the bottom bar to add or rename floors.
6. Use the top bar to save your JSON, load a previous design, or export PNG / PDF.
7. Need permit-ready engineering? Click "Get Custom Plans" to contact Oasis Engineering.

## Setup

Single self-contained HTML file. Just open it in a browser — no build, no install. Internet is required on first load for the CDN dependencies:

- **Three.js r128** (3D rendering)
- **jsPDF 2.5.1** (PDF export)
- **html2canvas 1.4.1** (loaded but optional; PNG uses native SVG-to-canvas)
- **Google Fonts: Inter** (typography)

For best performance during development, serve via a local web server:

```
python -m http.server
# or VS Code Live Server
```

## Embedding

For a WordPress page, use either:

**Option A — iframe to hosted version (recommended once GitHub Pages is enabled):**

```html
<iframe src="https://oasiseng.github.io/container_home_layout_tool/"
        style="width:100%;height:850px;border:0;border-radius:8px;display:block"
        allowfullscreen></iframe>
```

**Option B — direct paste into a Custom HTML block:** copy the entire contents of `index.html`. The tool occupies a full viewport (100vh × 100vw), so if you want a constrained-height embed on a page that has a header/footer, Option A is cleaner.

## License

Unlicensed. For custom licensing, contact Oasis Engineering.

## Contact

For engineered structural plans, modifications, and permit-ready drawings:
- Website: <https://oasisengineering.com>
- Contact: <https://oasisengineering.com/contact>
