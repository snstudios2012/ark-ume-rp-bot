import type { Env } from '../config';
import {
  createCategory,
  createItem,
  listCategories,
  listItemsByShop,
  slugifyKey,
  updateItem,
} from '../db/catalog';
import { listGuildCurrencies } from '../db/currencies';
import { getShopById, type ShopRow } from '../db/shops';
import { getActorId } from '../discord/permissions';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import { postOrSyncCatalog } from '../services/catalogSync';
import {
  CSV_BUNDLE_NOTICE,
  CSV_TEMPLATE,
  type ImportDraftPayload,
  parseCatalogCsv,
} from '../services/csvImport';
import { ButtonStyle, ComponentType } from '../ui/catalog';

interface ImportDraftRow {
  id: string;
  shop_id: string;
  guild_id: string;
  user_id: string;
  payload_json: string;
  duplicate_mode: 'skip' | 'update' | null;
  created_at: number;
  expires_at: number;
}

const DRAFT_TTL_MS = 30 * 60 * 1000;

function randomId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

export function buildImportInstructionsPayload(shopName?: string) {
  const title = shopName ? `Bulk Import — ${shopName}` : 'Bulk Import';
  return {
    embeds: [
      {
        title,
        description:
          `${CSV_BUNDLE_NOTICE}\n\n` +
          `**How to import:**\n` +
          `1. Tap **Show Template** below and save the blank CSV as \`catalog.csv\`.\n` +
          `2. Fill in your items in Excel / Google Sheets and export as \`.csv\`.\n` +
          `3. Run \`/shop import\` and attach your \`.csv\` file.\n` +
          `4. Review the preview, fix any currency typos, choose how to handle duplicate items, and tap **Confirm Import**.`,
        color: 0x5865f2,
        fields: [
          {
            name: 'CSV Columns',
            value:
              '`category,name,quality,notes,status,materials,fees`\n`quality` and `notes` are optional (leave blank if unused). Separate multiple materials or fees with `;` (e.g. `10x Material One; 5x Material Two`).',
          },
        ],
      },
    ],
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Show Template',
            custom_id: 'sc:imp:template',
          },
        ],
      },
    ],
    flags: 1 << 6,
  };
}

export function buildImportPreviewPayload(
  draftId: string,
  shopName: string,
  draft: ImportDraftPayload,
  duplicateMode: 'skip' | 'update' | null,
) {
  const validRows = draft.rows.filter((r) => !r.skipReason);
  const skippedRows = draft.rows.filter((r) => r.skipReason);
  const duplicateRows = validRows.filter((r) => r.duplicateItemId);
  const newRows = validRows.filter((r) => !r.duplicateItemId);
  const unresolvedTypos = draft.typoIssues.filter((t) => !t.resolvedTo);

  const hasUnresolvedTypos = unresolvedTypos.length > 0;
  const needsDupChoice = duplicateRows.length > 0 && !duplicateMode;
  const canConfirm = !hasUnresolvedTypos && !needsDupChoice && validRows.length > 0;

  const summaryLines = [
    CSV_BUNDLE_NOTICE,
    '',
    `• **New items:** ${newRows.length}`,
    `• **New categories:** ${draft.newCategories.length}`,
    `• **Duplicates found:** ${duplicateRows.length}${duplicateMode ? ` *(${duplicateMode === 'skip' ? 'will skip only those items' : 'will update existing items'})*` : ''}`,
    `• **Skipped (invalid / unauthorized currency):** ${skippedRows.length}`,
    `• **Currency typos to fix:** ${unresolvedTypos.length}`,
  ];

  const fields: Array<{ name: string; value: string }> = [];

  if (draft.newCategories.length > 0) {
    fields.push({
      name: 'New Categories to Create',
      value: draft.newCategories.join(', ').slice(0, 1000),
    });
  }

  if (unresolvedTypos.length > 0) {
    const first = unresolvedTypos[0];
    fields.push({
      name: '⚠️ Currency Typo Detected',
      value: `Found \`${first.rawName}\` in CSV. Did you mean **${first.suggestions.join('**, **')}**? Pick the right admin currency below.`,
    });
  }

  if (duplicateRows.length > 0) {
    const names = duplicateRows.slice(0, 15).map((r) => `• ${r.name}`).join('\n');
    const extra = duplicateRows.length > 15 ? `\n…and ${duplicateRows.length - 15} more` : '';
    fields.push({
      name: 'Duplicate Items Found',
      value:
        `${names}${extra}\n\nChoose **Skip Duplicates** (skips only these items) or **Update Duplicates**.`.slice(
          0,
          1024,
        ),
    });
  }

  if (skippedRows.length > 0) {
    const lines = skippedRows
      .slice(0, 10)
      .map((r) => `• Row ${r.rowNumber} (**${r.name}**): ${r.skipReason}`)
      .join('\n');
    const extra = skippedRows.length > 10 ? `\n…and ${skippedRows.length - 10} more` : '';
    fields.push({
      name: '⛔ Skipped Rows',
      value: `${lines}${extra}`.slice(0, 1024),
    });
  }

  const components: Array<Record<string, unknown>> = [];

  if (unresolvedTypos.length > 0) {
    const first = unresolvedTypos[0];
    components.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: 3,
          custom_id: `sc:imp:typo:${draftId}:${first.rawKey.slice(0, 40)}`,
          placeholder: `Replace "${first.rawName}" with…`,
          options: first.suggestions.slice(0, 25).map((name) => ({
            label: name,
            value: name,
          })),
        },
      ],
    });
  }

  if (duplicateRows.length > 0) {
    components.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: duplicateMode === 'skip' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
          label: 'Skip Duplicates',
          custom_id: `sc:imp:dup:${draftId}:skip`,
        },
        {
          type: ComponentType.BUTTON,
          style: duplicateMode === 'update' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
          label: 'Update Duplicates',
          custom_id: `sc:imp:dup:${draftId}:update`,
        },
      ],
    });
  }

  components.push({
    type: ComponentType.ACTION_ROW,
    components: [
      {
        type: ComponentType.BUTTON,
        style: ButtonStyle.SUCCESS,
        label: 'Confirm Import',
        custom_id: `sc:imp:confirm:${draftId}`,
        disabled: !canConfirm,
      },
      {
        type: ComponentType.BUTTON,
        style: ButtonStyle.DANGER,
        label: 'Cancel',
        custom_id: `sc:imp:cancel:${draftId}`,
      },
    ],
  });

  return {
    embeds: [
      {
        title: `CSV Import Preview — ${shopName}`,
        description: summaryLines.join('\n'),
        color: canConfirm ? 0x57f287 : 0xfee75c,
        fields,
      },
    ],
    components,
    flags: 1 << 6,
  };
}

