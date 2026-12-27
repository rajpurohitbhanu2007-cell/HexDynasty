import { useRef } from 'react';
import type { Dynasty, EditorTool, MapMode, OverlayState } from '../game/types';

export type WorkspaceView = 'map' | 'dynasty' | 'diplomacy' | 'ledger';

interface TopBarProps {
  viewMode: WorkspaceView;
  onViewModeChange: (mode: WorkspaceView) => void;
  mapMode: MapMode;
  onMapModeChange: (mode: MapMode) => void;
  currentYear: number;
  activeDynasty: Dynasty | null;
  onAdvanceYear: (years: number) => void;
  activeTool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  overlays: OverlayState;
  onToggleOverlay: (key: keyof OverlayState) => void;
  leftDockOpen: boolean;
  rightDockOpen: boolean;
  onToggleLeftDock: () => void;
  onToggleRightDock: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRecenter: () => void;
  onOpenNewMap: () => void;
  onOpenSaves: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

const TOOL_ITEMS: { id: EditorTool; label: string; key: string }[] = [
  { id: 'select', label: 'Select', key: 'V' },
  { id: 'paint', label: 'Paint', key: 'B' },
  { id: 'river', label: 'River', key: 'R' },
  { id: 'eyedropper', label: 'Pick', key: 'I' },
  { id: 'erase', label: 'Erase', key: 'E' },
];

const OVERLAY_ITEMS: { id: keyof OverlayState; label: string }[] = [
  { id: 'grid', label: 'Grid' },
  { id: 'coords', label: 'Coords' },
  { id: 'yields', label: 'Yields' },
  { id: 'borders', label: 'Borders' },
  { id: 'ownerTint', label: 'Realms' },
  { id: 'structures', label: 'Buildings' },
  { id: 'resources', label: 'Resources' },
  { id: 'rivers', label: 'Rivers' },
];

export function TopBar({
  viewMode,
  onViewModeChange,
  mapMode,
  onMapModeChange,
  currentYear,
  activeDynasty,
  onAdvanceYear,
  activeTool,
  onToolChange,
  overlays,
  onToggleOverlay,
  leftDockOpen,
  rightDockOpen,
  onToggleLeftDock,
  onToggleRightDock,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRecenter,
  onOpenNewMap,
  onOpenSaves,
  onExportJson,
  onImportJson,
}: TopBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="topbar-stack">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <svg className="brand-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 2L20.5 7v10L12 22 3.5 17V7L12 2z" fill="rgba(217,177,83,0.14)" />
              <path d="M12 7l2.5 3.5L12 14l-2.5-3.5L12 7z" fill="currentColor" />
              <path d="M8.5 16h7" strokeLinecap="round" />
            </svg>
            <span className="brand-title">HexDynasty</span>
            <span className="brand-sub">v0.10</span>
          </div>

          <div className="toolbar-group" aria-label="Workspace view">
            <div className="view-switch">
              <button
                className={viewMode === 'map' ? 'active' : ''}
                onClick={() => onViewModeChange('map')}
              >
                Map
              </button>
              <button
                className={viewMode === 'dynasty' ? 'active' : ''}
                onClick={() => onViewModeChange('dynasty')}
              >
                Dynasty
              </button>
              <button
                className={viewMode === 'diplomacy' ? 'active' : ''}
                onClick={() => onViewModeChange('diplomacy')}
              >
                Diplo &amp; War
              </button>
              <button
                className={viewMode === 'ledger' ? 'active' : ''}
                onClick={() => onViewModeChange('ledger')}
              >
                Ledger
              </button>
            </div>
          </div>

          <div className="toolbar-group" aria-label="Time simulation">
            <span className="year-pill">Year {currentYear}</span>
            <button
              className="btn gold"
              onClick={() => onAdvanceYear(1)}
              title="Advance 1 year (ages, yields, births, mortality, succession)"
            >
              Next Year ▸
            </button>
            <button
              className="btn btn-sm"
              onClick={() => onAdvanceYear(5)}
              title="Simulate 5 years quickly"
            >
              +5Y
            </button>
            {activeDynasty && (
              <div className="res-strip" title={`Active dynasty: ${activeDynasty.name}`}>
                <span className="stat-gold">
                  G {activeDynasty.treasury.gold}
                  {activeDynasty.treasury.lastGoldDelta !== 0 && (
                    <small> ({activeDynasty.treasury.lastGoldDelta >= 0 ? '+' : ''}{activeDynasty.treasury.lastGoldDelta})</small>
                  )}
                </span>
                <span className="stat-food">
                  F {activeDynasty.treasury.food}
                  {activeDynasty.treasury.lastFoodDelta !== 0 && (
                    <small> ({activeDynasty.treasury.lastFoodDelta >= 0 ? '+' : ''}{activeDynasty.treasury.lastFoodDelta})</small>
                  )}
                </span>
                <span className="stat-prestige">P {activeDynasty.prestige}</span>
              </div>
            )}
          </div>
        </div>

        <div className="topbar-right">
          {viewMode !== 'map' && (
            <div className="toolbar-group" aria-label="History">
              <button className="btn btn-sm" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
                Undo
              </button>
              <button className="btn btn-sm" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)">
                Redo
              </button>
            </div>
          )}

          <div className="toolbar-group" aria-label="File actions">
            <button className="btn btn-sm" onClick={onOpenSaves} title="Save / Load Slots">
              Saves
            </button>
            <button className="btn btn-sm gold" onClick={onOpenNewMap}>
              New Map
            </button>
            <button className="btn btn-sm" onClick={onExportJson}>
              Export
            </button>
            <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              Import
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportJson(file);
                  e.target.value = '';
                }
              }}
            />
          </div>
        </div>
      </header>

      {viewMode === 'map' && (
        <nav className="map-subbar" aria-label="Map tools and overlays">
          <div className="toolbar-group" aria-label="Editor tools">
            {TOOL_ITEMS.map((t) => (
              <button
                key={t.id}
                className={`btn btn-sm ${activeTool === t.id ? 'active' : ''}`}
                onClick={() => onToolChange(t.id)}
                title={`${t.label} (${t.key})`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="toolbar-group" aria-label="History and camera">
            <button className="btn btn-sm" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
              Undo
            </button>
            <button className="btn btn-sm" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)">
              Redo
            </button>
            <button className="btn btn-sm" onClick={onRecenter} title="Center camera (F)">
              Center
            </button>
          </div>

          <div className="toolbar-group" aria-label="Map mode">
            {(['terrain', 'diplomatic', 'government', 'yield', 'threat'] as const).map((m) => (
              <button
                key={m}
                className={`overlay-chip text-cap ${mapMode === m ? 'active' : ''}`}
                onClick={() => onMapModeChange(m)}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="toolbar-group" aria-label="Overlays">
            {OVERLAY_ITEMS.map((ov) => (
              <button
                key={ov.id}
                className={`overlay-chip ${overlays[ov.id] ? 'active' : ''}`}
                onClick={() => onToggleOverlay(ov.id)}
              >
                {ov.label}
              </button>
            ))}
          </div>

          <div className="toolbar-group" style={{ marginLeft: 'auto' }} aria-label="Dock toggles">
            <button
              className={`overlay-chip ${leftDockOpen ? 'active' : ''}`}
              onClick={onToggleLeftDock}
              title="Toggle Cartographer Brush dock"
            >
              Brush
            </button>
            <button
              className={`overlay-chip ${rightDockOpen ? 'active' : ''}`}
              onClick={onToggleRightDock}
              title="Toggle Tile Inspector dock"
            >
              Inspector
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
