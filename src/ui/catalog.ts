import type { BundleItemRow, BundleRow, CategoryRow, ItemRow } from '../db/catalog';
import type { ShopRow } from '../db/shops';
import { formatResourceMap, parseResourceJson } from '../services/resources';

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

  for (const item of items) {
    if (item.status === 'discontinued') continue;
    const statusBadge = item.status === 'out_of_stock' ? ' *(Out of Stock)*' : '';
    const mats = formatResourceMap(parseResourceJson(item.mats_prim_json));
    const fees = formatResourceMap(parseResourceJson(item.fees_prim_json));
    lines.push(
      `**${item.name}**${statusBadge}` +
        (item.quality_mode === 'dual' ? ' *(Prim / HQ)*' : '') +
        `\nMaterials: ${mats === 'None' ? 'None' : mats.replace(/\n/g, ', ')}` +
        `\nFees: ${fees === 'None' ? 'None' : fees.replace(/\n/g, ', ')}`,
    );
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
    lines.push(`**📦 ${bundle.name}**${badge}\nIncludes: ${contents || 'None'}`);
  }

  return {
    title: category.name,
    description:
      lines.length > 0
        ? lines.join('\n\n').slice(0, 4000)
        : 'No available items in this category yet.',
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
            label: 'Set Image',
            custom_id: `sc:mgr:set_img:${shop.id}`,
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