export async function createImportDraftPreview(
  env: Env,
  shop: ShopRow,
  userId: string,
  csvText: string,
): Promise<Response> {
  const adminCurrencies = await listGuildCurrencies(env.DB, shop.guild_id);
  const existingCategories = await listCategories(env.DB, shop.guild_id, shop.id);
  const existingItems = await listItemsByShop(env.DB, shop.guild_id, shop.id);

  const parsed = parseCatalogCsv(
    csvText,
    adminCurrencies,
    existingCategories.map((c) => ({ id: c.id, name: c.name })),
    existingItems.map((i) => ({ id: i.id, name: i.name })),
  );

  if (!parsed.ok) {
    return ephemeralReply(`⚠️ ${parsed.error}`);
  }

  const now = Date.now();
  const draftId = randomId();
  await env.DB.prepare('DELETE FROM import_drafts WHERE expires_at < ?').bind(now).run();
  await env.DB.prepare(
    `INSERT INTO import_drafts (id, shop_id, guild_id, user_id, payload_json, duplicate_mode, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
  )
    .bind(
      draftId,
      shop.id,
      shop.guild_id,
      userId,
      JSON.stringify(parsed.draft),
      now,
      now + DRAFT_TTL_MS,
    )
    .run();

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildImportPreviewPayload(draftId, shop.name, parsed.draft, null),
  });
}

export async function handleImportComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const customId = interaction.data?.custom_id ?? '';
  const parts = customId.split(':'); // sc:imp:<action>:...
  const action = parts[2];

  if (action === 'template') {
    return ephemeralReply(
      `**Blank CSV Template** (copy and save as \`catalog.csv\`):\n\`\`\`csv\n${CSV_TEMPLATE}\n\`\`\`\n${CSV_BUNDLE_NOTICE}`,
    );
  }

  const draftId = parts[3];
  if (!draftId) {
    return ephemeralReply('Invalid import action.');
  }

  const draftRow = await env.DB.prepare('SELECT * FROM import_drafts WHERE id = ?')
    .bind(draftId)
    .first<ImportDraftRow>();

  if (!draftRow) {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        content: '⚠️ This import preview has expired. Please run `/shop import` again.',
        embeds: [],
        components: [],
      },
    });
  }

  const actorId = getActorId(interaction);
  if (actorId && actorId !== draftRow.user_id) {
    return ephemeralReply('Only the user who started this import can modify it.');
  }

  const shop = await getShopById(env.DB, draftRow.guild_id, draftRow.shop_id);
  if (!shop) {
    return ephemeralReply('Shop not found.');
  }

  if (action === 'cancel') {
    await env.DB.prepare('DELETE FROM import_drafts WHERE id = ?').bind(draftId).run();
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: { content: '❌ CSV import cancelled.', embeds: [], components: [] },
    });
  }

  const draft = JSON.parse(draftRow.payload_json) as ImportDraftPayload;

  if (action === 'typo') {
    const rawKey = parts[4] ?? '';
    const chosen = interaction.data?.values?.[0];
    if (chosen) {
      const issue = draft.typoIssues.find(
        (t) => t.rawKey === rawKey || t.rawKey.startsWith(rawKey),
      );
      if (issue) {
        issue.resolvedTo = chosen;
        for (const row of draft.rows) {
          if (row.typoKeys.includes(issue.rawKey)) {
            const newFees: Record<string, number> = {};
            for (const [k, v] of Object.entries(row.fees)) {
              const targetKey = k.toLowerCase() === issue.rawKey ? chosen : k;
              newFees[targetKey] = (newFees[targetKey] ?? 0) + v;
            }
            row.fees = newFees;
            row.typoKeys = row.typoKeys.filter((k) => k !== issue.rawKey);
          }
        }
      }
      await env.DB.prepare('UPDATE import_drafts SET payload_json = ? WHERE id = ?')
        .bind(JSON.stringify(draft), draftId)
        .run();
    }

    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildImportPreviewPayload(draftId, shop.name, draft, draftRow.duplicate_mode),
    });
  }

  if (action === 'dup') {
    const mode = parts[4] === 'update' ? 'update' : 'skip';
    await env.DB.prepare('UPDATE import_drafts SET duplicate_mode = ? WHERE id = ?')
      .bind(mode, draftId)
      .run();

    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildImportPreviewPayload(draftId, shop.name, draft, mode),
    });
  }

  if (action === 'confirm') {
    const appId = interaction.application_id;
    const token = interaction.token;

    ctx.waitUntil(
      (async () => {
        const followupUrl = `https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`;
        const sendFollowup = async (body: Record<string, unknown>) => {
          await fetch(followupUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
        };

        try {
          const validRows = draft.rows.filter((r) => !r.skipReason);
          const [existingCats, existingItems] = await Promise.all([
            listCategories(env.DB, shop.guild_id, shop.id),
            listItemsByShop(env.DB, shop.guild_id, shop.id, true),
          ]);
          const catByLower = new Map<string, string>(
            existingCats.map((c) => [c.name.toLowerCase(), c.id]),
          );
          const itemIdByKey = new Map<string, string>(
            existingItems.map((i) => [i.item_key, i.id]),
          );

          let createdCats = 0;
          let addedItems = 0;
          let updatedItems = 0;
          let skippedDups = 0;
          const skippedInvalid = draft.rows.length - validRows.length;

          for (const row of validRows) {
            const itemKey = slugifyKey(row.name);
            const existingId = row.duplicateItemId ?? itemIdByKey.get(itemKey) ?? null;

            if (existingId && draftRow.duplicate_mode !== 'update') {
              skippedDups++;
              continue;
            }

            let catId = catByLower.get(row.category.toLowerCase());
            if (!catId) {
              const created = await createCategory(env.DB, shop.guild_id, shop.id, row.category);
              catId = created.id;
              catByLower.set(row.category.toLowerCase(), catId);
              createdCats++;
            }

            const matsJson = JSON.stringify(row.materials);
            const feesJson = JSON.stringify(row.fees);
            const qualityMode = row.qualityMode ?? 'single';
            const qualityLabel = qualityMode === 'dual' ? (row.qualityLabel ?? null) : null;
            const statsNote = row.statsNote ?? null;

            if (existingId && draftRow.duplicate_mode === 'update') {
              await updateItem(env.DB, shop.guild_id, shop.id, existingId, {
                name: row.name,
                quality_mode: qualityMode,
                quality_label: qualityLabel,
                stats_note: statsNote,
                status: row.status,
                mats_prim_json: matsJson,
                fees_prim_json: feesJson,
              });
              updatedItems++;
            } else {
              const newId = crypto.randomUUID();
              await createItem(env.DB, {
                id: newId,
                guild_id: shop.guild_id,
                shop_id: shop.id,
                category_id: catId,
                item_key: itemKey,
                name: row.name,
                quality_mode: qualityMode,
                quality_label: qualityLabel,
                stats_note: statsNote,
                status: row.status,
                mats_prim_json: matsJson,
                fees_prim_json: feesJson,
                mats_hq_json: null,
                fees_hq_json: null,
                image_url: null,
                asset_channel_id: null,
                asset_message_id: null,
                stock_qty: null,
              });
              itemIdByKey.set(itemKey, newId);
              addedItems++;
            }
          }

          await env.DB.prepare('DELETE FROM import_drafts WHERE id = ?').bind(draftId).run();
          await postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {});

          await sendFollowup({
            embeds: [
              {
                title: `✅ CSV Import Complete — ${shop.name}`,
                description:
                  `• **Added:** ${addedItems} item(s)\n` +
                  `• **Updated:** ${updatedItems} item(s)\n` +
                  `• **New categories:** ${createdCats}\n` +
                  `• **Skipped duplicates:** ${skippedDups}\n` +
                  `• **Skipped invalid / unauthorized:** ${skippedInvalid}\n\n` +
                  `Your \`#catalog\` channel has been synced.`,
                color: 0x57f287,
              },
            ],
            components: [],
          });
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          console.error('CSV confirm import failed:', detail);
          await sendFollowup({
            content: `⚠️ CSV import failed: \`${detail.slice(0, 300)}\``,
            embeds: [],
            components: [],
          });
        }
      })(),
    );

    return jsonResponse({
      type: 6, // DEFERRED_UPDATE_MESSAGE
    });
  }

  return ephemeralReply('Unknown import action.');
}
