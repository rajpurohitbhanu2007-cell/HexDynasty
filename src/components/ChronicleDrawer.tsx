import { useMemo, useState } from 'react';
import type { TurnChange } from '../game/turnChanges';
import type { ChronicleCategory, ChronicleEntry } from '../game/types';

interface ChronicleDrawerProps {
  entries: ChronicleEntry[];
  lastTurnChanges: TurnChange[];
  open: boolean;
  onToggleOpen: () => void;
  onJumpCharacter: (charId: string) => void;
  onJumpHex: (hexKey: string) => void;
}

const FILTER_TABS: { id: 'all' | 'last_turn' | ChronicleCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'last_turn', label: 'Last Turn' },
  { id: 'war', label: 'War' },
  { id: 'diplomacy', label: 'Diplomacy' },
  { id: 'succession', label: 'Succession' },
  { id: 'birth', label: 'Births' },
  { id: 'death', label: 'Deaths' },
  { id: 'economy', label: 'Economy' },
  { id: 'event', label: 'Events' },
];

const CATEGORY_COLORS: Record<ChronicleCategory, string> = {
  year: '#f2cf72',
  economy: '#7dd86d',
  birth: '#68d391',
  death: '#e07a5f',
  succession: '#c8a2f2',
  diplomacy: '#73c6f0',
  war: '#ff7d6b',
  event: '#f6d365',
};

export function ChronicleDrawer({
  entries,
  lastTurnChanges,
  open,
  onToggleOpen,
  onJumpCharacter,
  onJumpHex,
}: ChronicleDrawerProps) {
  const [filter, setFilter] = useState<'all' | 'last_turn' | ChronicleCategory>('all');

  const filtered = useMemo(() => {
    if (filter === 'all' || filter === 'last_turn') return entries;
    return entries.filter((e) => e.category === filter || e.category === 'year');
  }, [entries, filter]);

  const latestHeadline = useMemo(() => {
    const firstInteresting = entries.find((e) => e.category !== 'year' && e.category !== 'economy');
    return firstInteresting ?? entries[0] ?? null;
  }, [entries]);

  return (
    <section className={`chronicle-drawer ${open ? 'open' : 'collapsed'}`}>
      <div className="chronicle-bar" onClick={onToggleOpen}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span className="chronicle-title">
            {open ? '▾' : '▸'} Chronicle Log
          </span>
          <span className="chronicle-count">
            {lastTurnChanges.length > 0 ? `+${lastTurnChanges.length} chg` : entries.filter((e) => e.category !== 'year').length}
          </span>
          {latestHeadline && (
            <span className="chronicle-preview">
              <strong style={{ color: CATEGORY_COLORS[latestHeadline.category] }}>
                [{latestHeadline.year}]
              </strong>{' '}
              {latestHeadline.title}
            </span>
          )}
        </div>
        <div className="row row--tight" onClick={(e) => e.stopPropagation()}>
          <button className="btn btn-sm" onClick={onToggleOpen}>
            {open ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {open && (
        <>
          <div className="chronicle-filters" aria-label="Chronicle filters">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                className={`overlay-chip ${filter === t.id ? 'active' : ''}`}
                onClick={() => setFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="chronicle-body">
          {filter === 'last_turn' ? (
            lastTurnChanges.length === 0 ? (
              <div className="empty-state" style={{ padding: 14 }}>
                Advance a year (or +5Y) to inspect ephemeral in-memory state changes.
              </div>
            ) : (
              lastTurnChanges.map((chg, idx) => (
                <div key={`${chg.kind}_${chg.year}_${idx}`} className="chronicle-entry">
                  <span
                    className="chronicle-badge"
                    style={{ borderColor: '#f2cf72', color: '#f2cf72', width: 'auto', padding: '2px 6px' }}
                  >
                    {chg.kind.replace(/_/g, ' ')}
                  </span>
                  <span className="chronicle-year-num">{chg.year}</span>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: 'var(--text)' }}>
                    {chg.summary}
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    {chg.characterId && (
                      <button className="btn btn-sm" onClick={() => onJumpCharacter(chg.characterId!)}>
                        Person
                      </button>
                    )}
                    {chg.hexKey && (
                      <button className="btn btn-sm" onClick={() => onJumpHex(chg.hexKey!)}>
                        Hex
                      </button>
                    )}
                  </div>
                </div>
              ))
            )
          ) : filtered.length === 0 ? (
            <div className="empty-state" style={{ padding: 14 }}>
              No chronicle entries match this filter yet.
            </div>
          ) : (
            filtered.map((entry) =>
              entry.category === 'year' ? (
                <div key={entry.id} className="chronicle-year-row">
                  <span>{entry.title}</span>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{entry.detail}</span>
                </div>
              ) : (
                <div key={entry.id} className="chronicle-entry">
                  <span
                    className="chronicle-badge"
                    style={{
                      borderColor: CATEGORY_COLORS[entry.category],
                      color: CATEGORY_COLORS[entry.category],
                    }}
                  >
                    {entry.category}
                  </span>
                  <span className="chronicle-year-num">{entry.year}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: 'var(--text)', fontSize: 12 }}>
                      {entry.title}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{entry.detail}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    {entry.characterId && (
                      <button
                        className="btn btn-sm"
                        onClick={() => onJumpCharacter(entry.characterId!)}
                      >
                        Person
                      </button>
                    )}
                    {entry.hexKey && (
                      <button
                        className="btn btn-sm"
                        onClick={() => onJumpHex(entry.hexKey!)}
                      >
                        Hex
                      </button>
                    )}
                  </div>
                </div>
              ),
            )
          )}
          </div>
        </>
      )}
    </section>
  );
}
