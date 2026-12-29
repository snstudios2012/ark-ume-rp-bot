import type { ResourceMap } from './resources';

export const CSV_TEMPLATE = [
  'category,name,quality,notes,status,materials,fees',
  'Category Name,Item Name,,,available,10x Material One; 5x Material Two,15x Currency Name',
].join('\n');

export const CSV_BUNDLE_NOTICE =
  'Items and categories only — bundles are not supported in CSV imports. Create bundles afterward in **Manage → Bundle**.';

export type ImportItemStatus = 'available' | 'out_of_stock' | 'discontinued';

export interface CurrencyTypoIssue {
  /** Normalized lowercase key of the misspelled currency found in the CSV */
  rawKey: string;
  /** Original casing as written in the CSV */
  rawName: string;
  /** Closest admin-defined currency suggestions (best match first) */
  suggestions: string[];
  /** Chosen replacement admin currency, or null if unresolved */
  resolvedTo: string | null;
}

export interface ParsedImportRow {
  rowNumber: number;
  category: string;
  name: string;
  qualityMode?: 'single' | 'dual';
  qualityLabel?: string | null;
  statsNote?: string | null;
  status: ImportItemStatus;
  materials: ResourceMap;
  fees: ResourceMap;
  /** Non-empty if the row is invalid or uses an unauthorized currency */
  skipReason: string | null;
  /** Unresolved typo currency rawKeys referenced by this row's fees */
  typoKeys: string[];
  /** Existing item ID if this row matches an existing item name in the shop */
  duplicateItemId: string | null;
  /** Existing item name (for display) */
  duplicateItemName: string | null;
}

export interface ImportDraftPayload {
  rows: ParsedImportRow[];
  typoIssues: CurrencyTypoIssue[];
  newCategories: string[];
}

/** Parse a single CSV line respecting quoted fields and escaped quotes. */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/** Parse semicolon-separated resource entries like "30x Wood; 50x Stone" or "10 Gold". */
export function parseResourceList(input: string): { map: ResourceMap; error: string | null } {
  const map: ResourceMap = {};
  const trimmed = input.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none') {
    return { map, error: null };
  }

  const parts = trimmed
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const match = part.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    if (!match) {
      return { map: {}, error: `Invalid entry "${part}" (use format like "10x Name")` };
    }
    const qty = Number(match[1]);
    const name = match[2].trim();
    if (!Number.isInteger(qty) || qty <= 0 || !name) {
      return { map: {}, error: `Invalid quantity or name in "${part}"` };
    }
    map[name] = (map[name] ?? 0) + qty;
  }

  return { map, error: null };
}

/** Standard Levenshtein edit distance for currency typo detection. */
export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

export interface CurrencyMatchResult {
  kind: 'exact' | 'typo' | 'unauthorized';
  exactName?: string;
  suggestions?: string[];
}

export function matchAdminCurrency(
  rawName: string,
  adminCurrencies: string[],
): CurrencyMatchResult {
  if (adminCurrencies.length === 0) {
    return { kind: 'exact', exactName: rawName.trim() };
  }

  const target = rawName.trim().toLowerCase();
  const exact = adminCurrencies.find((c) => c.toLowerCase() === target);
  if (exact) {
    return { kind: 'exact', exactName: exact };
  }

  const maxAllowed = target.length <= 4 ? 1 : target.length <= 7 ? 2 : 3;
  const scored = adminCurrencies
    .map((c) => {
      const lower = c.toLowerCase();
      const dist = levenshtein(target, lower);
      const contains = lower.includes(target) || target.includes(lower);
      return { name: c, dist, contains };
    })
    .filter((s) => s.dist <= maxAllowed || (s.contains && target.length >= 3))
    .sort((a, b) => a.dist - b.dist);

  if (scored.length > 0) {
    return { kind: 'typo', suggestions: scored.slice(0, 5).map((s) => s.name) };
  }

  return { kind: 'unauthorized' };
}

function normalizeStatus(raw: string): ImportItemStatus | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (!s || s === 'available') return 'available';
  if (s === 'out_of_stock' || s === 'oos' || s === 'outofstock') return 'out_of_stock';
  if (s === 'discontinued') return 'discontinued';
  return null;
}

