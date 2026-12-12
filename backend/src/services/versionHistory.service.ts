import type {
  BriefVersionDiff,
  BriefVersionSnapshot
} from '../schemas/project.schema.js';

export function computeBriefVersionDiff(
  fromSnap: BriefVersionSnapshot,
  toSnap: BriefVersionSnapshot
): BriefVersionDiff {
  const fromMap = new Map(fromSnap.briefData.items.map((item) => [item.id, item]));
  const toMap = new Map(toSnap.briefData.items.map((item) => [item.id, item]));

  const addedItems: BriefVersionDiff['addedItems'] = [];
  const removedItems: BriefVersionDiff['removedItems'] = [];
  const modifiedItems: BriefVersionDiff['modifiedItems'] = [];

  for (const item of toSnap.briefData.items) {
    const prev = fromMap.get(item.id);
    if (!prev) {
      addedItems.push({
        id: item.id,
        label: item.label,
        value: item.value,
        tier: item.tier
      });
    } else if (prev.value !== item.value || prev.tier !== item.tier) {
      modifiedItems.push({
        id: item.id,
        label: item.label,
        fromValue: prev.value,
        toValue: item.value,
        fromTier: prev.tier,
        toTier: item.tier
      });
    }
  }

  for (const item of fromSnap.briefData.items) {
    if (!toMap.has(item.id)) {
      removedItems.push({
        id: item.id,
        label: item.label,
        value: item.value,
        tier: item.tier
      });
    }
  }

  const fromExclusions = new Set(
    (fromSnap.briefData.explicitExclusions ?? []).map((e) => e.text.trim().toLowerCase())
  );
  const addedExclusions = (toSnap.briefData.explicitExclusions ?? [])
    .map((e) => e.text.trim())
    .filter((text) => text.length > 0 && !fromExclusions.has(text.toLowerCase()));

  return {
    fromVersion: fromSnap.version,
    toVersion: toSnap.version,
    readinessDelta: (toSnap.readinessScore ?? 0) - (fromSnap.readinessScore ?? 0),
    addedItems,
    removedItems,
    modifiedItems,
    addedExclusions
  };
}
