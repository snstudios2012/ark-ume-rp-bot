import { listOrderItems, type OrderRow, updateOrderFields } from '../db/orders';
import type { ShopRow } from '../db/shops';
import { discordFetch } from '../discord/api';
import type { PricingResult } from './pricing';
import { formatResourceMap } from './resources';

interface DiscordMessage {
  id: string;
  timestamp: string;
  author?: { id: string; username: string };
  content?: string;
  embeds?: Array<{ title?: string; description?: string }>;
  attachments?: Array<{ url: string; filename?: string }>;
}

const MAX_PAGES = 10; // ~1,000 messages cap for Workers Free subrequest headroom

async function fetchTicketMessages(
  token: string,
  channelId: string,
): Promise<DiscordMessage[]> {
  const collected: DiscordMessage[] = [];
  let before: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const query = before ? `?limit=100&before=${before}` : '?limit=100';
    const batch = await discordFetch<DiscordMessage[]>(
      token,
      `/channels/${channelId}/messages${query}`,
    );
    if (batch.length === 0) break;
    collected.push(...batch);
    if (batch.length < 100) break;
    before = batch[batch.length - 1].id;
  }

  return collected.reverse();
}

function formatTranscriptText(order: OrderRow, messages: DiscordMessage[]): string {
  const lines: string[] = [
    `Supply Crate Transcript — ${order.order_code}`,
    `Order ID: ${order.id}`,
    `Status: ${order.status}`,
    `Close Type: ${order.close_type ?? '—'}`,
    `Close Reason: ${order.close_reason ?? '—'}`,
    '------------------------------------------------------------',
    '',
  ];

  for (const m of messages) {
    const author = m.author ? `${m.author.username} (${m.author.id})` : 'Unknown';
    lines.push(`[${m.timestamp}] ${author}`);
    if (m.content) lines.push(m.content);
    for (const e of m.embeds ?? []) {
      const summary = [e.title, e.description].filter(Boolean).join(' — ');
      if (summary) lines.push(`[Embed] ${summary}`);
    }
    for (const a of m.attachments ?? []) {
      lines.push(`[Attachment] ${a.filename ?? 'file'}: ${a.url}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function fmtTs(epoch: number | null): string {
  return epoch ? `<t:${epoch}:f>` : '—';
}

/**
 * Upload-before-delete transcript archive:
 * 1. Fetch up to ~1,000 messages from the ticket channel.
 * 2. Post one multipart/form-data message to #shop-logs with .txt + summary embed.
 * 3. Only after HTTP 2xx, save metadata to D1 and delete the ticket channel.
 * If logging fails, leave the channel open and alert staff inside the ticket.
 */
export async function archiveAndCloseTicketChannel(
  token: string,
  db: D1Database,
  shop: ShopRow,
  order: OrderRow,
): Promise<boolean> {
  if (!order.ticket_channel_id) return false;

  try {
    const [messages, items] = await Promise.all([
      fetchTicketMessages(token, order.ticket_channel_id),
      listOrderItems(db, order.guild_id, order.id),
    ]);

    const transcriptText = formatTranscriptText(order, messages);
    const filename = `${order.order_code}-transcript.txt`;

    let originalSummary = '—';
    let discountSummary = 'None';
    let finalSummary = '—';
    if (order.pricing_snapshot_json) {
      try {
        const snap = JSON.parse(order.pricing_snapshot_json) as PricingResult;
        originalSummary =
          `Mats: ${formatResourceMap(snap.originalMats).replace(/\n/g, ', ')}\n` +
          `Fees: ${formatResourceMap(snap.originalFees).replace(/\n/g, ', ')}`;
        discountSummary =
          snap.appliedDiscounts.length === 0
            ? 'None'
            : snap.appliedDiscounts
                .map((d) => `• ${d.name}: ${d.discountPercent}% (${d.discountTarget})`)
                .join('\n') + `\nStack mode: ${snap.stackModeUsed}`;
        finalSummary =
          `Mats: ${formatResourceMap(snap.finalMats).replace(/\n/g, ', ')}\n` +
          `Fees: ${formatResourceMap(snap.finalFees).replace(/\n/g, ', ')}`;
      } catch {
        finalSummary = 'Snapshot unavailable';
      }
    }

    const itemSummary =
      items.length === 0
        ? 'None'
        : items.map((i) => `${i.qty}× ${i.name_snapshot}`).join(', ');

    const embed = {
      title: `Order Closed — ${order.order_code}`,
      fields: [
        { name: 'Buyer', value: `<@${order.buyer_id}>`, inline: true },
        { name: 'IGN / Vault #', value: `${order.ign || '—'} / ${order.vault_no || '—'}`, inline: true },
        { name: 'Claimed By', value: order.claimed_by_id ? `<@${order.claimed_by_id}>` : '—', inline: true },
        { name: 'Items', value: itemSummary.slice(0, 1024), inline: false },
        { name: 'Original Totals', value: originalSummary.slice(0, 1024), inline: false },
        { name: 'Applied Discounts', value: discountSummary.slice(0, 1024), inline: false },
        { name: 'Final Totals', value: finalSummary.slice(0, 1024), inline: false },
        {
          name: 'Close Info',
          value:
            `Type: **${order.close_type ?? '—'}**\n` +
            `Closed By: ${order.closed_by_id ? `<@${order.closed_by_id}>` : '—'}\n` +
            `Reason: ${order.close_reason ?? '—'}`,
          inline: false,
        },
        {
          name: 'Timestamps',
          value:
            `Opened: ${fmtTs(order.opened_at)} | Placed: ${fmtTs(order.submitted_at)}\n` +
            `Submitted: ${fmtTs(order.materials_submitted_at)} | Ready: ${fmtTs(order.ready_at)}\n` +
            `Collected: ${fmtTs(order.picked_up_at)} | Closed: ${fmtTs(order.closed_at)}`,
          inline: false,
        },
      ],
    };

    const form = new FormData();
    form.append('payload_json', JSON.stringify({ embeds: [embed] }));
    form.append(
      'files[0]',
      new Blob([transcriptText], { type: 'text/plain; charset=utf-8' }),
      filename,
    );

    const logMsg = await discordFetch<{
      id: string;
      attachments?: Array<{ url: string }>;
    }>(token, `/channels/${shop.logs_channel_id}/messages`, {
      method: 'POST',
      body: form,
    });

    await updateOrderFields(db, order.guild_id, order.id, {
      transcript_channel_id: shop.logs_channel_id,
      transcript_message_id: logMsg.id,
      transcript_url: logMsg.attachments?.[0]?.url ?? null,
    });

    await discordFetch(token, `/channels/${order.ticket_channel_id}`, {
      method: 'DELETE',
    }).catch((err) => {
      console.error('Failed to delete ticket channel after archiving:', err);
    });

    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('Transcript archive failed — leaving channel open:', detail);
    await discordFetch(token, `/channels/${order.ticket_channel_id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        content:
          `⚠️ Could not archive transcript for **${order.order_code}** to <#${shop.logs_channel_id}>. ` +
          `This ticket channel has been left open — please check bot permissions.\nDetails: \`${detail.slice(0, 220)}\``,
      }),
    }).catch(() => {});
    return false;
  }
}
