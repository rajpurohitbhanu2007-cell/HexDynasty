import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChronicleDrawer } from './components/ChronicleDrawer';
import { DiplomacyPanel } from './components/DiplomacyPanel';
import { DynastyPanel } from './components/DynastyPanel';
import { EventModal } from './components/EventModal';
import { HexCanvas } from './components/HexCanvas';
import { LedgerPanel } from './components/LedgerPanel';
import { SaveLoadModal } from './components/SaveLoadModal';
import { TileInspector } from './components/TileInspector';
import { ToolPalette } from './components/ToolPalette';
import { TopBar, type WorkspaceView } from './components/TopBar';
import { TERRAIN_MAP } from './game/catalog';
import {
  applyEventChoice,
  arrangeMarriage,
  cancelScheme,
  declareBorderWar,
  fabricateClaim,
  startScheme,
} from './game/diplomacy';
import { foundCadetBranch, pickHeirId, syncHeldHexKeys } from './game/dynastyData';
import {
  HEX_SIZE,
  axialToPixel,
  getHexesInRadius,
  getNeighborCoord,
  getOppositeDirection,
  hexKey,
} from './game/hexMath';
import { generateHexMap } from './game/mapGen';
import {
  cloneMap,
  deserializeMap,
  getMapStats,
  serializeMap,
} from './game/mapStore';
import { runYearTurn } from './game/turnManager';
import type { TurnChange } from './game/turnChanges';
import type {
  ActiveEventCard,
  CameraState,
  Character,
  EditorTool,
  EventChoice,
  Gender,
  HexKey,
  HexMapData,
  HexTile,
  MapMode,
  OverlayState,
  PaintLayer,
  ResourceType,
  SchemeType,
  StructureType,
  SuccessionLaw,
  TerrainType,
} from './game/types';

const STORAGE_KEY = 'hexdynasty_editor_map_v1';
const MAX_HISTORY = 40;

function computeMapCenter(map: HexMapData): CameraState {
  const tiles = Object.values(map.tiles);
  if (tiles.length === 0) return { x: 0, y: 0, zoom: 1 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    const p = axialToPixel(t.q, t.r, HEX_SIZE);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanX = maxX - minX + HEX_SIZE * 4;
  const spanY = maxY - minY + HEX_SIZE * 4;
  const zoom = Math.min(1.05, Math.max(0.45, Math.min(900 / spanX, 620 / spanY)));
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    zoom,
  };
}

function loadInitialMap(): HexMapData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const res = deserializeMap(saved);
      if (res.ok && Object.keys(res.data.tiles).length > 0) {
        return res.data;
      }
    }
  } catch {
    // Ignore storage errors and fall back to procedural map
  }
  return generateHexMap(22, 16, 4207);
}

