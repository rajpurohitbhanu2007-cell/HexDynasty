# HexDynasty

A grand strategy prototype combining a **Civilization-style hexagonal grid** (tile properties, buildings, adjacency bonuses) with **Crusader Kings 3-style dynastic gameplay** (characters, houses, bloodlines, traits, governments, succession, and politics).

## Current Milestone: v0.10 — Procedural Ruler Portraits & Full UI Polish

Built with **Vite + React + TypeScript + HTML5 Canvas** with a headless simulation core in `src/game/`.

### Features
- **Procedural SVG Ruler Portraits (`src/components/RulerPortrait.tsx`)**: Deterministic FNV-1a portraits driven purely by existing Character/Dynasty/House/Title fields (`gender`, `age` aging, deceased sepia memorial + closed eyes, `governmentTag` × `Title.tier` headgear and mantles, dominant attribute visual cues, and `brave`/`greedy`/`genius`/`zealous` trait accents), with collision-free React `useId()` SVG IDs. Mounted across Character Sheet, member list, `FamilyTreeView` SVG nodes, Diplomacy, Ledger, Tile Inspector, and Event Modal.
- **Design System & HUD Polish (`src/index.css`, `src/components/TopBar.tsx`, `src/components/ChronicleDrawer.tsx`, `src/components/HexCanvas.tsx`)**: Standardized semantic tokens and reusable `.pill` / `.btn--*` / `.stat-bar` classes; split `TopBar` into a clean `48px` primary bar plus a contextual `36px` Map Sub-Bar with collapsible Brush and Inspector docks; grouped `DynastyPanel` government/modifier/alert strips; moved Chronicle filter chips into an expanded drawer strip; and replaced the permanent lower-left canvas hint with a compact `?` shortcut toggle.
- **Permanent Regression Gate (`npm run test:soak`, `scripts/soak.ts`)**: Runs deterministic 100y/200y seed reproducibility checks, `validateRuleset()`, `firedEventIds` dead-ruler sweeping (never evicting `dyn:*` bloodline milestones), memory salience pruning, story-arc orphan cleanup, BFS cluster checks, conditional modifier assertions, and Schema v6 save checks.
- **Political Memory & Story Arcs (`src/game/memory.ts`, `src/game/storyArcs.ts`)**: Structured favors, snubs, betrayals, war outcomes, and marriages (`salience: 1..3`, `opinionHint` kept strictly for weighting/UI so opinion never double-counts) driving bounded multi-beat arcs (*Border Vendetta*, *Shadow Over the Throne*, *Lean Harvests*) with orphan cleanup and memory-reactive events.
- **Paradox-Style Map Modes & Cluster Labels (`src/render/hexRenderer.ts`, `src/components/TopBar.tsx`, `src/components/HexCanvas.tsx`)**: **`Terrain` | `Diplomatic` | `Government` | `Yield` | `Threat`** modes with legends, dashed coalition rings in Threat mode, and dynamic serif Dynasty labels anchored to each realm's **largest contiguous hex cluster** (BFS).
- **Live Modifier & Ephemeral Turn Audit UI (`src/components/DynastyPanel.tsx`, `src/components/ChronicleDrawer.tsx`)**: Shows active (`✓`) vs. unmet (`○`) conditional modifiers with exact requirements, plus a **`Last Turn`** tab in the Chronicle Drawer displaying ephemeral in-memory `TurnChange[]` (accumulating all 5 years on `+5Y`, never persisted to saves).
- **Deterministic RNG & Turn Audit (`src/game/turnChanges.ts`, `src/game/turnManager.ts`)**: Injectable `createSeededRng(seed)` (100% reproducible runs!), centralized `resolveBelligerentSides` shared by previews & AI wars, and ephemeral in-memory `TurnChange[]` per turn.
- **Declarative Event Registry & Hex Filters (`src/game/eventRegistry.ts`)**: Wesnoth-inspired `matchOwnedHexes` location filters (river farms, mountain mines, ports) with weighted templates and scoped `onceScope: 'dynasty' | 'ruler'` milestones (`firedEventIds` capped at 200 keys, Schema v6 safe).
- **Conditional Modifier Gates (`src/game/modifiers.ts`, `src/game/ruleset.ts`)**: OpenRA-inspired `when` conditions (`hasAlly`, `minThreat`, `ownsStructure`, `ownsRiverHex`) making *Fortress Builders*, *Harbor Guilds*, *Silver Tongues*, and *Monastic Order* react live to map and alliance state.
- **Phased Turn Pipeline (`src/game/turnManager.ts`)**: Explicit 6-phase macro-first annual turn runner (`age_and_repair` → `economy` → `demographics` → `intrigue` → `ai_and_factions` → `events_and_finalize`) returning structured `PhaseStats`, completely decoupled from React/Canvas.
- **Layered Tile Features (`feature?: 'none' | 'woods' | 'wetland'`)**: Non-breaking optional tile layer (e.g., *Wooded Hills* adding `+1 Prod, +1 Defense`) evaluated via `DEFAULT_RULESET` and rendered cleanly on Canvas while staying 100% compatible with Schema v6 saves.
- **Unified Read-Only Ruleset (`src/game/ruleset.ts`)**: Single registry aggregating terrains, features, resources, structures (with typed modifier rules), traits, **governments** (with active modifiers & map colors), and **bloodline legacies** (with active modifiers), validated by `validateRuleset()`. Never serialized into save files.
- **Typed Modifier Engine — "Lite Uniques" (`src/game/modifiers.ts`)**: Strongly typed discriminated unions (`yield_if_river`, `yield_on_resource`, `yield_on_terrain`, `yield_per_adjacent`, `yield_if_adjacent`, `stat_bonus`, `realm_pct`) indexed via `ModifierIndex`. Replaces hardcoded structure adjacency `if` blocks in `computeTileYields` (proven 352/352 hex yield parity!) and activates Government & Legacy modifiers in the economy tick.
- **Hex Grid, Capital Crests & Map Modes (`src/render/hexRenderer.ts`, `src/components/HexCanvas.tsx`)**: Pointy-top axial grid, procedural continents, rivers, adjacency yields, **capital/castle crest shields on Canvas**, outer realm borders, active claim diamonds, and **`Terrain` | `Diplomatic` | `Government`** map modes with live legend.
- **Autonomous AI Turns, Threat & Coalitions (`src/game/ai.ts`)**: Non-player dynasties spend gold/prestige annually on claims, marriages, sway plots, and border wars against each other and the player. High aggressive expansion (`Threat ≥ 35`) pulls neighbors into **Defensive Coalitions** that reinforce defenders in war.
- **Succession Factions, Cadet Branches & Counter-Espionage (`src/game/dynastyData.ts`, `src/game/simulation.ts`)**:
  - **Cadet Branch** button on Character Sheets + **Faction Crisis Event Cards** forcing a choice between conceding autonomy, buying loyalty, or fighting a **Civil War**.
  - **Counter-espionage** uses target Intrigue against incoming assassination plots; discovered/failed plots leave persistent **Blood Grudges** (`-40` Opinion).
- **Tile Inspector Diplomatic Badges (`src/components/TileInspector.tsx`)**: Displays Opinion, Threat, Coalition, Claim, and Grudge badges right on any inspected hex.
- **Realm Ledger & Victory Tracker (`src/components/LedgerPanel.tsx`)**: Tracks **Land Share %**, **Renown Milestones** (`Obscure` → `Legendary`), **Victory/Hegemony progress**, **Defensive Coalitions**, **Blood Grudges**, **Active Factions**, and **Extinct Houses**.
- **Schema-Versioned Saves (`src/game/saveManager.ts`, `src/game/mapStore.ts`)**: Explicit `schemaVersion: 6` on JSON export/import and 3 named `localStorage` save slots with safe migration for older v1–v5 maps.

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
