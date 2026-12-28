export type ResourceMap = Record<string, number>;

/**
 * Parse a multiline resource list (e.g. "10x Metal Ingot", "Metal Ingot: 10", or "10 Metal Ingot")
 * into a normalized ResourceMap for exact bulk summation.
 */
export function parseResourceList(input: string | null | undefined): ResourceMap {
  const result: ResourceMap = {};
  if (!input) return result;

  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.toLowerCase() === 'none') continue;

    let name = '';
    let qty = 0;

    const timesMatch = line.match(/^(\d+)\s*[xX×]\s*(.+)$/);
    const trailingTimesMatch = line.match(/^(.+?)\s*[xX×]\s*(\d+)$/);
    const colonMatch = line.match(/^(.+?)\s*[:=]\s*(\d+)$/);
    const spaceMatch = line.match(/^(\d+)\s+(.+)$/);
    const trailingSpaceMatch = line.match(/^(.+?)\s+(\d+)$/);

    if (timesMatch) {
      qty = parseInt(timesMatch[1], 10);
      name = timesMatch[2].trim();
    } else if (trailingTimesMatch) {
      name = trailingTimesMatch[1].trim();
      qty = parseInt(trailingTimesMatch[2], 10);
    } else if (colonMatch) {
      name = colonMatch[1].trim();
      qty = parseInt(colonMatch[2], 10);
    } else if (spaceMatch) {
      qty = parseInt(spaceMatch[1], 10);
      name = spaceMatch[2].trim();
    } else if (trailingSpaceMatch) {
      name = trailingSpaceMatch[1].trim();
      qty = parseInt(trailingSpaceMatch[2], 10);
    } else {
      continue;
    }

    if (!name || !Number.isFinite(qty) || qty <= 0) continue;
    result[name] = (result[name] ?? 0) + qty;
  }

  return result;
}

export function formatResourceMap(map: ResourceMap): string {
  const entries = Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return 'None';
  return entries.map(([name, qty]) => `• ${qty}× ${name}`).join('\n');
}

export function addResourceMaps(target: ResourceMap, source: ResourceMap, multiplier = 1): void {
  for (const [name, qty] of Object.entries(source)) {
    if (qty <= 0) continue;
    target[name] = (target[name] ?? 0) + qty * multiplier;
  }
}

export function parseResourceJson(json: string | null | undefined): ResourceMap {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ResourceMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}
