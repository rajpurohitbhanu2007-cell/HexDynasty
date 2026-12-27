import {
  RESOURCE_LIST,
  SAMPLE_CULTURES,
  SAMPLE_FAITHS,
  STRUCTURE_LIST,
  TERRAIN_LIST,
  TERRAIN_MAP,
} from '../game/catalog';
import { FEATURE_LIST } from '../game/ruleset';
import { CLAIM_GOLD_COST, CLAIM_PRESTIGE_COST, getOpinion } from '../game/diplomacy';
import { TIER_COLORS, TIER_LABELS, getPrimaryTitle } from '../game/dynastyData';
import { computeTileYields } from '../game/mapStore';
import { RulerPortrait } from './RulerPortrait';
import type { HexMapData, HexTile } from '../game/types';

interface TileInspectorProps {
  map: HexMapData;
  selectedKey: string | null;
  activeDynastyId: string;
  onUpdateTile: (key: string, patch: Partial<HexTile>) => void;
  onToggleRiverEdge: (key: string, edge: number) => void;
  onOpenCharacter: (charId: string) => void;
  onFabricateClaim: (claimantDynastyId: string, hexKey: string) => void;
  onDeclareWar: (claimId: string) => void;
  onCollapse?: () => void;
}

const EDGE_LABELS = ['E', 'SE', 'SW', 'W', 'NW', 'NE'];

