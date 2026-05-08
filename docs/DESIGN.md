# Design

## Brand Toolkit

### Identity

Name treatment: **Compression Lab**.

Positioning: a technical and educational utility that makes compression behavior inspectable. The interface should feel like a precise benchmark bench, not a generic dashboard.

Visual stance: clean, functional, subtly brutalist. The brand is built from rigid grids, high-contrast typography, thin structural rules, dense metric panels, and direct labels.

Core motif: **input -> transform -> measured output**. Use this idea in layout, icons, social tiles, and UI composition.

### Palette

Use OKLCH values in new UI work where possible. Avoid pure black and pure white.

| Role | Token | OKLCH | Hex fallback | Use |
|---|---:|---:|---:|---|
| Paper | `--color-paper` | `oklch(96% 0.006 82)` | `#F3F1EA` | Main application background |
| Ink | `--color-ink` | `oklch(19% 0.012 82)` | `#2A2720` | Primary text and key rules |
| Panel | `--color-panel` | `oklch(91% 0.008 82)` | `#E5E2D8` | Metric and input surfaces |
| Rule | `--color-rule` | `oklch(70% 0.012 82)` | `#AAA59A` | Grid lines, separators, borders |
| Compression Red | `--color-compress` | `oklch(58% 0.19 29)` | `#C84D37` | Primary action, compressed result, active state |
| Bit Amber | `--color-bit` | `oklch(74% 0.13 83)` | `#C99A2E` | Secondary highlights, warnings, timing |
| Register Green | `--color-register` | `oklch(62% 0.11 155)` | `#4F8E68` | Success, valid output, ratio improvement |
| Trace Violet | `--color-trace` | `oklch(55% 0.12 292)` | `#7860A8` | Algorithm trace, optional visualization |

Color strategy: **Full palette**, used with restraint. Paper and ink dominate; red, amber, green, and violet appear as explicit semantic signals rather than decoration. Do not turn the interface into a blue SaaS dashboard or a neon terminal.

### Type

Primary UI type: **Aptos** or **Arial** as the practical Tkinter fallback. Use weight, case, and spacing through layout rather than relying on custom web fonts.

Recommended hierarchy:

| Role | Size | Weight | Treatment |
|---|---:|---:|---|
| App title | 24-28 px | 700 | Tight, direct, sentence case or title case |
| Section title | 14-16 px | 700 | Short labels, no decorative copy |
| Metric value | 26-34 px | 700 | Tabular where available, high contrast |
| Body/control text | 12-14 px | 400-600 | Compact, readable, practical |
| Micro labels | 10-11 px | 700 | Uppercase only for short technical labels |

Typography rule: every screen should have one dominant metric or action. Avoid flat type scales where labels, controls, and results all compete.

### Icon Language

Icons should be monoline, geometric, and diagrammatic. Prefer symbols that describe compression operations:

- Input: bracketed text block or document corner
- Algorithm: node graph, split tree, dictionary blocks, or frequency bars
- Transform: right arrow, chevron pipeline, or folding block
- Output: compressed stack, register block, or ratio gauge
- Timing: stopwatch or pulse tick
- Compare: opposing columns or delta marker

Use square icon containers only when grouping tools. Keep corners at 0-4 px. Avoid large rounded app icons, playful illustrations, and mascot-like marks.

### Applications

App shell:

- Fixed-width left control rail for input source, algorithm selection, and action buttons.
- Main work area as a rigid two-column comparison: original input on the left, compressed output and metrics on the right.
- A dense metric strip across the top or bottom: original size, compressed size, ratio, execution time.
- Optional trace panel below the results for algorithm-specific explanation.

Portfolio presentation:

- Show the interface as a lab instrument: one annotated screen, one metric comparison, one algorithm trace.
- Use the red compression accent for the active transformation path.
- Avoid marketing hero language. Let the measured result carry the story.

### Social Tiles

Use a single reviewable composition:

- Background: Paper.
- Large wordmark: `Compression Lab`.
- Center motif: `INPUT -> ALGORITHM -> OUTPUT` set as a rigid pipeline.
- Bottom metric row: `ratio`, `bits`, `time`, `trace`.
- Accent: one red vertical or horizontal rule at 1 px, plus green only when showing improvement.

Social tiles should feel like a cropped technical poster, not a startup launch graphic.

### UI Direction

Theme scene: a reviewer or instructor is evaluating the app on a laptop or classroom display in normal indoor light, comparing algorithm behavior quickly and expecting implementation clarity. This forces a light, high-contrast utility theme rather than a dark terminal theme.

Landing page direction:

- Use an editorial split composition inspired by technical product sites: left-side headline and short value copy, right-side hand-drawn machine/lab illustration.
- Keep the landing surface inside the desktop app, not a marketing-only website detour.
- The illustration should feel like compression hardware, servers, paper traces, terminals, and algorithmic machinery drawn with ink-like lines and limited red/amber accents.
- Include a compact proof strip under the hero for algorithm count, ratio comparison, execution timing, and trace visibility.
- The landing page should lead directly into the compression workbench, so reviewers understand both the concept and the usable tool in one glance.

Layout:

- Use strict grid alignment and visible separators.
- Prefer rectangular panels with 0-4 px radius.
- Use full borders and fine rules. Do not use thick side-stripe accents.
- Keep spacing compact but not cramped: 8 px base rhythm, 16 px section gaps, 24 px major regions.
- Preserve data density while keeping the primary action obvious.

Controls:

- Primary action: filled Compression Red button, square or minimally rounded.
- Secondary actions: outlined buttons with Ink text.
- Algorithm selection: compact dropdown or segmented list if space allows.
- Metrics: large values with short labels and explicit units.

States:

- Empty: show input guidance and disabled metrics as placeholders.
- Loading: after the user clicks Compress, show a splash/loading panel that names the selected algorithm and visualizes `input -> frequency table/tree/dictionary -> encoded bitstream`.
- Success: update metrics and output without celebratory decoration.
- Error: plain-language message with the failing condition and no color-only dependency.

### Implementation Notes For Tkinter

- Set explicit background colors on root, frames, labels, text areas, and buttons to avoid platform-default Tkinter styling.
- Use `ttk.Style` or direct widget configuration consistently.
- Keep the compression logic outside `gui.py`; the UI should call the strategy dictionary described in `DESIGN_PATTERNS.md`.
- Metric values should use consistent units and labels across algorithms.
