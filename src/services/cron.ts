import { type Env, nowEpoch } from '../config';
import { type OrderRow, updateOrderFields } from '../db/orders';
import { getShopById } from '../db/shops';
import { discordFetch } from '../discord/api';
import { refreshOrderCard } from '../handlers/tickets';

const MAX_REMINDERS_PER_TICK = 10;

interface DraftReminderCandidate {
  id: string;
  guild_id: string;
  shop_id: string;
  order_code: string;
  ticket_channel_id: string | null;
  buyer_id: string;
  last_activity_at: number;
  opened_at: number;
  draft_reminder_hours: number;
}

export async function runHourlyDraftReminders(env: Env): Promise<number> {
  const now = nowEpoch();
  const res = await env.DB
    .prepare(
      `SELECT o.id, o.guild_id, o.shop_id, o.order_code, o.ticket_channel_id,
              o.buyer_id, o.last_activity_at, o.opened_at, s.draft_reminder_hours
       FROM orders o
       JOIN shops s ON s.id = o.shop_id AND s.guild_id = o.guild_id
       WHERE o.status = 'draft'
         AND o.draft_reminder_sent_at IS NULL
         AND (? - COALESCE(o.last_activity_at, o.opened_at)) >= (s.draft_reminder_hours * 3600)
       LIMIT ?`,
    )
    .bind(now, MAX_REMINDERS_PER_TICK)
    .all<DraftReminderCandidate>();

  let sent = 0;
  for (const row of res.results) {
    try {
      if (row.ticket_channel_id) {
        await discordFetch(
          env.DISCORD_TOKEN,
          `/channels/${row.ticket_channel_id}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({
              content:
                `<@${row.buyer_id}> — friendly reminder: your draft order **${row.order_code}** is still waiting to be placed. ` +
                `Shop Owners can now cancel this draft if needed.`,
            }),
          },
        );
      }

      await updateOrderFields(env.DB, row.guild_id, row.id, {
        draft_reminder_sent_at: now,
      });

      const shop = await getShopById(env.DB, row.guild_id, row.shop_id);
      const order = await env.DB
        .prepare('SELECT * FROM orders WHERE guild_id = ? AND id = ?')
        .bind(row.guild_id, row.id)
        .first<OrderRow>();
      if (shop && order) {
        await refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, order);
      }
      sent++;
    } catch (err) {
      console.error(`Draft reminder failed for order ${row.id}:`, err);
    }
  }

  return sent;
}
