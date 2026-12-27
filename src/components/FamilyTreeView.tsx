import { useMemo } from 'react';
import { getEffectiveAttributes, getPrimaryTitle } from '../game/dynastyData';
import { HeraldicCrest } from './HeraldicCrest';
import { RulerPortraitSvg } from './RulerPortrait';
import type { Character, Dynasty, House, Title } from '../game/types';

interface FamilyTreeViewProps {
  dynasty: Dynasty;
  houses: Record<string, House>;
  characters: Record<string, Character>;
  titles: Record<string, Title>;
  selectedCharId: string | null;
  onSelectChar: (charId: string) => void;
}

interface PlacedNode {
  char: Character;
  x: number;
  y: number;
  gen: number;
  isHeir: boolean;
  isRuler: boolean;
}

const NODE_W = 198;
const NODE_H = 84;
const COUPLE_GAP = 22;
const GROUP_GAP = 42;
const GEN_GAP_Y = 128;
const PAD_X = 48;
const PAD_Y = 42;

export function FamilyTreeView({
  dynasty,
  houses,
  characters,
  titles,
  selectedCharId,
  onSelectChar,
}: FamilyTreeViewProps) {
  const layout = useMemo(() => {
    const dynChars = Object.values(characters).filter((c) => c.dynastyId === dynasty.id);
    const charSet = new Set(dynChars.map((c) => c.id));

    // Identify rulers and primary heirs across all titles
    const rulerSet = new Set<string>();
    const heirSet = new Set<string>();
    for (const t of Object.values(titles)) {
      if (t.holderId) rulerSet.add(t.holderId);
      if (t.heirId) heirSet.add(t.heirId);
    }

    // Assign generation index starting from founder roots (no parents in dynasty)
    const genMap = new Map<string, number>();
    const roots = dynChars.filter(
      (c) =>
        (!c.fatherId || !charSet.has(c.fatherId)) &&
        (!c.motherId || !charSet.has(c.motherId)),
    );

    const queue: { id: string; gen: number }[] = [];
    for (const r of roots) {
      // Keep spouses attached to their partner's generation where possible
      const partnerWithParent = r.spouseIds.find((sid) => {
        const sp = characters[sid];
        return sp && ((sp.fatherId && charSet.has(sp.fatherId)) || (sp.motherId && charSet.has(sp.motherId)));
      });
      if (partnerWithParent) continue;
      if (!genMap.has(r.id)) {
        genMap.set(r.id, 0);
        queue.push({ id: r.id, gen: 0 });
      }
    }

    while (queue.length > 0) {
      const { id, gen } = queue.shift()!;
      const c = characters[id];
      if (!c) continue;
      for (const sid of c.spouseIds) {
        if (charSet.has(sid) && !genMap.has(sid)) {
          genMap.set(sid, gen);
          queue.push({ id: sid, gen });
        }
      }
      for (const cid of c.childIds) {
        if (charSet.has(cid)) {
          const prevGen = genMap.get(cid);
          if (prevGen === undefined || prevGen < gen + 1) {
            genMap.set(cid, gen + 1);
            queue.push({ id: cid, gen: gen + 1 });
          }
        }
      }
    }

    for (const c of dynChars) {
      if (!genMap.has(c.id)) genMap.set(c.id, 0);
    }

    // Group characters per generation into couple units
    const byGen = new Map<number, Character[]>();
    let maxGen = 0;
    for (const c of dynChars) {
      const g = genMap.get(c.id) ?? 0;
      if (g > maxGen) maxGen = g;
      if (!byGen.has(g)) byGen.set(g, []);
      byGen.get(g)!.push(c);
    }

    const genWidths: number[] = [];
    const genGroups: Character[][][] = [];
    let maxRowWidth = 0;

    for (let g = 0; g <= maxGen; g++) {
      const members = (byGen.get(g) ?? []).sort((a, b) => a.birthYear - b.birthYear);
      const used = new Set<string>();
      const groups: Character[][] = [];

      for (const m of members) {
        if (used.has(m.id)) continue;
        const unit: Character[] = [m];
        used.add(m.id);
        for (const sid of m.spouseIds) {
          if (used.has(sid)) continue;
          const sp = members.find((x) => x.id === sid);
          if (sp) {
            unit.push(sp);
            used.add(sp.id);
          }
        }
        groups.push(unit);
      }

      const rowWidth =
        groups.reduce((acc, unit, ui) => {
          const unitW = unit.length * NODE_W + (unit.length - 1) * COUPLE_GAP;
          return acc + unitW + (ui > 0 ? GROUP_GAP : 0);
        }, 0);

      genGroups.push(groups);
      genWidths.push(rowWidth);
      if (rowWidth > maxRowWidth) maxRowWidth = rowWidth;
    }

    const totalWidth = Math.max(620, maxRowWidth + PAD_X * 2);
    const totalHeight = PAD_Y * 2 + (maxGen + 1) * NODE_H + maxGen * (GEN_GAP_Y - NODE_H);

    const nodes = new Map<string, PlacedNode>();
    for (let g = 0; g <= maxGen; g++) {
      const groups = genGroups[g];
      const rowW = genWidths[g];
      let cursorX = (totalWidth - rowW) / 2;
      const y = PAD_Y + g * GEN_GAP_Y;

      groups.forEach((unit, ui) => {
        if (ui > 0) cursorX += GROUP_GAP;
        unit.forEach((c, ci) => {
          if (ci > 0) cursorX += COUPLE_GAP;
          nodes.set(c.id, {
            char: c,
            x: cursorX,
            y,
            gen: g,
            isHeir: heirSet.has(c.id) && !rulerSet.has(c.id),
            isRuler: rulerSet.has(c.id),
          });
          cursorX += NODE_W;
        });
      });
    }

    // Build spouse links & parent->child links
    const spouseEdges: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    const seenPairs = new Set<string>();
    const coupleMidpoints = new Map<string, { x: number; y: number }>();

    for (const node of nodes.values()) {
      for (const sid of node.char.spouseIds) {
        const sp = nodes.get(sid);
        if (!sp || sp.gen !== node.gen) continue;
        const pairKey = [node.char.id, sid].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const left = node.x <= sp.x ? node : sp;
        const right = node.x <= sp.x ? sp : node;
        const y = left.y + NODE_H * 0.5;
        spouseEdges.push({
          key: pairKey,
          x1: left.x + NODE_W,
          y1: y,
          x2: right.x,
          y2: y,
        });
        coupleMidpoints.set(pairKey, {
          x: (left.x + NODE_W + right.x) / 2,
          y,
        });
      }
    }

    const childEdges: { key: string; path: string }[] = [];
    for (const childNode of nodes.values()) {
      const f = childNode.char.fatherId ? nodes.get(childNode.char.fatherId) : undefined;
      const m = childNode.char.motherId ? nodes.get(childNode.char.motherId) : undefined;
      if (!f && !m) continue;

      let startX: number;
      let startY: number;

      if (f && m) {
        const pairKey = [f.char.id, m.char.id].sort().join('|');
        const mid = coupleMidpoints.get(pairKey);
        if (mid) {
          startX = mid.x;
          startY = mid.y;
        } else {
          startX = (f.x + NODE_W / 2 + m.x + NODE_W / 2) / 2;
          startY = Math.max(f.y, m.y) + NODE_H;
        }
      } else {
        const p = (f ?? m)!;
        startX = p.x + NODE_W / 2;
        startY = p.y + NODE_H;
      }

      const endX = childNode.x + NODE_W / 2;
      const endY = childNode.y;
      const midY = startY + (endY - startY) * 0.52;

      childEdges.push({
        key: `${childNode.char.id}_parent`,
        path: `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`,
      });
    }

    return {
      nodes: Array.from(nodes.values()),
      spouseEdges,
      childEdges,
      totalWidth,
      totalHeight,
    };
  }, [dynasty.id, characters, titles]);

  return (
    <div className="tree-scroll">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 10px 0', color: 'var(--text-dim)', fontSize: 11 }}>
        <HeraldicCrest
          dynastyId={dynasty.id}
          color={dynasty.color}
          borderColor={dynasty.borderColor}
          size={18}
          title={dynasty.name}
        />
        <span>House {dynasty.name} Lineage Tree · {layout.nodes.length} members</span>
      </div>
      <svg
        width={layout.totalWidth}
        height={layout.totalHeight}
        viewBox={`0 0 ${layout.totalWidth} ${layout.totalHeight}`}
        style={{ display: 'block', margin: '0 auto' }}
      >
        {/* Parent-to-child elbow connectors */}
        {layout.childEdges.map((e) => (
          <path
            key={e.key}
            d={e.path}
            fill="none"
            stroke="rgba(201, 162, 75, 0.52)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}

        {/* Marriage bars */}
        {layout.spouseEdges.map((e) => (
          <g key={e.key}>
            <line
              x1={e.x1}
              y1={e.y1 - 2}
              x2={e.x2}
              y2={e.y2 - 2}
              stroke="#d9b153"
              strokeWidth={1.6}
            />
            <line
              x1={e.x1}
              y1={e.y1 + 2}
              x2={e.x2}
              y2={e.y2 + 2}
              stroke="#d9b153"
              strokeWidth={1.6}
            />
            <circle cx={(e.x1 + e.x2) / 2} cy={e.y1} r={3.5} fill="#f2cf72" />
          </g>
        ))}

        {/* Character Nodes */}
        {layout.nodes.map((node) => {
          const { char, x, y, isRuler, isHeir } = node;
          const house = houses[char.houseId];
          const isSelected = char.id === selectedCharId;
          const eff = getEffectiveAttributes(char);
          const primaryTitle = getPrimaryTitle(char, titles);
          const borderCol = isSelected
            ? '#ffe28a'
            : char.alive
              ? house?.borderColor ?? dynasty.borderColor
              : 'rgba(130, 140, 152, 0.45)';

          return (
            <g
              key={char.id}
              transform={`translate(${x}, ${y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectChar(char.id)}
            >
              <rect
                width={NODE_W}
                height={NODE_H}
                rx={7}
                fill={char.alive ? '#17202c' : '#12161c'}
                stroke={borderCol}
                strokeWidth={isSelected ? 2.6 : 1.5}
              />
              {/* House color crest bar */}
              <rect
                x={0}
                y={0}
                width={5}
                height={NODE_H}
                rx={2.5}
                fill={house?.color ?? dynasty.color}
                opacity={char.alive ? 1 : 0.45}
              />

              {/* Procedural SVG portrait avatar */}
              <RulerPortraitSvg
                character={char}
                dynasty={dynasty}
                house={house}
                primaryTitle={primaryTitle}
                x={10}
                y={18}
                width={46}
                height={46}
                radius={8}
              />

              {/* Status pill */}
              <text
                x={62}
                y={17}
                fill={isRuler ? '#f2cf72' : isHeir ? '#8ebee8' : char.alive ? '#8aa0b8' : '#6c7682'}
                fontSize={9}
                fontWeight={700}
                letterSpacing={0.5}
              >
                {isRuler
                  ? 'RULER'
                  : isHeir
                    ? 'HEIR'
                    : house?.isCadetBranch
                      ? 'CADET'
                      : char.alive
                        ? 'LIVING'
                        : 'DECEASED'}
              </text>

              <text
                x={NODE_W - 9}
                y={17}
                fill="#8c99a8"
                fontSize={9}
                textAnchor="end"
                fontFamily="ui-monospace, monospace"
              >
                {char.alive ? `Age ${char.age}` : `† ${char.deathYear ?? ''}`}
              </text>

              {/* Character Name */}
              <text
                x={62}
                y={35}
                fill={char.alive ? '#f2ecdc' : '#9aa4b0'}
                fontSize={11.5}
                fontWeight={700}
                fontFamily="Georgia, serif"
              >
                {char.name.length > 16 ? `${char.name.slice(0, 15)}…` : char.name}
              </text>

              {/* Small crest dot on corner */}
              <circle
                cx={NODE_W - 12}
                cy={32}
                r={4.2}
                fill={house?.color ?? dynasty.color}
                stroke={house?.borderColor ?? dynasty.borderColor}
                strokeWidth={1.1}
                opacity={char.alive ? 0.95 : 0.45}
              />

              {/* Primary title or branch subtitle */}
              <text x={62} y={49} fill="#8a96a6" fontSize={9.2}>
                {(primaryTitle
                  ? primaryTitle.name
                  : house
                    ? house.name
                    : dynasty.name
                ).slice(0, 21)}
              </text>

              {/* Mini CK3 attribute pills */}
              {[
                { label: 'M', val: eff.martial, color: '#e07a5f' },
                { label: 'S', val: eff.stewardship, color: '#f2c94c' },
                { label: 'I', val: eff.intrigue, color: '#b48ef2' },
                { label: 'D', val: eff.diplomacy, color: '#68d391' },
              ].map((st, idx) => (
                <g key={st.label} transform={`translate(${62 + idx * 32}, 58)`}>
                  <rect width={29} height={16} rx={3} fill="rgba(0,0,0,0.38)" />
                  <text
                    x={14.5}
                    y={11}
                    fontSize={8.5}
                    fontWeight={700}
                    textAnchor="middle"
                    fill={st.color}
                    fontFamily="ui-monospace, monospace"
                  >
                    {st.label}:{st.val}
                  </text>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
