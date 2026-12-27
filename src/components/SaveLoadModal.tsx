import { useState } from 'react';
import {
  deleteSlot,
  listSaveSlots,
  loadFromSlot,
  saveToSlot,
} from '../game/saveManager';
import type { HexMapData } from '../game/types';

interface SaveLoadModalProps {
  map: HexMapData;
  onLoadMap: (data: HexMapData, msg: string) => void;
  onExportJson: () => void;
  onTriggerImport: () => void;
  onClose: () => void;
}

export function SaveLoadModal({
  map,
  onLoadMap,
  onExportJson,
  onTriggerImport,
  onClose,
}: SaveLoadModalProps) {
  const [slots, setSlots] = useState(() => listSaveSlots());
  const [labelInput, setLabelInput] = useState(map.settings.name);

  const refresh = () => setSlots(listSaveSlots());

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 420 }} onClick={(e) => e.stopPropagation()}>
        <h3>Save &amp; Load Realm State</h3>
        <div className="field">
          <div className="field-label">Save Label</div>
          <input
            className="input"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="e.g. Before Valen War"
          />
        </div>
        <div className="brush-list" style={{ marginTop: 10 }}>
          {slots.map((s) => (
            <div key={s.slotId} className="house-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--gold-bright)' }}>
                    {s.empty ? s.label : s.label}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                    {s.empty
                      ? 'Empty localStorage slot'
                      : `Year ${s.year} · ${s.hexCount} hexes · ${s.savedAt}`}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className="btn btn-sm gold"
                    onClick={() => {
                      saveToSlot(s.slotId, map, labelInput.trim() || map.settings.name);
                      refresh();
                    }}
                  >
                    Save
                  </button>
                  <button
                    className="btn btn-sm"
                    disabled={s.empty}
                    onClick={() => {
                      const res = loadFromSlot(s.slotId);
                      if (res.ok) {
                        onLoadMap(res.data, `Loaded "${s.label}" (Year ${res.data.settings.currentYear})`);
                        onClose();
                      }
                    }}
                  >
                    Load
                  </button>
                  {!s.empty && (
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        deleteSlot(s.slotId);
                        refresh();
                      }}
                    >
                      Del
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={onExportJson}>
              Export JSON
            </button>
            <button className="btn" onClick={onTriggerImport}>
              Import JSON
            </button>
          </div>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