export function parseCatalogCsv(
  csvText: string,
  adminCurrencies: string[],
  existingCategories: Array<{ id: string; name: string }>,
  existingItems: Array<{ id: string; name: string }>,
): { ok: true; draft: ImportDraftPayload } | { ok: false; error: string } {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { ok: false, error: 'CSV must include a header row and at least one item row.' };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const idx = {
    category: headers.indexOf('category'),
    name: headers.indexOf('name'),
    quality: headers.indexOf('quality'),
    notes: headers.indexOf('notes'),
    status: headers.indexOf('status'),
    materials: headers.indexOf('materials'),
    fees: headers.indexOf('fees'),
  };

  if (idx.category === -1 || idx.name === -1 || idx.materials === -1 || idx.fees === -1) {
    return {
      ok: false,
      error:
        'Missing required CSV columns. Expected headers: `category,name,quality,notes,status,materials,fees` (`quality` and `notes` are optional).',
    };
  }

  const existingCatLower = new Set(existingCategories.map((c) => c.name.toLowerCase()));
  const existingItemByLower = new Map(existingItems.map((i) => [i.name.toLowerCase(), i]));
  const newCatSet = new Set<string>();
  const typoMap = new Map<string, CurrencyTypoIssue>();
  const rows: ParsedImportRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rowNumber = i + 1;
    const category = (cols[idx.category] ?? '').trim();
    const name = (cols[idx.name] ?? '').trim();
    const rawQualityText = idx.quality >= 0 ? (cols[idx.quality] ?? '').trim() : '';
    const rawQuality = rawQualityText.toLowerCase();
    const qualityMode: 'single' | 'dual' =
      rawQuality && rawQuality !== 'no' && rawQuality !== 'none' && rawQuality !== 'single'
        ? 'dual'
        : 'single';
    const qualityLabel = qualityMode === 'dual' ? rawQualityText : null;
    const rawNotes = idx.notes >= 0 ? (cols[idx.notes] ?? '').trim() : '';
    const statsNote = rawNotes || null;
    const rawStatus = idx.status >= 0 ? (cols[idx.status] ?? '').trim() : 'available';
    const rawMats = (cols[idx.materials] ?? '').trim();
    const rawFees = (cols[idx.fees] ?? '').trim();

    if (!category || !name) {
      rows.push({
        rowNumber,
        category,
        name: name || `Row ${rowNumber}`,
        status: 'available',
        materials: {},
        fees: {},
        skipReason: 'Missing category or item name',
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    const status = normalizeStatus(rawStatus);
    if (!status) {
      rows.push({
        rowNumber,
        category,
        name,
        status: 'available',
        materials: {},
        fees: {},
        skipReason: `Invalid status "${rawStatus}" (use available, out_of_stock, or discontinued)`,
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    const parsedMats = parseResourceList(rawMats);
    if (parsedMats.error) {
      rows.push({
        rowNumber,
        category,
        name,
        status,
        materials: {},
        fees: {},
        skipReason: `Materials error: ${parsedMats.error}`,
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    const parsedFees = parseResourceList(rawFees);
    if (parsedFees.error) {
      rows.push({
        rowNumber,
        category,
        name,
        status,
        materials: parsedMats.map,
        fees: {},
        skipReason: `Fees error: ${parsedFees.error}`,
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    if (Object.keys(parsedMats.map).length === 0 && Object.keys(parsedFees.map).length === 0) {
      rows.push({
        rowNumber,
        category,
        name,
        status,
        materials: {},
        fees: {},
        skipReason: 'Both materials and fees are empty',
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    const normalizedFees: ResourceMap = {};
    const typoKeys: string[] = [];
    let unauthorizedReason: string | null = null;

    for (const [feeName, qty] of Object.entries(parsedFees.map)) {
      const match = matchAdminCurrency(feeName, adminCurrencies);
      if (match.kind === 'exact' && match.exactName) {
        normalizedFees[match.exactName] = (normalizedFees[match.exactName] ?? 0) + qty;
      } else if (match.kind === 'typo' && match.suggestions) {
        const key = feeName.toLowerCase();
        if (!typoMap.has(key)) {
          typoMap.set(key, {
            rawKey: key,
            rawName: feeName,
            suggestions: match.suggestions,
            resolvedTo: null,
          });
        }
        typoKeys.push(key);
        normalizedFees[feeName] = (normalizedFees[feeName] ?? 0) + qty;
      } else {
        unauthorizedReason = `Unauthorized currency "${feeName}"`;
        break;
      }
    }

    if (unauthorizedReason) {
      rows.push({
        rowNumber,
        category,
        name,
        status,
        materials: parsedMats.map,
        fees: normalizedFees,
        skipReason: unauthorizedReason,
        typoKeys: [],
        duplicateItemId: null,
        duplicateItemName: null,
      });
      continue;
    }

    if (!existingCatLower.has(category.toLowerCase())) {
      newCatSet.add(category);
    }

    const dup = existingItemByLower.get(name.toLowerCase());
    rows.push({
      rowNumber,
      category,
      name,
      qualityMode,
      qualityLabel,
      statsNote,
      status,
      materials: parsedMats.map,
      fees: normalizedFees,
      skipReason: null,
      typoKeys,
      duplicateItemId: dup?.id ?? null,
      duplicateItemName: dup?.name ?? null,
    });
  }

  return {
    ok: true,
    draft: {
      rows,
      typoIssues: Array.from(typoMap.values()),
      newCategories: Array.from(newCatSet),
    },
  };
}
