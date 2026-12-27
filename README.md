# HexDynasty

A grand strategy prototype combining a **Civilization-style hexagonal grid** (tile properties, buildings, adjacency bonuses) with **Crusader Kings 3-style dynastic gameplay** (characters, houses, bloodlines, traits, governments, succession, and politics).

## Current Milestone: v0.1 — Hex Grid & Tile Editor

Built with **Vite + React + TypeScript + HTML5 Canvas** with a headless simulation core in `src/game/`.

### Features
- **Pointy-top axial `(q, r)` hex grid** with smooth pan, cursor-centered zoom, and hover/selection highlights
- **Procedural seeded map generator** (Small / Medium / Large, continents, biomes, rivers, resources, starter houses & holdings)
- **Rich tile properties**: terrain, elevation, fertility, wealth, development, fort level, river edges, resource, structure, owner/house, culture, faith, holding name, and notes
- **Computed yields with adjacency bonuses**: Food, Gold, Production, Levies, Prestige, and Defense
- **Editor tools**: Select/Inspect, Paint Brush (single or radius-2 ring), Eyedropper, Erase, Undo/Redo
- **Map overlays**: Grid lines, Coordinates, Yields, Realm Borders, Ownership Tint, Structure Icons
- **JSON Export / Import** and automatic `localStorage` persistence

### Roadmap
1. **v0.1 (Current):** Hex grid, tile properties, structures, adjacency yields, and tile editor
2. **v0.2:** Characters, dynasties/houses, family trees, bloodlines, and genetic/personality traits
3. **v0.3:** De jure titles, ownership binding, and succession laws (partition splitting hex clusters!)
4. **v0.4:** Data-driven governments, laws, council seats, vassals, factions, and diplomacy/intrigue
5. **v0.5:** Armies, terrain combat, AI dynasties, dynamic events, and save/load polish

## Getting Started

```bash
npm install
npm run dev
```

Build and typecheck:

```bash
npm run build
```
