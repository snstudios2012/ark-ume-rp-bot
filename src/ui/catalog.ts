import type { BundleItemRow, BundleRow, CategoryRow, ItemRow } from '../db/catalog';
import type { ShopRow } from '../db/shops';
import {
  addResourceMaps,
  formatResourceMap,
  parseResourceJson,
  type ResourceMap,
} from '../services/resources';

export const ComponentType = {
  ACTION_ROW: 1,
  BUTTON: 2,
  TEXT_INPUT: 4,
} as const;

export const ButtonStyle = {
  PRIMARY: 1,
  SECONDARY: 2,
  SUCCESS: 3,
  DANGER: 4,
} as const;

export function buildCatalogActionRow(shopId: string) {
  return {
    type: ComponentType.ACTION_ROW,
    components: [
      {
        type: ComponentType.BUTTON,
        style: ButtonStyle.SUCCESS,
        label: 'Order',
        custom_id: `sc:order:${shopId}`,
      },
      {
        type: ComponentType.BUTTON,
        style: ButtonStyle.SECONDARY,
        label: 'Manage',
        custom_id: `sc:manage:${shopId}`,
      },
    ],
  };
}

export function buildEmptyCatalogPayload(shop: ShopRow) {
  return {
    embeds: [
      {
        title: `${shop.name}`,
        description:
          'This shop catalog is currently empty.\n' +
          'Shop Owners can tap **Manage** below to add categories, items, bundles, or events.',
        ...(shop.banner_url ? { image: { url: shop.banner_url } } : {}),
        footer: {
          text: `Prefix: ${shop.order_prefix} • Stacking tie-breaker: ${shop.default_stack_mode}`,
        },
      },
    ],
    components: [buildCatalogActionRow(shop.id)],
  };
}

export function buildCategoryEmbed(
  category: CategoryRow,
  items: ItemRow[],
  bundles: BundleRow[],
  bundleItems: BundleItemRow[],
  allItemsById: Map<string, ItemRow>,
) {
  const lines: string[] = [];

  const fmtBlock = (label: string, map: ResourceMap, suffix = '') => {
    const formatted = formatResourceMap(map);
    if (formatted === 'None') {
      return `**${label}:** None${suffix}`;
    }
    const quoted = formatted
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    return `**${label}:**${suffix}\n${quoted}`;
  };

  for (const item of items) {
    if (item.status === 'discontinued') continue;
    const qualityBadge = item.quality_label ? ` *(${item.quality_label})*` : '';
    const statusBadge = item.status === 'out_of_stock' ? ' *(Out of Stock)*' : '';
    const noteLine = item.stats_note ? `\n*${item.stats_note}*` : '';
    const mats = fmtBlock('Materials', parseResourceJson(item.mats_prim_json));
    const fees = fmtBlock('Fees', parseResourceJson(item.fees_prim_json));
    lines.push(`▸ **${item.name}**${qualityBadge}${statusBadge}${noteLine}\n${mats}\n${fees}`);
  }

  for (const bundle of bundles) {
    if (bundle.status === 'discontinued') continue;
    const linked = bundleItems.filter((bi) => bi.bundle_id === bundle.id);
    const hasUnavailable = linked.some((bi) => {
      const target = allItemsById.get(bi.item_id);
      return !target || target.status !== 'available';
    });
    const badge =
      bundle.status === 'out_of_stock' || hasUnavailable ? ' *(Unavailable)*' : '';
    const contents = linked
      .map((bi) => `${bi.qty}× ${allItemsById.get(bi.item_id)?.name ?? 'Unknown'}`)
      .join(', ');

    const bundleMats: ResourceMap = {};
    const summedFees: ResourceMap = {};
    for (const bi of linked) {
      const target = allItemsById.get(bi.item_id);
      if (!target) continue;
      addResourceMaps(bundleMats, parseResourceJson(target.mats_prim_json), bi.qty);
      addResourceMaps(summedFees, parseResourceJson(target.fees_prim_json), bi.qty);
    }

    let finalFees: ResourceMap = summedFees;
    let feeNote = '';
    if (bundle.fee_rule === 'fixed') {
      finalFees = parseResourceJson(bundle.fixed_fees_json);
      feeNote = ' *(Fixed)*';
    } else if (bundle.fee_rule === 'percent_off') {
      const pct = Math.max(0, Math.min(100, bundle.percent_off ?? 0));
      const factor = pct >= 100 ? 0 : 1 - pct / 100;
      const discounted: ResourceMap = {};
      for (const [k, v] of Object.entries(summedFees)) {
        discounted[k] = factor === 0 ? 0 : Math.max(1, Math.ceil(v * factor));
      }
      finalFees = discounted;
      feeNote = ` *(${pct}% off)*`;
    }

    lines.push(
      `▸ **📦 ${bundle.name}**${badge}` +
        `\n**Includes:** ${contents || 'None'}` +
        `\n${fmtBlock('Materials', bundleMats)}` +
        `\n${fmtBlock('Fees', finalFees, feeNote)}`,
    );
  }

  const divider = '────────────────────────';
  const body =
    lines.length > 0
      ? lines.join('\n\n')
      : 'No available items in this category yet.';

  return {
    title: `📂  ${category.name.toUpperCase()}`,
    color: 0x5865f2,
    description: `${divider}\n${body}`.slice(0, 4000),
  };
}

export function buildManageMenuPayload(shop: ShopRow) {
  return {
    content: `**Manage — ${shop.name}** (\`${shop.order_prefix}\`)`,
    flags: 1 << 6,
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.PRIMARY,
            label: 'Add Category',
            custom_id: `sc:mgr:add_cat:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.PRIMARY,
            label: 'Add Item',
            custom_id: `sc:mgr:add_item:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Edit Item',
            custom_id: `sc:mgr:edit_item:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Clone Item',
            custom_id: `sc:mgr:clone_item:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SUCCESS,
            label: 'Sync',
            custom_id: `sc:mgr:sync:${shop.id}`,
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Bundle',
            custom_id: `sc:mgr:bundle:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Events',
            custom_id: `sc:mgr:events:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Categories',
            custom_id: `sc:mgr:categories:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Bulk Import',
            custom_id: `sc:mgr:import:${shop.id}`,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.DANGER,
            label: 'Delete Item',
            custom_id: `sc:mgr:delete_item:${shop.id}`,
          },
        ],
      },
    ],
  };
}
