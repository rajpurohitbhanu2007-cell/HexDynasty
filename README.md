# HexDynasty

A grand strategy prototype combining a **Civilization-style hexagonal grid** (tile properties, buildings, adjacency bonuses) with **Crusader Kings 3-style dynastic gameplay** (characters, houses, bloodlines, traits, governments, succession, and politics).

## Current Milestone: v0.3 — Playable Annual Simulation Loop & Chronicle

Built with **Vite + React + TypeScript + HTML5 Canvas** with a headless simulation core in `src/game/`.

### Features
- **Pointy-top axial `(q, r)` hex grid** with smooth pan, cursor-centered zoom, and hover/selection highlights
- **Procedural seeded map generator** (Small / Medium / Large, continents, biomes, rivers, resources, starter houses & holdings)
- **Rich tile properties**: terrain, elevation, fertility, wealth, development, fort level, river edges, resource, structure, owner/house, culture, faith, holding name, and notes
- **Computed yields with adjacency bonuses**: Food, Gold, Production, Levies, Prestige, and Defense
- **Editor tools**: Select/Inspect, Paint Brush (single or radius-2 ring), River Edge, Eyedropper, Erase, Undo/Redo
- **Dynasty, House, Character & Title Data Structures (`src/game/dynastyData.ts`)**:
  - **Dynasty**: ID, name, motto, color, founder, founded year, prestige, renown, government tag, `successionLaw` (`primogeniture` | `partition`), `treasury`, and bloodline legacies
  - **House**: Main and cadet branches linked to a Dynasty
  - **Character**: ID, name, age, gender, alive/deceased, family graph links (`fatherId`, `motherId`, `spouseIds`, `childIds`), CK3 attributes (`martial`, `stewardship`, `intrigue`, `diplomacy`, `learning`) with live realm impact calculations, traits, `primaryTitleId`, and synced `heldHexKeys`
  - **Title**: De jure hierarchy (`empire`, `kingdom`, `duchy`, `county`, `barony`) connecting holders, heirs, and hex coordinates
- **Annual Simulation Loop (`src/game/simulation.ts`)**:
  - **Next Year** / **+5Y** controls in the top bar with live Gold, Food, and Prestige pills
  - Ages all living characters, accumulates Gold/Food/Prestige/Levies from held hex yields + CK3 attribute modifiers, and gradually develops owned hexes
  - Chance-based **births** for married couples (with congenital trait inheritance), **age-based mortality**, occasional flavor realm events, and automatic **Primogeniture or Partition succession** on ruler death
- **Collapsible Chronicle / Year Log Drawer (`src/components/ChronicleDrawer.tsx`)**:
  - Starts collapsed as a headline strip; expands to browse/filter events by category (`Succession`, `Births`, `Deaths`, `Economy`, `Events`) with jump buttons straight to characters and hexes
- **Interactive Character Panel & SVG Family Tree**: Switch between **Map Editor** and **Dynasty & Tree**, browse bloodlines/houses/titles, add children/spouses, toggle traits, switch succession laws, and jump directly to held hexes on the map
- **JSON Export / Import** (auto-upgrades v0.1/v0.2 maps) and automatic `localStorage` persistence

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