export function TileInspector({
  map,
  selectedKey,
  activeDynastyId,
  onUpdateTile,
  onToggleRiverEdge,
  onOpenCharacter,
  onFabricateClaim,
  onDeclareWar,
  onCollapse,
}: TileInspectorProps) {
  const tile = selectedKey ? map.tiles[selectedKey] : null;

  if (!tile) {
    return (
      <aside className="dock dock-right">
        <div className="dock-header">
          <span>Tile Inspector</span>
          {onCollapse && (
            <button className="btn btn-sm" onClick={onCollapse} title="Collapse Inspector dock">
              ›
            </button>
          )}
        </div>
        <div className="empty-state">
          Click any hex on the map to inspect its properties, computed adjacency yields, rivers, and future dynastic title metadata.
        </div>
      </aside>
    );
  }

  const yields = computeTileYields(tile, map.tiles);
  const owner = tile.ownerId ? map.owners.find((o) => o.id === tile.ownerId) : null;
  const terrainDef = TERRAIN_MAP[tile.terrain];

  return (
    <aside className="dock dock-right">
      <div className="dock-header">
        <span>{tile.name || `${terrainDef.label} Hex`}</span>
        <div className="row row--tight">
          <span className="text-mono text-sm text-muted">
            ({tile.q}, {tile.r})
          </span>
          {onCollapse && (
            <button className="btn btn-sm" onClick={onCollapse} title="Collapse Inspector dock">
              ›
            </button>
          )}
        </div>
      </div>

      {/* Yields */}
      <div className="dock-section">
        <div className="section-label">
          <span>Computed Yields</span>
          <span style={{ color: terrainDef.passable ? 'var(--success)' : 'var(--danger)' }}>
            {terrainDef.passable ? 'Passable' : 'Impassable'}
          </span>
        </div>
        <div className="yield-grid">
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#7dd86d' }}>{yields.total.food}</div>
            <div className="yield-name">Food</div>
          </div>
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#f5cb54' }}>{yields.total.gold}</div>
            <div className="yield-name">Gold</div>
          </div>
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#e6914c' }}>{yields.total.production}</div>
            <div className="yield-name">Prod</div>
          </div>
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#e08989' }}>{yields.total.levies}</div>
            <div className="yield-name">Levies</div>
          </div>
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#c8a2f2' }}>{yields.total.prestige}</div>
            <div className="yield-name">Prestige</div>
          </div>
          <div className="yield-box">
            <div className="yield-num" style={{ color: '#9ec5e6' }}>{yields.total.defense}</div>
            <div className="yield-name">Defense</div>
          </div>
        </div>
        {yields.notes.length > 0 && (
          <ul className="adj-notes">
            {yields.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Core Identity */}
      <div className="dock-section">
        <div className="section-label">Geography &amp; Holding</div>
        <div className="field">
          <div className="field-label">Holding Name</div>
          <input
            className="input"
            value={tile.name}
            placeholder="e.g. Oakenhold"
            onChange={(e) => onUpdateTile(tile.key, { name: e.target.value })}
          />
        </div>
        <div className="grid-2">
          <div className="field">
            <div className="field-label">Terrain</div>
            <select
              className="select"
              value={tile.terrain}
              onChange={(e) => onUpdateTile(tile.key, { terrain: e.target.value as HexTile['terrain'] })}
            >
              {TERRAIN_LIST.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">Resource</div>
            <select
              className="select"
              value={tile.resource}
              onChange={(e) => onUpdateTile(tile.key, { resource: e.target.value as HexTile['resource'] })}
            >
              {RESOURCE_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid-2">
          <div className="field">
            <div className="field-label">Structure / Building</div>
            <select
              className="select"
              value={tile.structure}
              onChange={(e) => onUpdateTile(tile.key, { structure: e.target.value as HexTile['structure'] })}
            >
              {STRUCTURE_LIST.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">Feature Layer</div>
            <select
              className="select"
              value={tile.feature ?? 'none'}
              onChange={(e) => onUpdateTile(tile.key, { feature: e.target.value as HexTile['feature'] })}
            >
              {FEATURE_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Numeric Tile Properties */}
      <div className="dock-section">
        <div className="section-label">Tile Properties</div>
        <div className="field">
          <div className="field-label">
            <span>Elevation</span>
            <span className="field-value">{tile.elevation}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={tile.elevation}
            onChange={(e) => onUpdateTile(tile.key, { elevation: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <span>Fertility</span>
            <span className="field-value">{tile.fertility}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={tile.fertility}
            onChange={(e) => onUpdateTile(tile.key, { fertility: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <span>Wealth</span>
            <span className="field-value">{tile.wealth}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={tile.wealth}
            onChange={(e) => onUpdateTile(tile.key, { wealth: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <span>Development (CK3)</span>
            <span className="field-value">{tile.development}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={tile.development}
            onChange={(e) => onUpdateTile(tile.key, { development: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <span>Manual Fort Level</span>
            <span className="field-value">+{tile.fortLevel}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={10}
            value={tile.fortLevel}
            onChange={(e) => onUpdateTile(tile.key, { fortLevel: Number(e.target.value) })}
          />
        </div>
      </div>

      {/* River Edges */}
      <div className="dock-section">
        <div className="section-label">River Edges</div>
        <div className="river-edges">
          {EDGE_LABELS.map((label, idx) => {
            const active = tile.riverEdges.includes(idx);
            return (
              <button
                key={label}
                className={`btn btn-sm ${active ? 'active' : ''}`}
                style={{ justifyContent: 'center' }}
                onClick={() => onToggleRiverEdge(tile.key, idx)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynasty / Title Hooks */}
      <div className="dock-section">
        <div className="section-label">Dynasty &amp; Title Hooks</div>
        <div className="field">
          <div className="field-label">Owner / House</div>
          <select
            className="select"
            value={tile.ownerId ?? ''}
            onChange={(e) => onUpdateTile(tile.key, { ownerId: e.target.value || null })}
          >
            <option value="">Unclaimed</option>
            {map.owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.governmentTag})
              </option>
            ))}
          </select>
        </div>
        {owner && (
          <div className="text-sm text-muted mb-1">
            Realm: <strong style={{ color: owner.borderColor }}>{owner.name}</strong> ({owner.governmentTag})
          </div>
        )}
        {owner?.dynastyId && (() => {
          const d = map.dynasties[owner.dynastyId];
          const hexClaims = (map.claims ?? []).filter((c) => c.hexKey === tile.key);
          const grudges = (map.grudges ?? []).filter(
            (g) =>
              (g.victimDynastyId === owner.dynastyId && g.offenderDynastyId === activeDynastyId) ||
              (g.offenderDynastyId === owner.dynastyId && g.victimDynastyId === activeDynastyId),
          );
          const inPact = (map.defensivePacts ?? []).some(
            (p) => p.targetDynastyId === activeDynastyId && p.memberDynastyIds.includes(owner.dynastyId!),
          );
          const op = owner.dynastyId !== activeDynastyId ? getOpinion(map, activeDynastyId, owner.dynastyId) : null;
          if (!d && hexClaims.length === 0 && grudges.length === 0) return null;
          return (
            <div className="chip-wrap mb-2">
              {op !== null && (
                <span className={`pill ${op >= 20 ? 'pill--success' : op < 0 ? 'pill--danger' : 'pill--gold'}`}>
                  Opinion {op >= 0 ? '+' : ''}{op}
                </span>
              )}
              {d && d.threat >= 20 && (
                <span className="pill pill--danger">
                  Threat {d.threat}
                </span>
              )}
              {inPact && (
                <span className="pill pill--danger">
                  In Coalition vs You
                </span>
              )}
              {(map.activeArcs ?? [])
                .filter((a) => a.dynastyId === owner.dynastyId)
                .map((arc) => (
                  <span key={arc.id} className="pill pill--info">
                    Arc: {arc.templateId.replace(/_/g, ' ')}
                  </span>
                ))}
              {hexClaims.map((clm) => (
                <span key={clm.id} className="pill pill--danger">
                  Claim: {map.dynasties[clm.claimantDynastyId]?.name ?? 'Rival'}
                </span>
              ))}
              {grudges.map((g) => (
                <span
                  key={g.id}
                  className="pill pill--royal"
                  title={g.reason}
                >
                  Grudge ({g.opinionPenalty})
                </span>
              ))}
            </div>
          );
        })()}
        {(() => {
          const linkedTitle = tile.titleId ? map.titles[tile.titleId] : null;
          const holder = linkedTitle?.holderId ? map.characters[linkedTitle.holderId] : null;
          const heir = linkedTitle?.heirId ? map.characters[linkedTitle.heirId] : null;
          if (!linkedTitle && !owner?.primaryTitleId) return null;
          const activeTitle = linkedTitle ?? (owner?.primaryTitleId ? map.titles[owner.primaryTitleId] : null);
          const activeHolder = activeTitle?.holderId ? map.characters[activeTitle.holderId] : holder;
          if (!activeTitle) return null;
          return (
            <div className="house-card mb-2">
              <div className="row">
                {activeHolder && (
                  <RulerPortrait
                    character={activeHolder}
                    dynasty={owner?.dynastyId ? map.dynasties[owner.dynastyId] : null}
                    house={map.houses[activeHolder.houseId] ?? null}
                    primaryTitle={getPrimaryTitle(activeHolder, map.titles) ?? activeTitle}
                    size="sm"
                    showCrestBadge
                  />
                )}
                <div className="min-w-0">
                  <div className="text-bold text-sm" style={{ color: TIER_COLORS[activeTitle.tier] }}>
                    {activeTitle.name} ({TIER_LABELS[activeTitle.tier]})
                  </div>
                  <div className="text-xs text-muted mt-1">
                    Holder: {activeHolder?.name ?? '—'} · Heir: {heir?.name ?? (activeTitle.heirId ? map.characters[activeTitle.heirId]?.name : '—') ?? '—'}
                  </div>
                </div>
              </div>
              {activeHolder && (
                <button
                  className="btn btn-sm gold w-full mt-2"
                  onClick={() => onOpenCharacter(activeHolder.id)}
                >
                  Open Ruler &amp; Family Tree
                </button>
              )}
              {owner?.dynastyId && owner.dynastyId !== activeDynastyId && (() => {
                const existingClaim = map.claims.find(
                  (c) => c.hexKey === tile.key && c.claimantDynastyId === activeDynastyId,
                );
                if (existingClaim) {
                  return (
                    <button
                      className="btn btn-sm btn--war w-full mt-1"
                      onClick={() => onDeclareWar(existingClaim.id)}
                    >
                      Declare Border War
                    </button>
                  );
                }
                return (
                  <button
                    className="btn btn-sm"
                    style={{ marginTop: 5, width: '100%', justifyContent: 'center' }}
                    onClick={() => onFabricateClaim(activeDynastyId, tile.key)}
                    title={`Costs ${CLAIM_GOLD_COST} Gold & ${CLAIM_PRESTIGE_COST} Prestige`}
                  >
                    Fabricate Claim ({CLAIM_GOLD_COST}G / {CLAIM_PRESTIGE_COST}P)
                  </button>
                );
              })()}
            </div>
          );
        })()}
        <div className="grid-2">
          <div className="field">
            <div className="field-label">Culture</div>
            <input
              className="input"
              list="culture-list"
              value={tile.culture}
              onChange={(e) => onUpdateTile(tile.key, { culture: e.target.value })}
            />
            <datalist id="culture-list">
              {SAMPLE_CULTURES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <div className="field-label">Faith</div>
            <input
              className="input"
              list="faith-list"
              value={tile.faith}
              onChange={(e) => onUpdateTile(tile.key, { faith: e.target.value })}
            />
            <datalist id="faith-list">
              {SAMPLE_FAITHS.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="field">
          <div className="field-label">Title ID (De Jure Hook)</div>
          <input
            className="input"
            value={tile.titleId ?? ''}
            placeholder="e.g. c_oakenhold"
            onChange={(e) => onUpdateTile(tile.key, { titleId: e.target.value || null })}
          />
        </div>
        <div className="field">
          <div className="field-label">Notes</div>
          <textarea
            className="textarea"
            value={tile.notes}
            placeholder="Lore, succession hooks, chokepoint notes..."
            onChange={(e) => onUpdateTile(tile.key, { notes: e.target.value })}
          />
        </div>
      </div>
    </aside>
  );
}
