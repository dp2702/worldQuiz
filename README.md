# Countries of the World Quiz (197 Countries)

An interactive, ad-free **Countries of the World** geography quiz built for GitHub Pages — matching the classic 197-country gameplay of Sporcle's *Countries of the World* with a modernized UI, **Dark & Light themes**, and a zoomable vector world map.

**Live Demo:** [https://dp2702.github.io/worldQuiz/](https://dp2702.github.io/worldQuiz/)

## Features

- **Classic 197-Country Standard:** 193 United Nations member states + Vatican City, Palestine, Kosovo, and Taiwan.
- **Authentic Instant Typing Mechanics:**
  - **15:00 Countdown Timer** (plus untimed **Practice / Stopwatch Mode** and single-continent or **Practice Missed** modes).
  - **Auto-Accept Input:** Answers are accepted immediately as you type — no Enter key required.
  - **Smart Aliases & Normalization:** Accents, punctuation, and articles (`the`, `and`, `&`) are optional. Supports standard abbreviations (`USA`, `UK`, `UAE`, `DRC`, `CAR`, `PRC`, `PNG`, `DPRK`, `FYROM`, `Czechia` / `Czech Republic`, `Türkiye` / `Turkey`, `Côte d'Ivoire` / `Ivory Coast`, `Cabo Verde` / `Cape Verde`, `Eswatini` / `Swaziland`, `Myanmar` / `Burma`, `Timor-Leste` / `East Timor`, `Vatican` / `Holy See`, etc.).
- **Interactive Vector World Map (Natural Earth 50m):**
  - Smooth scroll-wheel zoom, drag-to-pan, and 1-click region camera presets (`World`, `Europe`, `Asia`, `Africa`, `N. America`, `Caribbean`, `S. America`, `Oceania`).
  - Toggleable **Answer Labels**, **Answer Locations (`?` pins)**, and **Follow Guesses** auto-pan.
  - Dedicated microstate & small-island nodes so tiny nations remain clearly visible at full-world zoom.
- **Dark & Light Themes:** Cartographic dark theme by default with a 1-click theme switcher and persistent local stats.

## Running Locally

No build step is required. Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.