export default function App() {
  const [map, setMap] = useState<HexMapData>(loadInitialMap);
  const [history, setHistory] = useState<{ past: HexMapData[]; future: HexMapData[] }>({
    past: [],
    future: [],
  });

  const [camera, setCamera] = useState<CameraState>(() => computeMapCenter(map));
  const [viewMode, setViewMode] = useState<WorkspaceView>('map');
  const [mapMode, setMapMode] = useState<MapMode>('terrain');
  const [leftDockOpen, setLeftDockOpen] = useState(true);
  const [rightDockOpen, setRightDockOpen] = useState(true);
  const [selectedDynastyId, setSelectedDynastyId] = useState<string>(
    () => Object.keys(map.dynasties)[0] ?? '',
  );
  const [selectedCharId, setSelectedCharId] = useState<string | null>(() => {
    const firstDyn = Object.values(map.dynasties)[0];
    if (!firstDyn) return null;
    return (
      Object.values(map.characters).find((c) => c.dynastyId === firstDyn.id && c.alive && c.primaryTitleId)?.id ??
      Object.values(map.characters).find((c) => c.dynastyId === firstDyn.id)?.id ??
      null
    );
  });
  const [selectedKey, setSelectedKey] = useState<HexKey | null>(null);
  const [hoverKey, setHoverKey] = useState<HexKey | null>(null);
  const [hoverEdge, setHoverEdge] = useState<number | null>(null);

  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [paintLayer, setPaintLayer] = useState<PaintLayer>('terrain');
  const [brushRadius, setBrushRadius] = useState<number>(0);

  const [selectedTerrain, setSelectedTerrain] = useState<TerrainType>('grassland');
  const [selectedResource, setSelectedResource] = useState<ResourceType>('wheat');
  const [selectedStructure, setSelectedStructure] = useState<StructureType>('castle');
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>('house_valen');

  const [overlays, setOverlays] = useState<OverlayState>({
    grid: true,
    coords: false,
    yields: true,
    borders: true,
    ownerTint: true,
    structures: true,
    resources: true,
    rivers: true,
  });

  const [newMapModalOpen, setNewMapModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [activeEvent, setActiveEvent] = useState<ActiveEventCard | null>(null);
  const [genSize, setGenSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [genSeed, setGenSeed] = useState<string>('1066');
  const [chronicleOpen, setChronicleOpen] = useState<boolean>(false);
  /** Strictly in-memory ephemeral audit trail for latest Next Year / +5Y batch */
  const [lastTurnChanges, setLastTurnChanges] = useState<TurnChange[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const mapRef = useRef(map);
  mapRef.current = map;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Persist to localStorage (debounced)
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, serializeMap(map));
      } catch {
        // Ignore quota errors
      }
    }, 500);
    return () => window.clearTimeout(id);
  }, [map]);

  const pushSnapshot = useCallback(() => {
    const snap = cloneMap(mapRef.current);
    setHistory((h) => ({
      past: [...h.past.slice(-(MAX_HISTORY - 1)), snap],
      future: [],
    }));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const prev = h.past[h.past.length - 1];
      const currentSnap = cloneMap(mapRef.current);
      setMap(prev);
      return {
        past: h.past.slice(0, -1),
        future: [currentSnap, ...h.future.slice(0, MAX_HISTORY - 1)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      const currentSnap = cloneMap(mapRef.current);
      setMap(next);
      return {
        past: [...h.past.slice(-(MAX_HISTORY - 1)), currentSnap],
        future: h.future.slice(1),
      };
    });
  }, []);

  const handleRecenter = useCallback(() => {
    setCamera(computeMapCenter(mapRef.current));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'v':
          setActiveTool('select');
          break;
        case 'b':
          setActiveTool('paint');
          break;
        case 'e':
          setActiveTool('erase');
          break;
        case 'i':
          setActiveTool('eyedropper');
          break;
        case 'r':
          setActiveTool('river');
          break;
        case 'f':
          handleRecenter();
          break;
        case 'w':
        case 'arrowup':
          setCamera((c) => ({ ...c, y: c.y - 48 / c.zoom }));
          break;
        case 's':
        case 'arrowdown':
          setCamera((c) => ({ ...c, y: c.y + 48 / c.zoom }));
          break;
        case 'a':
        case 'arrowleft':
          setCamera((c) => ({ ...c, x: c.x - 48 / c.zoom }));
          break;
        case 'd':
        case 'arrowright':
          setCamera((c) => ({ ...c, x: c.x + 48 / c.zoom }));
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleRecenter]);

  const applyPaintAt = useCallback(
    (key: HexKey) => {
      setMap((prev) => {
        const origin = prev.tiles[key];
        if (!origin) return prev;
        const targets = getHexesInRadius(origin.q, origin.r, brushRadius);
        const nextTiles = { ...prev.tiles };
        let changed = false;

        for (const coord of targets) {
          const tk = hexKey(coord.q, coord.r);
          const tile = nextTiles[tk];
          if (!tile) continue;

          if (paintLayer === 'terrain') {
            if (tile.terrain !== selectedTerrain) {
              const def = TERRAIN_MAP[selectedTerrain];
              nextTiles[tk] = {
                ...tile,
                terrain: selectedTerrain,
                elevation: def.baseElevation,
                fertility: def.baseFertility,
                wealth: def.baseWealth,
              };
              changed = true;
            }
          } else if (paintLayer === 'resource') {
            if (tile.resource !== selectedResource) {
              nextTiles[tk] = { ...tile, resource: selectedResource };
              changed = true;
            }
          } else if (paintLayer === 'structure') {
            if (tile.structure !== selectedStructure) {
              nextTiles[tk] = { ...tile, structure: selectedStructure };
              changed = true;
            }
          } else if (paintLayer === 'owner') {
            if (tile.ownerId !== selectedOwnerId) {
              nextTiles[tk] = { ...tile, ownerId: selectedOwnerId };
              changed = true;
            }
          }
        }

        if (!changed) return prev;

        if (paintLayer === 'owner') {
          const nextTitles = { ...prev.titles };
          for (const [tid, title] of Object.entries(nextTitles)) {
            const ownerForTitle = prev.owners.find((o) => o.primaryTitleId === tid);
            if (!ownerForTitle) continue;
            const heldKeys = Object.values(nextTiles)
              .filter((t) => t.ownerId === ownerForTitle.id)
              .map((t) => t.key);
            nextTitles[tid] = { ...title, hexKeys: heldKeys };
          }
          // Also keep county titles under those owners aligned if painted
          for (const [tid, title] of Object.entries(nextTitles)) {
            if (title.tier !== 'county') continue;
            const parent = title.parentTitleId ? nextTitles[title.parentTitleId] : null;
            const grand = parent?.parentTitleId ? nextTitles[parent.parentTitleId] : null;
            const ownerForRealm = prev.owners.find(
              (o) => o.primaryTitleId === grand?.id || o.primaryTitleId === parent?.id,
            );
            if (!ownerForRealm) continue;
            nextTitles[tid] = {
              ...title,
              hexKeys: Object.values(nextTiles)
                .filter((t) => t.ownerId === ownerForRealm.id)
                .map((t) => t.key),
            };
          }
          return syncHeldHexKeys({ ...prev, tiles: nextTiles, titles: nextTitles });
        }

        return { ...prev, tiles: nextTiles };
      });
    },
    [brushRadius, paintLayer, selectedTerrain, selectedResource, selectedStructure, selectedOwnerId],
  );

  const applyEraseAt = useCallback(
    (key: HexKey) => {
      setMap((prev) => {
        const origin = prev.tiles[key];
        if (!origin) return prev;
        const targets = getHexesInRadius(origin.q, origin.r, brushRadius);
        const nextTiles = { ...prev.tiles };
        let changed = false;

        for (const coord of targets) {
          const tk = hexKey(coord.q, coord.r);
          const tile = nextTiles[tk];
          if (!tile) continue;

          if (paintLayer === 'structure' && tile.structure !== 'none') {
            nextTiles[tk] = { ...tile, structure: 'none' };
            changed = true;
          } else if (paintLayer === 'resource' && tile.resource !== 'none') {
            nextTiles[tk] = { ...tile, resource: 'none' };
            changed = true;
          } else if (paintLayer === 'owner' && tile.ownerId !== null) {
            nextTiles[tk] = { ...tile, ownerId: null };
            changed = true;
          } else if (paintLayer === 'terrain' && (tile.terrain !== 'deep_water' || tile.structure !== 'none' || tile.resource !== 'none')) {
            nextTiles[tk] = {
              ...tile,
              terrain: 'deep_water',
              resource: 'none',
              structure: 'none',
              ownerId: null,
              riverEdges: [],
              elevation: 5,
              fertility: 0,
            };
            changed = true;
          }
        }

        return changed ? { ...prev, tiles: nextTiles } : prev;
      });
    },
    [brushRadius, paintLayer],
  );

  const handleEyedropAt = useCallback(
    (key: HexKey) => {
      const tile = mapRef.current.tiles[key];
      if (!tile) return;
      if (paintLayer === 'terrain') setSelectedTerrain(tile.terrain);
      else if (paintLayer === 'resource') setSelectedResource(tile.resource);
      else if (paintLayer === 'structure') setSelectedStructure(tile.structure);
      else if (paintLayer === 'owner') setSelectedOwnerId(tile.ownerId);
      setActiveTool('paint');
      showToast(`Picked ${paintLayer} from (${tile.q}, ${tile.r})`);
    },
    [paintLayer, showToast],
  );

  const handleToggleRiverEdge = useCallback((key: HexKey, edge: number) => {
    setMap((prev) => {
      const tile = prev.tiles[key];
      if (!tile) return prev;
      const hasEdge = tile.riverEdges.includes(edge);
      const nextEdges = hasEdge
        ? tile.riverEdges.filter((e) => e !== edge)
        : [...tile.riverEdges, edge].sort((a, b) => a - b);

      const nextTiles = {
        ...prev.tiles,
        [key]: { ...tile, riverEdges: nextEdges },
      };

      // Mirror river edge on the adjacent hex so borders stay coherent
      const nc = getNeighborCoord(tile.q, tile.r, edge);
      const nk = hexKey(nc.q, nc.r);
      const neighbor = nextTiles[nk];
      if (neighbor) {
        const opp = getOppositeDirection(edge);
        const nEdges = hasEdge
          ? neighbor.riverEdges.filter((e) => e !== opp)
          : neighbor.riverEdges.includes(opp)
            ? neighbor.riverEdges
            : [...neighbor.riverEdges, opp].sort((a, b) => a - b);
        nextTiles[nk] = { ...neighbor, riverEdges: nEdges };
      }

      return { ...prev, tiles: nextTiles };
    });
  }, []);

  const syncOwnerTitles = useCallback(
    (prev: HexMapData, nextTiles: Record<HexKey, HexTile>): HexMapData => {
      const nextTitles = { ...prev.titles };
      const allNextTiles = Object.values(nextTiles);
      for (const [tid, title] of Object.entries(nextTitles)) {
        const ownerForTitle = prev.owners.find((o) => o.primaryTitleId === tid);
        if (!ownerForTitle) continue;
        nextTitles[tid] = {
          ...title,
          hexKeys: allNextTiles.filter((t) => t.ownerId === ownerForTitle.id).map((t) => t.key),
        };
      }
      for (const [tid, title] of Object.entries(nextTitles)) {
        if (title.tier !== 'county') continue;
        const parent = title.parentTitleId ? nextTitles[title.parentTitleId] : null;
        const grand = parent?.parentTitleId ? nextTitles[parent.parentTitleId] : null;
        const ownerForRealm = prev.owners.find(
          (o) => o.primaryTitleId === grand?.id || o.primaryTitleId === parent?.id,
        );
        if (!ownerForRealm) continue;
        nextTitles[tid] = {
          ...title,
          hexKeys: allNextTiles.filter((t) => t.ownerId === ownerForRealm.id).map((t) => t.key),
        };
      }
      return syncHeldHexKeys({ ...prev, tiles: nextTiles, titles: nextTitles });
    },
    [],
  );

  const handleUpdateTile = useCallback(
    (key: HexKey, patch: Partial<HexTile>) => {
      pushSnapshot();
      setMap((prev) => {
        const tile = prev.tiles[key];
        if (!tile) return prev;
        const nextTiles = {
          ...prev.tiles,
          [key]: { ...tile, ...patch },
        };
        if ('ownerId' in patch) {
          return syncOwnerTitles(prev, nextTiles);
        }
        return { ...prev, tiles: nextTiles };
      });
    },
    [pushSnapshot, syncOwnerTitles],
  );

  const handleOpenCharacter = useCallback((charId: string) => {
    const char = mapRef.current.characters[charId];
    if (!char) return;
    setSelectedDynastyId(char.dynastyId);
    setSelectedCharId(char.id);
    setViewMode('dynasty');
  }, []);

  const handleFocusHex = useCallback((key: HexKey) => {
    const tile = mapRef.current.tiles[key];
    if (!tile) return;
    const p = axialToPixel(tile.q, tile.r, HEX_SIZE);
    setSelectedKey(key);
    setCamera({ x: p.x, y: p.y, zoom: 1.15 });
    setViewMode('map');
  }, []);

  const handleFocusHexGroup = useCallback((keys: HexKey[]) => {
    const tiles = keys.map((k) => mapRef.current.tiles[k]).filter((t): t is HexTile => Boolean(t));
    if (tiles.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const t of tiles) {
      const p = axialToPixel(t.q, t.r, HEX_SIZE);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = maxX - minX + HEX_SIZE * 5;
    const spanY = maxY - minY + HEX_SIZE * 5;
    const zoom = Math.min(1.4, Math.max(0.55, Math.min(820 / spanX, 540 / spanY)));
    setSelectedKey(tiles[0].key);
    setCamera({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom });
    setViewMode('map');
  }, []);

  const handleToggleAlive = useCallback(
    (charId: string) => {
      pushSnapshot();
      setMap((prev) => {
        const char = prev.characters[charId];
        if (!char) return prev;
        const nextAlive = !char.alive;
        const nextChars = {
          ...prev.characters,
          [charId]: {
            ...char,
            alive: nextAlive,
            deathYear: nextAlive ? null : prev.settings.currentYear,
          },
        };
        const nextTitles = { ...prev.titles };

        // On death, run simple heir preview transfer so title & land stay visibly connected
        if (!nextAlive) {
          for (const [tid, title] of Object.entries(nextTitles)) {
            if (title.holderId === charId) {
              const successorId =
                (title.heirId && nextChars[title.heirId]?.alive ? title.heirId : null) ??
                pickHeirId(nextChars[charId], nextChars);
              if (successorId && nextChars[successorId]) {
                nextTitles[tid] = {
                  ...title,
                  holderId: successorId,
                  heirId: pickHeirId(nextChars[successorId], nextChars),
                };
                if (!nextChars[successorId].primaryTitleId) {
                  nextChars[successorId] = {
                    ...nextChars[successorId],
                    primaryTitleId: tid,
                  };
                }
              }
            }
          }
        }

        // When reviving a character into a vacant dynasty, restore their vacant titles
        if (nextAlive) {
          const ownerIds = new Set(
            prev.owners.filter((o) => o.dynastyId === char.dynastyId).map((o) => o.id),
          );
          for (const [tid, title] of Object.entries(nextTitles)) {
            const belongs =
              tid.includes(`_${char.dynastyId.replace(/^dyn_/, '')}_`) ||
              (title.hexKeys.length > 0 && ownerIds.has(prev.tiles[title.hexKeys[0]]?.ownerId ?? ''));
            if (belongs && (!title.holderId || !nextChars[title.holderId]?.alive)) {
              nextTitles[tid] = {
                ...title,
                holderId: charId,
                heirId: pickHeirId(nextChars[charId], nextChars),
              };
              if (!nextChars[charId].primaryTitleId) {
                nextChars[charId] = { ...nextChars[charId], primaryTitleId: tid };
              }
            }
          }
        }

        return syncHeldHexKeys({ ...prev, characters: nextChars, titles: nextTitles });
      });
    },
    [pushSnapshot],
  );

  const handleAddChild = useCallback(
    (parentId: string, name: string, gender: Gender) => {
      pushSnapshot();
      setMap((prev) => {
        const parent = prev.characters[parentId];
        if (!parent) return prev;
        const id = `chr_${Date.now()}_${Math.floor(Math.random() * 999)}`;
        const spouseId = parent.spouseIds[0] ?? null;
        const fatherId = parent.gender === 'male' ? parent.id : spouseId;
        const motherId = parent.gender === 'female' ? parent.id : spouseId;

        const child: Character = {
          id,
          name,
          age: 0,
          birthYear: prev.settings.currentYear,
          deathYear: null,
          gender,
          alive: true,
          dynastyId: parent.dynastyId,
          houseId: parent.houseId,
          fatherId,
          motherId,
          spouseIds: [],
          childIds: [],
          attributes: { martial: 5, stewardship: 5, intrigue: 5, diplomacy: 5, learning: 5 },
          traitIds: [],
          primaryTitleId: null,
          heldHexKeys: [],
          prestige: 10,
          piety: 5,
          notes: `Born in ${prev.settings.currentYear}.`,
        };

        const nextChars: Record<string, Character> = {
          ...prev.characters,
          [id]: child,
          [parent.id]: { ...parent, childIds: [...parent.childIds, id] },
        };
        if (spouseId && nextChars[spouseId]) {
          nextChars[spouseId] = {
            ...nextChars[spouseId],
            childIds: [...nextChars[spouseId].childIds, id],
          };
        }

        const nextTitles = { ...prev.titles };
        for (const [tid, t] of Object.entries(nextTitles)) {
          if (t.holderId === parent.id && !t.heirId) {
            nextTitles[tid] = { ...t, heirId: id };
          }
        }

        return { ...prev, characters: nextChars, titles: nextTitles };
      });
      showToast(`Added child ${name}`);
    },
    [pushSnapshot, showToast],
  );

  const handleAddSpouse = useCallback(
    (charId: string, name: string, gender: Gender) => {
      pushSnapshot();
      setMap((prev) => {
        const char = prev.characters[charId];
        if (!char) return prev;
        const id = `chr_${Date.now()}_${Math.floor(Math.random() * 999)}`;
        const age = Math.max(18, char.age - 2);
        const spouse: Character = {
          id,
          name,
          age,
          birthYear: prev.settings.currentYear - age,
          deathYear: null,
          gender,
          alive: true,
          dynastyId: char.dynastyId,
          houseId: char.houseId,
          fatherId: null,
          motherId: null,
          spouseIds: [char.id],
          childIds: [],
          attributes: { martial: 9, stewardship: 11, intrigue: 10, diplomacy: 12, learning: 10 },
          traitIds: ['gregarious'],
          primaryTitleId: null,
          heldHexKeys: [],
          prestige: 60,
          piety: 40,
          notes: `Married to ${char.name}.`,
        };

        return {
          ...prev,
          characters: {
            ...prev.characters,
            [id]: spouse,
            [char.id]: { ...char, spouseIds: [...char.spouseIds, id] },
          },
        };
      });
      showToast(`Married ${name}`);
    },
    [pushSnapshot, showToast],
  );

  const handleAdvanceYear = useCallback(
    (years = 1) => {
      if (activeEvent) {
        showToast('Resolve the active event card first!');
        return;
      }
      pushSnapshot();
      let working = mapRef.current;
      let lastSummary = '';
      let triggered: ActiveEventCard | null = null;
      const combinedChanges: TurnChange[] = [];
      for (let i = 0; i < years; i++) {
        const res = runYearTurn(working, selectedDynastyId);
        working = res.nextMap;
        lastSummary = res.summary;
        combinedChanges.push(...res.changes);
        if (res.triggeredEvent && !triggered) {
          triggered = res.triggeredEvent;
          // Pause multi-year simulation on interactive choice event
          if (years > 1) {
            setMap(working);
            setLastTurnChanges(combinedChanges);
            setActiveEvent(triggered);
            showToast(`Event in Year ${working.settings.currentYear}: ${triggered.title}`);
            return;
          }
        }
      }
      setMap(working);
      setLastTurnChanges(combinedChanges);
      if (triggered) {
        setActiveEvent(triggered);
      }
      showToast(years > 1 ? `Advanced +${years} years · ${lastSummary}` : lastSummary);
    },
    [activeEvent, pushSnapshot, selectedDynastyId, showToast],
  );

  const handleEventChoice = useCallback(
    (choice: EventChoice) => {
      if (!activeEvent) return;
      pushSnapshot();
      setMap((prev) => applyEventChoice(prev, activeEvent, choice));
      setActiveEvent(null);
      showToast(choice.outcomeText);
    },
    [activeEvent, pushSnapshot, showToast],
  );

  const handleArrangeMarriage = useCallback(
    (charAId: string, charBId: string) => {
      const res = arrangeMarriage(mapRef.current, charAId, charBId);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      pushSnapshot();
      setMap(res.nextMap);
      showToast(res.message);
    },
    [pushSnapshot, showToast],
  );

  const handleFabricateClaim = useCallback(
    (claimantDynastyId: string, hexKey: HexKey) => {
      const res = fabricateClaim(mapRef.current, claimantDynastyId, hexKey);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      pushSnapshot();
      setMap(res.nextMap);
      showToast(res.message);
    },
    [pushSnapshot, showToast],
  );

  const handleDeclareWar = useCallback(
    (claimId: string) => {
      const res = declareBorderWar(mapRef.current, claimId);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      pushSnapshot();
      setMap(res.nextMap);
      showToast(res.message);
    },
    [pushSnapshot, showToast],
  );

  const handleStartScheme = useCallback(
    (type: SchemeType, ownerDynastyId: string, targetCharId: string) => {
      const res = startScheme(mapRef.current, type, ownerDynastyId, targetCharId);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      pushSnapshot();
      setMap(res.nextMap);
      showToast(res.message);
    },
    [pushSnapshot, showToast],
  );

  const handleCancelScheme = useCallback(
    (schemeId: string) => {
      pushSnapshot();
      setMap((prev) => cancelScheme(prev, schemeId));
      showToast('Scheme cancelled');
    },
    [pushSnapshot, showToast],
  );

  const handleFoundCadetBranch = useCallback(
    (founderId: string, name: string, motto: string) => {
      const res = foundCadetBranch(mapRef.current, founderId, name, motto);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      pushSnapshot();
      setMap(res.nextMap);
      showToast(`Cadet branch founded: ${res.nextMap.houses[res.houseId].name}`);
    },
    [pushSnapshot, showToast],
  );

  const handleChangeSuccessionLaw = useCallback(
    (dynastyId: string, law: SuccessionLaw) => {
      pushSnapshot();
      setMap((prev) => {
        const d = prev.dynasties[dynastyId];
        if (!d) return prev;
        return {
          ...prev,
          dynasties: {
            ...prev.dynasties,
            [dynastyId]: { ...d, successionLaw: law },
          },
        };
      });
      showToast(`Succession law set to ${law === 'partition' ? 'Partition' : 'Primogeniture'}`);
    },
    [pushSnapshot, showToast],
  );

  const handleToggleTrait = useCallback(
    (charId: string, traitId: string) => {
      pushSnapshot();
      setMap((prev) => {
        const char = prev.characters[charId];
        if (!char) return prev;
        const has = char.traitIds.includes(traitId);
        const nextTraits = has
          ? char.traitIds.filter((t) => t !== traitId)
          : [...char.traitIds, traitId];
        return {
          ...prev,
          characters: {
            ...prev.characters,
            [charId]: { ...char, traitIds: nextTraits },
          },
        };
      });
    },
    [pushSnapshot],
  );

  const handleGenerateMap = () => {
    const dims =
      genSize === 'small'
        ? { w: 16, h: 12 }
        : genSize === 'large'
          ? { w: 34, h: 24 }
          : { w: 22, h: 16 };
    const parsedSeed = Number(genSeed);
    const seed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? Math.floor(parsedSeed) : Math.floor(Math.random() * 999999);
    const generated = generateHexMap(dims.w, dims.h, seed);
    pushSnapshot();
    setMap(generated);
    setSelectedKey(null);
    setSelectedDynastyId(Object.keys(generated.dynasties)[0] ?? '');
    setSelectedCharId(Object.values(generated.characters).find((c) => c.alive && c.primaryTitleId)?.id ?? null);
    setCamera(computeMapCenter(generated));
    setNewMapModalOpen(false);
    showToast(`Generated ${dims.w}×${dims.h} realm (seed ${seed})`);
  };

  const handleExportJson = () => {
    const blob = new Blob([serializeMap(map)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hexdynasty-${map.settings.seed}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported map JSON');
  };

  const handleImportJson = async (file: File) => {
    const text = await file.text();
    const res = deserializeMap(text);
    if (!res.ok) {
      showToast(`Import failed: ${res.error}`);
      return;
    }
    pushSnapshot();
    setMap(res.data);
    setSelectedKey(null);
    setSelectedDynastyId(Object.keys(res.data.dynasties)[0] ?? '');
    setSelectedCharId(
      Object.values(res.data.characters).find((c) => c.alive && c.primaryTitleId)?.id ??
        Object.keys(res.data.characters)[0] ??
        null,
    );
    setCamera(computeMapCenter(res.data));
    showToast(
      res.warning
        ? `${res.warning}`
        : `Imported ${Object.keys(res.data.tiles).length} hexes (schema v${res.data.schemaVersion})`,
    );
  };

  const stats = useMemo(() => getMapStats(map), [map]);
  const hoveredTile = hoverKey ? map.tiles[hoverKey] : null;
  const activeDynasty = map.dynasties[selectedDynastyId] ?? Object.values(map.dynasties)[0] ?? null;

  return (
    <div className="app-shell-v3">
      <TopBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        mapMode={mapMode}
        onMapModeChange={setMapMode}
        currentYear={map.settings.currentYear}
        activeDynasty={activeDynasty}
        onAdvanceYear={handleAdvanceYear}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        overlays={overlays}
        onToggleOverlay={(k) => setOverlays((o) => ({ ...o, [k]: !o[k] }))}
        leftDockOpen={leftDockOpen}
        rightDockOpen={rightDockOpen}
        onToggleLeftDock={() => setLeftDockOpen((v) => !v)}
        onToggleRightDock={() => setRightDockOpen((v) => !v)}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onRecenter={handleRecenter}
        onOpenNewMap={() => {
          setGenSeed(String(Math.floor(Math.random() * 9000 + 1000)));
          setNewMapModalOpen(true);
        }}
        onOpenSaves={() => setSaveModalOpen(true)}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      {viewMode === 'map' ? (
        <main
          className={`workspace${
            !leftDockOpen && !rightDockOpen
              ? ' workspace--no-both'
              : !leftDockOpen
                ? ' workspace--no-left'
                : !rightDockOpen
                  ? ' workspace--no-right'
                  : ''
          }`}
        >
          {leftDockOpen && (
            <ToolPalette
              paintLayer={paintLayer}
              onPaintLayerChange={setPaintLayer}
              selectedTerrain={selectedTerrain}
              onTerrainChange={setSelectedTerrain}
              selectedResource={selectedResource}
              onResourceChange={setSelectedResource}
              selectedStructure={selectedStructure}
              onStructureChange={setSelectedStructure}
              selectedOwnerId={selectedOwnerId}
              onOwnerChange={setSelectedOwnerId}
              owners={map.owners}
              brushRadius={brushRadius}
              onBrushRadiusChange={setBrushRadius}
              onCollapse={() => setLeftDockOpen(false)}
              onEnsurePaintTool={() => {
                if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'river') {
                  setActiveTool('paint');
                }
              }}
            />
          )}

          <div style={{ position: 'relative', minWidth: 0, minHeight: 0 }}>
            <HexCanvas
              map={map}
              camera={camera}
              onCameraChange={setCamera}
              overlays={overlays}
              mapMode={mapMode}
              activeDynastyId={activeDynasty?.id ?? ''}
              selectedKey={selectedKey}
              hoverKey={hoverKey}
              hoverEdge={hoverEdge}
              onHoverChange={(k, edge) => {
                setHoverKey(k);
                setHoverEdge(edge);
              }}
              activeTool={activeTool}
              brushRadius={brushRadius}
              onTileSelect={setSelectedKey}
              onStrokeStart={pushSnapshot}
              onPaintAt={applyPaintAt}
              onEraseAt={applyEraseAt}
              onEyedropAt={handleEyedropAt}
              onToggleRiverEdge={handleToggleRiverEdge}
            />
            {toast && <div className="toast">{toast}</div>}
          </div>

          {rightDockOpen && (
            <TileInspector
              map={map}
              selectedKey={selectedKey}
              activeDynastyId={activeDynasty?.id ?? ''}
              onUpdateTile={handleUpdateTile}
              onToggleRiverEdge={(key, edge) => {
                pushSnapshot();
                handleToggleRiverEdge(key, edge);
              }}
              onOpenCharacter={handleOpenCharacter}
              onFabricateClaim={handleFabricateClaim}
              onDeclareWar={handleDeclareWar}
              onCollapse={() => setRightDockOpen(false)}
            />
          )}
        </main>
      ) : viewMode === 'dynasty' ? (
        <main style={{ position: 'relative', display: 'grid', minHeight: 0, overflow: 'hidden' }}>
          <DynastyPanel
            map={map}
            selectedDynastyId={selectedDynastyId}
            selectedCharId={selectedCharId}
            onSelectDynasty={(id) => {
              setSelectedDynastyId(id);
              const firstLiving = Object.values(map.characters).find(
                (c) => c.dynastyId === id && c.alive && c.primaryTitleId,
              );
              setSelectedCharId(firstLiving?.id ?? Object.values(map.characters).find((c) => c.dynastyId === id)?.id ?? null);
            }}
            onSelectChar={setSelectedCharId}
            onChangeSuccessionLaw={handleChangeSuccessionLaw}
            onFocusHex={handleFocusHex}
            onFocusOwner={handleFocusHexGroup}
            onToggleAlive={handleToggleAlive}
            onAddChild={handleAddChild}
            onAddSpouse={handleAddSpouse}
            onToggleTrait={handleToggleTrait}
            onFoundCadetBranch={handleFoundCadetBranch}
            onCloseToMap={() => setViewMode('map')}
          />
          {toast && <div className="toast">{toast}</div>}
        </main>
      ) : viewMode === 'diplomacy' ? (
        <main style={{ position: 'relative', display: 'grid', minHeight: 0, overflow: 'hidden' }}>
          <DiplomacyPanel
            map={map}
            selectedDynastyId={selectedDynastyId}
            onSelectDynasty={setSelectedDynastyId}
            onArrangeMarriage={handleArrangeMarriage}
            onFabricateClaim={handleFabricateClaim}
            onDeclareWar={handleDeclareWar}
            onStartScheme={handleStartScheme}
            onCancelScheme={handleCancelScheme}
            onFocusHex={handleFocusHex}
            onOpenCharacter={handleOpenCharacter}
          />
          {toast && <div className="toast">{toast}</div>}
        </main>
      ) : (
        <main style={{ position: 'relative', display: 'grid', minHeight: 0, overflow: 'hidden' }}>
          <LedgerPanel
            map={map}
            onSelectDynasty={(id) => {
              setSelectedDynastyId(id);
              setViewMode('dynasty');
            }}
          />
          {toast && <div className="toast">{toast}</div>}
        </main>
      )}

      <ChronicleDrawer
        entries={map.chronicle}
        lastTurnChanges={lastTurnChanges}
        open={chronicleOpen}
        onToggleOpen={() => setChronicleOpen((v) => !v)}
        onJumpCharacter={handleOpenCharacter}
        onJumpHex={handleFocusHex}
      />

      <footer className="statusbar">
        <div className="statusbar-group">
          <span>{map.settings.name}</span>
          <span>
            {map.settings.width}×{map.settings.height} ({stats.totalHexes} hexes)
          </span>
          <span>Land: {stats.landHexes}</span>
          <span>Claimed: {stats.claimedHexes}</span>
          <span>Buildings: {stats.structures}</span>
        </div>
        <div className="statusbar-group">
          <span>
            {hoveredTile
              ? `Hover (${hoveredTile.q},${hoveredTile.r}) · ${TERRAIN_MAP[hoveredTile.terrain].label}`
              : 'Hover: —'}
          </span>
          <span>Zoom: {Math.round(camera.zoom * 100)}%</span>
        </div>
      </footer>

      {saveModalOpen && (
        <SaveLoadModal
          map={map}
          onLoadMap={(loaded, msg) => {
            pushSnapshot();
            setMap(loaded);
            setSelectedKey(null);
            setSelectedDynastyId(Object.keys(loaded.dynasties)[0] ?? '');
            setSelectedCharId(
              Object.values(loaded.characters).find((c) => c.alive && c.primaryTitleId)?.id ?? null,
            );
            setCamera(computeMapCenter(loaded));
            showToast(msg);
          }}
          onExportJson={handleExportJson}
          onTriggerImport={() => {
            setSaveModalOpen(false);
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json,application/json';
            input.onchange = async () => {
              const f = input.files?.[0];
              if (f) await handleImportJson(f);
            };
            input.click();
          }}
          onClose={() => setSaveModalOpen(false)}
        />
      )}

      {activeEvent && (() => {
        const evChar = activeEvent.characterId ? map.characters[activeEvent.characterId] ?? null : null;
        const evDyn = map.dynasties[activeEvent.dynastyId] ?? null;
        const evHouse = evChar ? map.houses[evChar.houseId] ?? null : null;
        const evTitle = evChar?.primaryTitleId ? map.titles[evChar.primaryTitleId] ?? null : null;
        return (
          <EventModal
            event={activeEvent}
            dynastyName={evDyn?.name ?? 'Realm'}
            character={evChar}
            dynasty={evDyn}
            house={evHouse}
            primaryTitle={evTitle}
            onChoose={handleEventChoice}
          />
        );
      })()}

      {newMapModalOpen && (
        <div className="modal-backdrop" onClick={() => setNewMapModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Generate New Hex Map</h3>
            <div className="field">
              <div className="field-label">Map Size</div>
              <div className="size-row">
                {(['small', 'medium', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    className={`btn ${genSize === sz ? 'active' : ''}`}
                    style={{ flex: 1, justifyContent: 'center', textTransform: 'capitalize' }}
                    onClick={() => setGenSize(sz)}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <div className="field-label">Seed</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  value={genSeed}
                  onChange={(e) => setGenSeed(e.target.value)}
                />
                <button
                  className="btn"
                  onClick={() => setGenSeed(String(Math.floor(Math.random() * 999999)))}
                >
                  Random
                </button>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setNewMapModalOpen(false)}>
                Cancel
              </button>
              <button className="btn gold" onClick={handleGenerateMap}>
                Generate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
