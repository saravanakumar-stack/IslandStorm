# IslandStorm

A 3-level tropical survival and hurricane defense HTML5 Canvas game built with zero external runtime dependencies.

## Playable Levels
1. **Level 1 – Island Survival (Easy)**: Guided tutorial, collect Wood, Stones, Food, and Water, build a Basic Shelter, and survive a passing squall.
2. **Level 2 – Storm Approaching (Medium)**: Stronger winds, heavy rain, shelter damage, falling debris, mud puddles, Reinforced Shelter, Wooden Barricades, and Sea Breakwater construction.
3. **Level 3 – Ultimate Hurricane (Hard)**: Scarce resources, extreme hurricane winds, lightning strikes, rising floodwater, surging ocean waves, full defensive network, and an Epic Victory Sequence.

## Controls
- **Move**: `W A S D`, Arrow Keys, or **Mobile Touch Joystick / D-Pad**
- **Gather Resource**: Hold `Space` / `F`, hold the **Gather** touch/HUD button, or tap & hold near a node
- **Eat / Drink**: `Q` / `F6` (Eat Food) · `E` / `F7` (Drink Water)
- **Craft / Build Function Keys**: `1` / `F1` Basic or Reinforce Shelter · `2` / `F2` Wooden Barricade · `3` / `F3` Sea Breakwater · `4` / `F4` Lightning Rod
- **Repair**: `R` / `F5` (uses 1 Wood to restore structure durability)
- **Pause**: `P` / `F8` / `Escape` · Toggle desktop touch overlay with `🎮 Touch`

## Local Development & Testing
```bash
# Run local static server (http://127.0.0.1:4173)
npm start

# Run automated test suite
npm test

# Build clean static production bundle into dist/
npm run build
```

## Static Deployment (Vercel & Netlify)
- **Vercel**: `vercel.json` configures a pure static build (`"framework": null`, `"buildCommand": "npm run build"`, `"outputDirectory": "dist"`), and `.vercelignore` excludes `server.js` so Vercel serves `dist/index.html` statically rather than invoking a Node serverless function.
- **Netlify**: `netlify.toml` is configured to run `npm run build` and publish `dist/`.

Both providers publish only `index.html`, `styles.css`, and `src/` with relative asset paths.
