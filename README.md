# HexDynasty

A grand strategy prototype combining a **Civilization-style hexagonal grid** (tile properties, buildings, adjacency bonuses) with **Crusader Kings 3-style dynastic gameplay** (characters, houses, bloodlines, traits, governments, succession, and politics).

## Current Milestone: v0.4 — Diplomacy, Border Wars, Events & Save Slots

Built with **Vite + React + TypeScript + HTML5 Canvas** with a headless simulation core in `src/game/`.

### Features
- **Hex Grid & Tile Editor (`src/game/hexMath.ts`, `src/render/hexRenderer.ts`)**: Pointy-top axial grid, procedural continents, rivers, 10 terrains, 10 resources, 11 structures, adjacency yields, overlays, Undo/Redo, and brush painting.
- **Dynasties, Houses, Characters & Titles (`src/game/dynastyData.ts`)**: Full family graph links, CK3 attributes with live modifiers, traits, cadet branches, de jure title tiers, and SVG Family Tree with **Alliance Badges** on Character Sheets.
- **Annual Simulation Loop & Chronicle (`src/game/simulation.ts`, `src/components/ChronicleDrawer.tsx`)**: **Next Year** / **+5Y** ticks aging, treasury yields, chance-based births, age-based mortality, Primogeniture & Partition succession, and collapsible filterable Chronicle Drawer.
- **Diplomacy & Warfare (`src/game/diplomacy.ts`, `src/components/DiplomacyPanel.tsx`)**:
  - **Arrange Marriage & Alliances**: Opinion + prestige + diplomacy acceptance scoring, spouse linking, mutual military alliances, and live Alliance Badges.
  - **Claims & Border Wars**: Fabricate claims on enemy hexes for Gold & Prestige, declare war scaled by Martial modifiers + allied levies, resolve 3-skirmish clashes, flip hex ownership on victory, and log war/peace entries to the Chronicle.
- **Interactive Event Cards (`src/components/EventModal.tsx`)**: Choice popups every few years (peasant unrest, royal banquets, border raids, guild charters) that mutate Gold, Food, Prestige, Levies, Opinion, and Traits.
- **Save & Load Slots (`src/game/saveManager.ts`, `src/components/SaveLoadModal.tsx`)**: 3 named `localStorage` save slots alongside automatic autosave and backwards-compatible JSON Export/Import.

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
