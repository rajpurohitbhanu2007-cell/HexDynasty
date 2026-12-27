import { RESOURCE_LIST, STRUCTURE_LIST, TERRAIN_LIST } from '../game/catalog';
import { HeraldicCrest } from './HeraldicCrest';
import type {
  PaintLayer,
  RealmOwner,
  ResourceType,
  StructureType,
  TerrainType,
} from '../game/types';

interface ToolPaletteProps {
  paintLayer: PaintLayer;
  onPaintLayerChange: (layer: PaintLayer) => void;
  selectedTerrain: TerrainType;
  onTerrainChange: (t: TerrainType) => void;
  selectedResource: ResourceType;
  onResourceChange: (r: ResourceType) => void;
  selectedStructure: StructureType;
  onStructureChange: (s: StructureType) => void;
  selectedOwnerId: string | null;
  onOwnerChange: (id: string | null) => void;
  owners: RealmOwner[];
  brushRadius: number;
  onBrushRadiusChange: (r: number) => void;
  onEnsurePaintTool: () => void;
  onCollapse?: () => void;
}

const LAYER_TABS: { id: PaintLayer; label: string }[] = [
  { id: 'terrain', label: 'Terrain' },
  { id: 'structure', label: 'Build' },
  { id: 'resource', label: 'Res' },
  { id: 'owner', label: 'Realm' },
];

export function ToolPalette({
  paintLayer,
  onPaintLayerChange,
  selectedTerrain,
  onTerrainChange,
  selectedResource,
  onResourceChange,
  selectedStructure,
  onStructureChange,
  selectedOwnerId,
  onOwnerChange,
  owners,
  brushRadius,
  onBrushRadiusChange,
  onEnsurePaintTool,
  onCollapse,
}: ToolPaletteProps) {
  return (
    <aside className="dock dock-left">
      <div className="dock-header">
        <span>Cartographer Brush</span>
        <div className="row row--tight">
          <span className="text-xs text-dim">{paintLayer.toUpperCase()}</span>
          {onCollapse && (
            <button className="btn btn-sm" onClick={onCollapse} title="Collapse Brush dock">
              ‹
            </button>
          )}
        </div>
      </div>

      <div className="dock-section">
        <div className="section-label">
          <span>Brush Size</span>
          <span className="field-value">
            {brushRadius === 0 ? '1 Hex' : brushRadius === 1 ? '7 Hexes' : '19 Hexes'}
          </span>
        </div>
        <div className="size-row">
          {[
            { r: 0, label: 'Single (1)' },
            { r: 1, label: 'Ring (7)' },
            { r: 2, label: 'Wide (19)' },
          ].map((opt) => (
            <button
              key={opt.r}
              className={`btn btn-sm ${brushRadius === opt.r ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onBrushRadiusChange(opt.r)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="tab-row">
        {LAYER_TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tab-btn ${paintLayer === tab.id ? 'active' : ''}`}
            onClick={() => {
              onPaintLayerChange(tab.id);
              onEnsurePaintTool();
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="dock-section" style={{ flex: 1 }}>
        {paintLayer === 'terrain' && (
          <div className="brush-grid">
            {TERRAIN_LIST.map((t) => (
              <button
                key={t.id}
                className={`brush-card ${selectedTerrain === t.id ? 'active' : ''}`}
                onClick={() => {
                  onTerrainChange(t.id);
                  onEnsurePaintTool();
                }}
              >
                <span className="swatch" style={{ background: t.color }} />
                <div>
                  <div className="brush-title">{t.label}</div>
                  <div className="brush-meta">
                    F{t.baseYields.food} G{t.baseYields.gold} P{t.baseYields.production}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {paintLayer === 'structure' && (
          <div className="brush-list">
            {STRUCTURE_LIST.map((s) => (
              <button
                key={s.id}
                className={`brush-card ${selectedStructure === s.id ? 'active' : ''}`}
                onClick={() => {
                  onStructureChange(s.id);
                  onEnsurePaintTool();
                }}
                title={s.adjacencyHint}
              >
                <span className="swatch" style={{ background: s.color }} />
                <div style={{ minWidth: 0 }}>
                  <div className="brush-title">{s.label}</div>
                  <div className="brush-meta">{s.adjacencyHint}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {paintLayer === 'resource' && (
          <div className="brush-grid">
            {RESOURCE_LIST.map((r) => (
              <button
                key={r.id}
                className={`brush-card ${selectedResource === r.id ? 'active' : ''}`}
                onClick={() => {
                  onResourceChange(r.id);
                  onEnsurePaintTool();
                }}
              >
                <span className="swatch" style={{ background: r.color }} />
                <div>
                  <div className="brush-title">{r.label}</div>
                  <div className="brush-meta">{r.shortCode}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {paintLayer === 'owner' && (
          <div className="brush-list">
            <button
              className={`brush-card ${selectedOwnerId === null ? 'active' : ''}`}
              onClick={() => {
                onOwnerChange(null);
                onEnsurePaintTool();
              }}
            >
              <span className="swatch" style={{ background: '#3a424c' }} />
              <div>
                <div className="brush-title">Unclaimed Land</div>
                <div className="brush-meta">Clear ownership / border</div>
              </div>
            </button>
            {owners.map((o) => (
              <button
                key={o.id}
                className={`brush-card ${selectedOwnerId === o.id ? 'active' : ''}`}
                onClick={() => {
                  onOwnerChange(o.id);
                  onEnsurePaintTool();
                }}
              >
                <HeraldicCrest
                  dynastyId={o.dynastyId ?? o.id}
                  color={o.color}
                  borderColor={o.borderColor}
                  size={24}
                  title={o.name}
                />
                <div>
                  <div className="brush-title">{o.name}</div>
                  <div className="brush-meta">
                    {o.governmentTag.toUpperCase()} · {o.rulerPlaceholder}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="dock-section" style={{ background: 'rgba(201,162,75,0.05)' }}>
        <div className="section-label">CK3 Link Preview</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }}>
          Painted <strong>Realm</strong> tags render outer borders and prepare hexes for v0.2 characters, titles &amp; succession partition.
        </div>
      </div>
    </aside>
  );
}
