import type { OrderItemRow, OrderRow } from '../db/orders';
import type { ShopRow } from '../db/shops';
import type { PricingResult } from '../services/pricing';
import { formatResourceMap } from '../services/resources';
import { ButtonStyle, ComponentType } from './catalog';

const STATUS_LABELS: Record<OrderRow['status'], string> = {
  draft: 'Draft',
  awaiting_materials: 'Awaiting Materials',
  materials_submitted: 'Materials Submitted',
  ready_for_pickup: 'Ready for Pickup',
  collected: 'Collected',
  completed: 'Completed',
  cancelled: 'Cancelled',
  admin_closed: 'Admin Closed',
};

function fmtTs(epoch: number | null): string {
  return epoch ? `<t:${epoch}:f>` : '—';
}

export function buildOrderCardPayload(
  shop: ShopRow,
  order: OrderRow,
  items: OrderItemRow[],
  pricing: PricingResult,
) {
  const itemLines =
    items.length === 0
      ? '_No items added yet._'
      : items
          .map(
            (i, idx) =>
              `${idx + 1}. **${i.name_snapshot}**` +
              (i.quality && i.quality !== 'single' ? ` (${i.quality})` : '') +
              ` × **${i.qty}**`,
          )
          .join('\n');

  const discountLines =
    pricing.appliedDiscounts.length === 0
      ? 'None'
      : pricing.appliedDiscounts
          .map((d) => `• **${d.name}** — ${d.discountPercent}% off (${d.discountTarget})`)
          .join('\n') + `\n_Stack mode: ${pricing.stackModeUsed}_`;

  const roundingSummary =
    pricing.roundingNotes.length > 0
      ? `\n_Note: ${pricing.roundingNotes.length} line(s) rounded up (Math.ceil, min 1)._`
      : '';

  const fields = [
    { name: 'Buyer', value: `<@${order.buyer_id}>`, inline: true },
    { name: 'Claimed By', value: order.claimed_by_id ? `<@${order.claimed_by_id}>` : '—', inline: true },
    { name: 'IGN / Vault #', value: `${order.ign || '—'} / ${order.vault_no || '—'}`, inline: true },
    { name: 'Items', value: itemLines.slice(0, 1024), inline: false },
    {
      name: 'Original Materials',
      value: formatResourceMap(pricing.originalMats).slice(0, 1024),
      inline: true,
    },
    {
      name: 'Original Fees',
      value: formatResourceMap(pricing.originalFees).slice(0, 1024),
      inline: true,
    },
    { name: 'Discounts', value: discountLines.slice(0, 1024), inline: false },
    {
      name: 'Final Materials',
      value: (formatResourceMap(pricing.finalMats) + roundingSummary).slice(0, 1024),
      inline: true,
    },
    {
      name: 'Final Fees',
      value: formatResourceMap(pricing.finalFees).slice(0, 1024),
      inline: true,
    },
    {
      name: 'Timestamps',
      value:
        `Opened: ${fmtTs(order.opened_at)}\n` +
        `Placed: ${fmtTs(order.submitted_at)}\n` +
        `Ready: ${fmtTs(order.ready_at)}`,
      inline: false,
    },
  ];

  return {
    embeds: [
      {
        title: `${shop.name} — Order ${order.order_code}`,
        description: `Status: **${STATUS_LABELS[order.status]}**`,
        fields,
        footer: { text: `Shop: ${shop.order_prefix} • Order ID: ${order.id}` },
      },
    ],
    components: buildOrderButtons(order),
  };
}

function buildOrderButtons(order: OrderRow) {
  const id = order.id;
  const rows: Array<{ type: number; components: unknown[] }> = [];

  if (order.status === 'draft') {
    const cancelLocked =
      order.draft_reminder_sent_at === null && order.edit_unlocked === 0;
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Add Items',
          custom_id: `sc:tk:add_item:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'Remove Item',
          custom_id: `sc:tk:remove_item:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'IGN & Vault',
          custom_id: `sc:tk:ign:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SUCCESS,
          label: 'Place Order',
          custom_id: `sc:tk:place:${id}`,
        },
      ],
    });
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: cancelLocked ? 'Cancel Order (Locked)' : 'Cancel Order',
          custom_id: `sc:tk:cancel:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Admin Close',
          custom_id: `sc:tk:admin_close:${id}`,
        },
      ],
    });
  } else if (order.status === 'awaiting_materials') {
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SUCCESS,
          label: 'Materials Submitted',
          custom_id: `sc:tk:mats_sent:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Allow Edit / Add More',
          custom_id: `sc:tk:allow_edit:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Cancel Order',
          custom_id: `sc:tk:cancel:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Admin Close',
          custom_id: `sc:tk:admin_close:${id}`,
        },
      ],
    });
  } else if (order.status === 'materials_submitted') {
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'Claim',
          custom_id: `sc:tk:claim:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'Materials Missing',
          custom_id: `sc:tk:mats_missing:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SUCCESS,
          label: 'Order Ready',
          custom_id: `sc:tk:ready:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Allow Edit',
          custom_id: `sc:tk:allow_edit:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Cancel Order',
          custom_id: `sc:tk:cancel:${id}`,
        },
      ],
    });
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Admin Close',
          custom_id: `sc:tk:admin_close:${id}`,
        },
      ],
    });
  } else if (order.status === 'ready_for_pickup') {
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SUCCESS,
          label: 'Collected',
          custom_id: `sc:tk:collected:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'Complete (24h Override)',
          custom_id: `sc:tk:override:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Cancel Order',
          custom_id: `sc:tk:cancel:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Admin Close',
          custom_id: `sc:tk:admin_close:${id}`,
        },
      ],
    });
  } else if (order.status === 'collected') {
    rows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SUCCESS,
          label: 'Order Complete',
          custom_id: `sc:tk:complete:${id}`,
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.DANGER,
          label: 'Admin Close',
          custom_id: `sc:tk:admin_close:${id}`,
        },
      ],
    });
  }

  return rows;
}
