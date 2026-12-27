import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HexCanvas } from './components/HexCanvas';
import { TileInspector } from './components/TileInspector';
import { ToolPalette } from './components/ToolPalette';
import { TopBar } from './components/TopBar';
import { TERRAIN_MAP } from './game/catalog';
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
import type {
  CameraState,
  EditorTool,
  HexKey,
  HexMapData,
  HexTile,
  OverlayState,
  PaintLayer,
  ResourceType,
  StructureType,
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
  const [genSize, setGenSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [genSeed, setGenSeed] = useState<string>('1066');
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

        return changed ? { ...prev, tiles: nextTiles } : prev;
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

  const handleUpdateTile = useCallback(
    (key: HexKey, patch: Partial<HexTile>) => {
      pushSnapshot();
      setMap((prev) => {
        const tile = prev.tiles[key];
        if (!tile) return prev;
        return {
          ...prev,
          tiles: {
            ...prev.tiles,
            [key]: { ...tile, ...patch },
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
    setCamera(computeMapCenter(res.data));
    showToast(`Imported ${Object.keys(res.data.tiles).length} hexes`);
  };

  const stats = useMemo(() => getMapStats(map), [map]);
  const hoveredTile = hoverKey ? map.tiles[hoverKey] : null;

  return (
    <div className="app-shell">
      <TopBar
        activeTool={activeTool}
        onToolChange={setActiveTool}
        overlays={overlays}
        onToggleOverlay={(k) => setOverlays((o) => ({ ...o, [k]: !o[k] }))}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onRecenter={handleRecenter}
        onOpenNewMap={() => {
          setGenSeed(String(Math.floor(Math.random() * 9000 + 1000)));
          setNewMapModalOpen(true);
        }}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <main className="workspace">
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
          onEnsurePaintTool={() => {
            if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'river') {
              setActiveTool('paint');
            }
          }}
        />

        <div style={{ position: 'relative', minWidth: 0, minHeight: 0 }}>
          <HexCanvas
            map={map}
            camera={camera}
            onCameraChange={setCamera}
            overlays={overlays}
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

        <TileInspector
          map={map}
          selectedKey={selectedKey}
          onUpdateTile={handleUpdateTile}
          onToggleRiverEdge={(key, edge) => {
            pushSnapshot();
            handleToggleRiverEdge(key, edge);
          }}
        />
      </main>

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
