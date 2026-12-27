import { deserializeMap, serializeMap } from './mapStore';
import type { HexMapData } from './types';

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  savedAt: string;
  year: number;
  mapName: string;
  hexCount: number;
  empty: boolean;
}

const SLOT_PREFIX = 'hexdynasty_save_slot_';
export const SAVE_SLOT_IDS = ['slot1', 'slot2', 'slot3'] as const;

export function listSaveSlots(): SaveSlotMeta[] {
  return SAVE_SLOT_IDS.map((slotId, idx) => {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) {
      return {
        slotId,
        label: `Save Slot ${idx + 1}`,
        savedAt: '',
        year: 0,
        mapName: '',
        hexCount: 0,
        empty: true,
      };
    }
    try {
      const env = JSON.parse(raw) as { savedAt: string; label?: string; data: HexMapData };
      return {
        slotId,
        label: env.label ?? `Save Slot ${idx + 1}`,
        savedAt: env.savedAt,
        year: env.data?.settings?.currentYear ?? 1066,
        mapName: env.data?.settings?.name ?? 'Realm',
        hexCount: env.data?.tiles ? Object.keys(env.data.tiles).length : 0,
        empty: false,
      };
    } catch {
      return {
        slotId,
        label: `Save Slot ${idx + 1}`,
        savedAt: '',
        year: 0,
        mapName: '',
        hexCount: 0,
        empty: true,
      };
    }
  });
}

export function saveToSlot(slotId: string, map: HexMapData, label?: string): void {
  const payload = {
    savedAt: new Date().toLocaleString(),
    label: label ?? map.settings.name,
    data: JSON.parse(serializeMap(map)) as HexMapData,
  };
  localStorage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify(payload));
}

export function loadFromSlot(
  slotId: string,
): { ok: true; data: HexMapData } | { ok: false; error: string } {
  const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
  if (!raw) return { ok: false, error: 'Save slot is empty.' };
  try {
    const env = JSON.parse(raw) as { data: unknown };
    return deserializeMap(JSON.stringify(env.data));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to parse save slot.' };
  }
}

export function deleteSlot(slotId: string): void {
  localStorage.removeItem(`${SLOT_PREFIX}${slotId}`);
}
