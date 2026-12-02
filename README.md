# Archit Ojha — Portfolio

A single-page portfolio for a machine learning engineer who works on real-time voice AI.

**Live:** https://architojha26.github.io/portfolio/

## The idea

A voice agent isn't one model — it's a chain with a deadline. If the pause between a
person finishing their sentence and the agent answering stretches much past a second,
the conversation stops feeling real. The site is built around that chain:

```
VAD ──▸ STT ──▸ LLM ──▸ TTS ──▸ TELEPHONY
```

The hero runs that chain live. A canvas waveform acts out one conversational turn —
the caller speaks, a read-head sweeps through and the audio resolves into text, the
model thinks, speech is synthesised, the line carries it back — with a transcript
typing in step beneath it. Clicking a stage jumps to the prose for it.

Everything else — the scale numbers, experience, projects, toolkit — hangs off that spine.

## Stack

Plain HTML, CSS and vanilla JavaScript. No framework, no build step, no dependencies.
It loads four fonts and nothing else.

- **Type** — Inter Tight (display), Inter (body), JetBrains Mono (technical), Instrument Serif (one italic accent)
- **Colour** — near-black ink + amber, with a light theme; preference saved to `localStorage`
- **Motion** — `IntersectionObserver` reveals, a travelling pulse on the pipeline; all of it
  disabled under `prefers-reduced-motion`
- **Accessibility** — semantic landmarks, a real ARIA tablist with arrow-key navigation,
  visible focus rings, skip link, and full content without JavaScript
- **Print** — a clean print stylesheet that expands every pipeline panel

## Files

```
index.html                     all content lives here — edit directly
assets/css/styles.css          design tokens at the top, components below
assets/js/main.js              theme, scroll, reveals, counters, scramble, magnets
assets/js/turn.js              the canvas waveform + transcript engine
assets/js/chart.js             the growth comparison, drawn from the markup table
assets/resume/                 the CV PDF served by the download buttons
.github/workflows/deploy.yml   GitHub Pages deployment
vercel.json                    Vercel config (caching, clean URLs)
```

## The numbers

Every figure on the page is one Archit gave or that appears on his CV. The growth
chart reads its values straight out of the `<table>` in `index.html`, so the page is
correct and legible with JavaScript off, and there is exactly one place to edit.

It currently plots two measured points — under 0.5M calls/day in January 2025, about
10M today. Add more `<tr data-value="…">` rows and it becomes a proper time series;
don't invent the months in between.

## Running it

No build step. Open `index.html`, or serve it:

```bash
python3 -m http.server 8080
# → http://localhost:8080
```

## Editing

- **Copy** — all of it is in `index.html`, section by section, with comment banners.
- **Colours** — the `:root` and `[data-theme="light"]` blocks at the top of `styles.css`.
  Change `--accent` and the whole site follows.
- **Pipeline stages** — each `<button class="stage">` in the hero pairs with an
  `<article class="panel">` in the stack section by `data-stage` / `data-panel`.
  The `--w` inline style sets each stage's relative width.
- **The turn animation** — phase names, durations and the spoken script live in the
  `PHASES` and `SCRIPT` constants at the top of `assets/js/turn.js`.
- **Impact numbers** — `data-count` on any element makes it count up when it scrolls
  into view (`data-dp` for decimals, `data-prefix` / `data-suffix` for units).
- **CV** — replace `assets/resume/Archit-Ojha-CV.pdf`, keeping the filename.

## Deploying

**GitHub Pages** — push to `main`, then Settings → Pages → Source → *GitHub Actions*.
The included workflow handles the rest.

**Vercel** — import the repository. No framework preset, no build command, output
directory `.`.

---

© Archit Ojha
