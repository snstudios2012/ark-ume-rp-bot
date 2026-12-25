import {
  adminAdjustCurrency,
  adminGrantAllCards,
  adminGrantCard,
} from './db/admin';
import {
  consumeInventoryCard,
  grantOrShatterLicense,
} from './db/cards';
import {
  claimDailyDraftPicks,
  getDailyDraftRoll,
  saveDailyDraftRoll,
} from './db/daily-draft';
import {
  getGuildAdminRoleIds,
  getGuildSettings,
  setGuildAdminRoles,
  setGuildDailyResetTime,
} from './db/guild-settings';
import { getInventoryCards, getOwnedLicenseIds } from './db/inventory';
import {
  getPlayerPublicProfile,
  getServerLeaderboard,
  type LeaderboardCategory,
} from './db/leaderboard';
import {
  completeStarterDraftRoll,
  getOwnedChibiIds,
  getStarterDraftRoll,
  saveStarterDraftRoll,
  unlockLicenses,
} from './db/licenses';
import {
  completeDailyPursuit,
  completeRegularPursuit,
  completeWeeklyPursuit,
  getCompletedPursuitKeys,
} from './db/pursuits';
import {
  createSave,
  deleteSave,
  getOrCreateDefaultSave,
  getSaves,
  incrementDeathCount,
  renameSave,
  resetSave,
  setSaveDifficulty,
  switchActiveSave,
  updateStarterKit,
} from './db/saves';
import { purchaseShopItem } from './db/shop';
import {
  acceptDirectTrade,
  cancelDirectTrade,
  closeTradeListing,
  createDirectTrade,
  createTradeListing,
  getOpenListings,
  getPendingDirectTrades,
} from './db/trade-hub';
import { sellCardToSystem, sellLicenseToSystem } from './db/trading';
import { addCodeVaultEntry, getActiveCodeVaultEntries } from './db/vault';
import {
  isAdminCustomId,
  isPanelOwner,
  isServerAdmin,
} from './discord/permissions';
import { verifyDiscordSignature } from './discord/verify';
import {
  drawFromPool,
  getAllCards,
  getCardByName,
  getPoolOptionsForCategory,
  getSubCategories,
  redeemNormalCard,
} from './game/cards';
import { calculateChibiPassives } from './game/chibi-passives';
import {
  getChibiById,
  getUtcDateKey,
  rollDailyDraftOptions,
} from './game/daily-draft';
import {
  getAlternativeDailyPursuit,
  getRegularPursuitById,
  getRegularPursuitCategories,
  getRegularPursuits,
  getTodaysDailyPursuit,
  getUtcWeekKey,
  getWeeklyPursuit,
} from './game/pursuits';
import { calculateQuality } from './game/quality';
import {
  getShopItemById,
  getShopItemsByCurrency,
  type ShopCurrency,
} from './game/shop';
import {
  getTameById,
  rollStarterDraftOptions,
  type TameEntry,
} from './game/starter-draft';
import {
  getStarterMaps,
  getStarterTameById,
  getStitchedStarterKitCode,
  MAX_STARTER_REROLLS,
  rollStarterTame,
} from './game/starter-kit';
import {
  buildAdminCardSelectResponse,
  buildAdminCurrencyForUserModal,
  buildAdminUserSelectResponse,
} from './ui/admin-select';
import {
  buildCardRedeemedResponse,
  buildSelectorCategoryResponse,
  buildSelectorPageResponse,
} from './ui/cards';
import { buildDailyRollResponse } from './ui/daily-roll';
import { buildDashboardResponse } from './ui/dashboard';
import { EPHEMERAL_FLAG } from './ui/flags';
import { buildInventoryResponse, type InventoryTab } from './ui/inventory';
import {
  buildDifficultyModal,
  buildStarterDraftResponse,
  buildStarterKitCodesResponse,
  buildStarterKitDenyConfirmResponse,
  buildStarterKitMapSelectResponse,
  buildStarterKitOfferResponse,
  buildStarterKitRollResponse,
} from './ui/onboarding';
import {
  buildPursuitsHubResponse,
  buildRegularPursuitsResponse,
} from './ui/pursuits';
import { buildShopConfirmResponse, buildShopResponse } from './ui/shop';
import {
  buildLeaderboardProfileResponse,
  buildLeaderboardResponse,
} from './ui/leaderboard';
import {
  buildAdminCurrencyModal,
  buildAdminGrantAllCardsModal,
  buildAdminGrantCardModal,
  buildAdminPanelResponse,
  buildAdminRolesSelectResponse,
  buildDailyResetModal,
  buildDeleteConfirmResponse,
  buildResetConfirmResponse,
  buildSaveNameModal,
  buildSavesResponse,
} from './ui/saves';
import { buildSettingsResponse } from './ui/settings';
import { getCurrentResetDateKey, getNextResetIso } from './ui/time';
import {
  buildCrateCommand,
  buildHordeCommand,
  buildLevelUpAoeCommand,
  buildLevelUpCommand,
  buildTimeCommand,
} from './game/special-cards';
import { calculateRechargedRerollsUsed } from './game/rerolls';
import {
  buildSpecialCardModal,
  detectSpecialCardKind,
  type SpecialCardKind,
} from './ui/special-cards';
import {
  buildDirectTradeOfferModal,
  buildDirectTradesResponse,
  buildSellLicenseSelectResponse,
  buildTradeListingModal,
  buildTradeListingsResponse,
  buildTradeUserSelectResponse,
  buildTradingResponse,
} from './ui/trading';
import {
  buildCodeVaultResponse,
  buildRawCodeCopyResponse,
} from './ui/vault';

export interface Env {
  DB: D1Database;
  DISCORD_PUBLIC_KEY: string;
}

interface DiscordInteraction {
  type: number;
  guild_id?: string;
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    components?: Array<{
      components?: Array<{
        custom_id?: string;
        value?: string;
      }>;
    }>;
  };
  member?: {
    permissions?: string;
    roles?: string[];
    user?: {
      id: string;
      username: string;
      global_name?: string | null;
    };
  };
  user?: {
    id: string;
    username: string;
    global_name?: string | null;
  };
  message?: {
    interaction_metadata?: {
      user?: {
        id: string;
      };
    };
    interaction?: {
      user?: {
        id: string;
      };
    };
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function ephemeralMessage(content: string) {
  return jsonResponse({
    type: 4,
    data: {
      flags: EPHEMERAL_FLAG,
      content,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const rawBody = await request.text();
    const isValid = await verifyDiscordSignature(
      request,
      env.DISCORD_PUBLIC_KEY,
      rawBody
    );

    if (!isValid) {
      return new Response('Invalid request signature', { status: 401 });
    }

    const interaction = JSON.parse(rawBody) as DiscordInteraction;

    // 1 = PING
    if (interaction.type === 1) {
      return jsonResponse({ type: 1 });
    }

    const user = interaction.member?.user ?? interaction.user;
    if (!user) {
      return jsonResponse({ error: 'Missing user context' }, 400);
    }

    const guildId = interaction.guild_id ?? 'dm';
    const displayName = user.global_name ?? user.username;

    try {
      // 2 = APPLICATION_COMMAND
      if (interaction.type === 2 && interaction.data?.name === 'ark') {
        const [save, admin] = await Promise.all([
          getOrCreateDefaultSave(env.DB, guildId, user.id),
          isServerAdmin(interaction, env.DB),
        ]);
        const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
        const passives = calculateChibiPassives(
          chibiIds,
          save.streak_shields_used,
          save.free_rerolls_used
        );
        return jsonResponse(
          buildDashboardResponse(save, displayName, admin, 4, passives)
        );
      }

      // 3 = MESSAGE_COMPONENT
      if (interaction.type === 3) {
        const customId = interaction.data?.custom_id ?? '';

        if (!isPanelOwner(interaction, user.id)) {
          return ephemeralMessage(
            'This panel belongs to another player. Run `/ark` to open your own dashboard.'
          );
        }

        if (isAdminCustomId(customId)) {
          const admin = await isServerAdmin(interaction, env.DB);
          if (!admin) {
            return ephemeralMessage(
              'You do not have server admin permission for this action.'
            );
          }
          const settings = await getGuildSettings(env.DB, guildId);
          if (customId === 'nav:admin') {
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc
              )
            );
          }
          if (customId === 'admin:set_reset_time') {
            return jsonResponse(
              buildDailyResetModal(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc
              )
            );
          }
          if (customId === 'admin:roles') {
            const roleIds = await getGuildAdminRoleIds(env.DB, guildId);
            return jsonResponse(buildAdminRolesSelectResponse(roleIds));
          }
          if (customId === 'admin:pick_roles') {
            const selectedRoles = interaction.data?.values ?? [];
            await setGuildAdminRoles(env.DB, guildId, selectedRoles);
            const note =
              selectedRoles.length > 0
                ? `✅ Saved RP Admin roles: ${selectedRoles.map((id) => `<@&${id}>`).join(', ')}`
                : '✅ Cleared custom RP Admin roles (Discord Administrators only).';
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc,
                note
              )
            );
          }
          if (customId === 'admin:currency') {
            return jsonResponse(
              buildAdminUserSelectResponse(
                'currency',
                'Adjust Coins / Essence',
                'Select a server member from the dropdown below:'
              )
            );
          }
          if (customId === 'admin:grant_card') {
            return jsonResponse(
              buildAdminUserSelectResponse(
                'card',
                'Grant Card',
                'Select a server member to grant a card to:'
              )
            );
          }
          if (customId === 'admin:grant_all_cards') {
            return jsonResponse(
              buildAdminUserSelectResponse(
                'all_cards',
                'Grant ALL Cards',
                'Select a server member to grant 1× of every card in `cardDB.json`:'
              )
            );
          }
          if (customId.startsWith('admin:pick_user:')) {
            const action = customId.split(':')[2] ?? '';
            const targetUserId = interaction.data?.values?.[0] ?? '';
            if (!targetUserId) {
              return ephemeralMessage('No user selected.');
            }
            if (action === 'currency') {
              return jsonResponse(buildAdminCurrencyForUserModal(targetUserId));
            }
            if (action === 'card') {
              return jsonResponse(buildAdminCardSelectResponse(targetUserId, 0));
            }
            if (action === 'all_cards') {
              const res = await adminGrantAllCards(
                env.DB,
                guildId,
                targetUserId,
                1
              );
              return jsonResponse(
                buildAdminPanelResponse(
                  settings.daily_reset_hour_utc,
                  settings.daily_reset_minute_utc,
                  `✅ Granted **1×** of all **${res.count}** cards to <@${targetUserId}> (**${res.saveName}**).`
                )
              );
            }
          }
          if (customId.startsWith('admin:card_page:')) {
            const parts = customId.split(':');
            const targetUserId = parts[2] ?? '';
            const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
            return jsonResponse(buildAdminCardSelectResponse(targetUserId, page));
          }
          if (customId.startsWith('admin:pick_card:')) {
            const parts = customId.split(':');
            const targetUserId = parts[2] ?? '';
            const cardIndex = Number.parseInt(
              interaction.data?.values?.[0] ?? '-1',
              10
            );
            const card = getAllCards()[cardIndex];
            if (!card) {
              return ephemeralMessage('Card not found.');
            }
            const res = await adminGrantCard(
              env.DB,
              guildId,
              targetUserId,
              card.card_name,
              1
            );
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc,
                res.message
              )
            );
          }
          return ephemeralMessage(
            `Admin action \`${customId}\` is not yet implemented.`
          );
        }

        if (customId === 'nav:settings') {
          const [save, admin] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            isServerAdmin(interaction, env.DB),
          ]);
          return jsonResponse(buildSettingsResponse(save, admin));
        }

        if (customId === 'nav:dashboard') {
          const [save, admin] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            isServerAdmin(interaction, env.DB),
          ]);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(
            chibiIds,
            save.streak_shields_used,
            save.free_rerolls_used
          );
          return jsonResponse(
            buildDashboardResponse(save, displayName, admin, 7, passives)
          );
        }

        if (customId === 'nav:saves') {
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId === 'save:switch_select') {
          const selectedSaveId = interaction.data?.values?.[0];
          if (!selectedSaveId) {
            return ephemeralMessage('No save slot selected.');
          }
          await switchActiveSave(env.DB, guildId, user.id, selectedSaveId);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId.startsWith('save:create:')) {
          const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
          return jsonResponse(
            buildSaveNameModal(
              `modal:save_create:${slotNumber}`,
              `Create Save Slot ${slotNumber}`
            )
          );
        }

        if (customId.startsWith('save:rename:')) {
          const saveId = customId.split(':')[2] ?? '';
          const saves = await getSaves(env.DB, guildId, user.id);
          const target = saves.find((s) => s.save_id === saveId);
          if (!target) {
            return ephemeralMessage('Save slot not found.');
          }
          return jsonResponse(
            buildSaveNameModal(
              `modal:save_rename:${saveId}`,
              `Rename Slot ${target.slot_number}`,
              target.name
            )
          );
        }

        if (customId.startsWith('save:del_ask:')) {
          const saveId = customId.split(':')[2] ?? '';
          const saves = await getSaves(env.DB, guildId, user.id);
          const target = saves.find((s) => s.save_id === saveId);
          if (!target) {
            return ephemeralMessage('Save slot not found.');
          }
          return jsonResponse(buildDeleteConfirmResponse(target));
        }

        if (customId.startsWith('save:del_confirm:')) {
          const saveId = customId.split(':')[2] ?? '';
          await deleteSave(env.DB, guildId, user.id, saveId);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId.startsWith('save:reset_ask:')) {
          const saveId = customId.split(':')[2] ?? '';
          const saves = await getSaves(env.DB, guildId, user.id);
          const target = saves.find((s) => s.save_id === saveId);
          if (!target) {
            return ephemeralMessage('Save slot not found.');
          }
          return jsonResponse(buildResetConfirmResponse(target));
        }

        if (customId.startsWith('save:reset_confirm:')) {
          const saveId = customId.split(':')[2] ?? '';
          await resetSave(env.DB, guildId, user.id, saveId);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId === 'onboard:difficulty') {
          return jsonResponse(buildDifficultyModal());
        }

        if (customId === 'onboard:kit_open') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_state === 'denied') {
            return ephemeralMessage(
              'Starter Kit was denied and is permanently unavailable for this save slot.'
            );
          }
          if (save.starter_kit_tame_id) {
            return jsonResponse(buildStarterKitRollResponse(save));
          }
          if (save.starter_kit_state === 'accepted') {
            return jsonResponse(buildStarterKitMapSelectResponse());
          }
          return jsonResponse(buildStarterKitOfferResponse(save));
        }

        if (customId === 'onboard:kit_accept') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_state === 'denied') {
            return ephemeralMessage(
              'Starter Kit was denied and is permanently unavailable for this save slot.'
            );
          }
          await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
            state: 'accepted',
          });
          return jsonResponse(buildStarterKitMapSelectResponse());
        }

        if (customId === 'onboard:kit_deny_ask') {
          return jsonResponse(buildStarterKitDenyConfirmResponse());
        }

        if (customId === 'onboard:kit_deny_confirm') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
            state: 'denied',
          });
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const admin = await isServerAdmin(interaction, env.DB);
          return jsonResponse(
            buildDashboardResponse(updated, displayName, admin, 7)
          );
        }

        if (customId === 'onboard:kit_map') {
          const selected = interaction.data?.values?.[0] ?? 'random';
          const maps = getStarterMaps();
          const mapId =
            selected === 'random'
              ? maps[Math.floor(Math.random() * maps.length)].id
              : selected;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const tame = rollStarterTame(mapId);
          await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
            state: 'accepted',
            mapId,
            rerollsUsed: 0,
            tameId: tame.id,
          });
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          return jsonResponse(buildStarterKitRollResponse(updated));
        }

        if (customId === 'onboard:kit_reroll') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_rerolls_used >= MAX_STARTER_REROLLS) {
            return ephemeralMessage(
              `No rerolls left (max ${MAX_STARTER_REROLLS}).`
            );
          }
          if (!save.starter_kit_map_id) {
            return jsonResponse(buildStarterKitMapSelectResponse());
          }
          const tame = rollStarterTame(
            save.starter_kit_map_id,
            save.starter_kit_tame_id
          );
          await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
            state: 'accepted',
            mapId: save.starter_kit_map_id,
            rerollsUsed: save.starter_kit_rerolls_used + 1,
            tameId: tame.id,
          });
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          return jsonResponse(buildStarterKitRollResponse(updated));
        }

        if (customId === 'nav:daily_roll') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          let state = await getDailyDraftRoll(env.DB, save.save_id, today);
          if (!state) {
            const { tameOptions, chibiOptions } = rollDailyDraftOptions(today);
            await saveDailyDraftRoll(
              env.DB,
              save.save_id,
              today,
              tameOptions.map((t) => t.id),
              chibiOptions.map((c) => c.id)
            );
            state = await getDailyDraftRoll(env.DB, save.save_id, today);
          }
          if (!state) {
            return ephemeralMessage('Failed to load daily roll.');
          }
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(chibiIds, 0, 0);
          const recharged = calculateRechargedRerollsUsed(
            passives.legendaryCount,
            save.free_rerolls_used,
            save.last_reroll_recharge_at
          );
          const freeRerollsLeft = Math.max(
            0,
            passives.legendaryCount - recharged.nextUsed
          );
          return jsonResponse(
            buildDailyRollResponse(state, 7, undefined, nextResetIso, freeRerollsLeft)
          );
        }

        if (customId === 'daily:pick_tames' || customId === 'daily:pick_chibis') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const state = await getDailyDraftRoll(env.DB, save.save_id, today);
          if (!state) {
            return ephemeralMessage('Daily roll expired. Re-open Daily Roll.');
          }
          const picked = interaction.data?.values ?? [];
          if (picked.length !== 2) {
            return ephemeralMessage('Please select exactly 2 licenses.');
          }
          const licenseType = customId === 'daily:pick_tames' ? 'tame' : 'chibi';
          const result = await claimDailyDraftPicks(
            env.DB,
            save.save_id,
            today,
            licenseType,
            picked
          );
          const notes: string[] = [];
          if (result.unlockedNames.length > 0) {
            notes.push(`🆕 Unlocked: **${result.unlockedNames.join(', ')}**`);
          }
          if (result.shattered.length > 0) {
            const shatterText = result.shattered
              .map((s) => `${s.name} (+${s.essence} Essence)`)
              .join(', ');
            notes.push(`✨ Auto-Shattered: **${shatterText}**`);
          }
          const updated = await getDailyDraftRoll(env.DB, save.save_id, today);
          if (!updated) {
            return ephemeralMessage('Daily roll updated.');
          }
          return jsonResponse(
            buildDailyRollResponse(updated, 7, notes.join('\n'), nextResetIso)
          );
        }

        if (customId === 'nav:pursuits') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const weekKey = getUtcWeekKey();
          const [completed, chibiIds] = await Promise.all([
            getCompletedPursuitKeys(env.DB, save.save_id),
            getOwnedChibiIds(env.DB, save.save_id),
          ]);
          const passives = calculateChibiPassives(chibiIds, 0, 0);
          const recharged = calculateRechargedRerollsUsed(
            passives.legendaryCount,
            save.free_rerolls_used,
            save.last_reroll_recharge_at
          );
          const freeRerollsLeft = Math.max(
            0,
            passives.legendaryCount - recharged.nextUsed
          );
          const regulars = getRegularPursuits();
          const regularCompletedCount = regulars.filter((p) =>
            completed.has(`regular:${p.pursuit_id}`)
          ).length;
          return jsonResponse(
            buildPursuitsHubResponse({
              daily: getTodaysDailyPursuit(),
              dailyDone: completed.has(`daily:${today}`),
              weekly: getWeeklyPursuit(),
              weeklyDone: completed.has(`weekly:${weekKey}`),
              regularCompletedCount,
              regularTotalCount: regulars.length,
              nextResetIso,
              freeRerollsLeft,
            })
          );
        }

        if (customId === 'pursuit:daily_reroll') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(chibiIds, 0, 0);
          const recharged = calculateRechargedRerollsUsed(
            passives.legendaryCount,
            save.free_rerolls_used,
            save.last_reroll_recharge_at
          );
          const left = Math.max(0, passives.legendaryCount - recharged.nextUsed);
          if (left <= 0) {
            return ephemeralMessage('No Legendary Chibi free rerolls available.');
          }
          const currentDaily = getTodaysDailyPursuit();
          const newDaily = getAlternativeDailyPursuit(
            currentDaily?.pursuit_name ?? ''
          );
          await env.DB
            .prepare(
              `UPDATE saves
               SET free_rerolls_used = ?1,
                   last_reroll_recharge_at = COALESCE(last_reroll_recharge_at, ?2),
                   updated_at = datetime('now')
               WHERE save_id = ?3`
            )
            .bind(recharged.nextUsed + 1, new Date().toISOString(), save.save_id)
            .run();
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const weekKey = getUtcWeekKey();
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          const regulars = getRegularPursuits();
          return jsonResponse(
            buildPursuitsHubResponse({
              daily: newDaily,
              dailyDone: completed.has(`daily:${today}`),
              weekly: getWeeklyPursuit(),
              weeklyDone: completed.has(`weekly:${weekKey}`),
              regularCompletedCount: regulars.filter((p) =>
                completed.has(`regular:${p.pursuit_id}`)
              ).length,
              regularTotalCount: regulars.length,
              nextResetIso,
              freeRerollsLeft: left - 1,
              note: `🎲 **Free Reroll used!** New Daily Pursuit rolled. (${left - 1} left)`,
            })
          );
        }

        if (customId === 'pursuit:daily_complete') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const daily = getTodaysDailyPursuit();
          if (!daily) {
            return ephemeralMessage('No daily pursuit scheduled for today.');
          }
          const result = await completeDailyPursuit(env.DB, save, daily);
          const notes: string[] = [];
          if (result.alreadyCompleted) {
            notes.push('ℹ️ Already completed today.');
          } else {
            notes.push(
              `✅ Completed Daily Pursuit! **+${result.coinsEarned} Evo Coins**` +
                (result.cardReward ? ` + **${result.cardReward}**` : '')
            );
            if (result.usedStreakShield) {
              notes.push('🛡️ A **Streak Shield** was consumed to save your streak!');
            }
            if (result.multiplierUpgraded) {
              notes.push(
                `🎉 **Streak Multiplier Upgraded** to **${result.newMultiplier}×**!`
              );
            }
          }
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const weekKey = getUtcWeekKey();
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          const regulars = getRegularPursuits();
          return jsonResponse(
            buildPursuitsHubResponse({
              daily,
              dailyDone: completed.has(`daily:${today}`),
              weekly: getWeeklyPursuit(),
              weeklyDone: completed.has(`weekly:${weekKey}`),
              regularCompletedCount: regulars.filter((p) =>
                completed.has(`regular:${p.pursuit_id}`)
              ).length,
              regularTotalCount: regulars.length,
              nextResetIso,
              note: notes.join('\n'),
            })
          );
        }

        if (customId === 'pursuit:weekly_complete') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const result = await completeWeeklyPursuit(env.DB, save.save_id);
          const note = result.alreadyCompleted
            ? 'ℹ️ Weekly pursuit already completed this week.'
            : `✅ Completed Weekly Pursuit! Received **${result.cardReward}**.`;
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const weekKey = getUtcWeekKey();
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          const regulars = getRegularPursuits();
          return jsonResponse(
            buildPursuitsHubResponse({
              daily: getTodaysDailyPursuit(),
              dailyDone: completed.has(`daily:${today}`),
              weekly: getWeeklyPursuit(),
              weeklyDone: completed.has(`weekly:${weekKey}`),
              regularCompletedCount: regulars.filter((p) =>
                completed.has(`regular:${p.pursuit_id}`)
              ).length,
              regularTotalCount: regulars.length,
              nextResetIso,
              note,
            })
          );
        }

        if (customId.startsWith('pursuit:regular:')) {
          const page = Number.parseInt(customId.split(':')[2] ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          return jsonResponse(
            buildRegularPursuitsResponse(
              getRegularPursuits(),
              completed,
              page,
              undefined,
              'active',
              'ALL',
              getRegularPursuitCategories()
            )
          );
        }

        if (customId.startsWith('pursuit:reg:')) {
          const parts = customId.split(':');
          const mode: 'active' | 'done' =
            parts[2] === 'done' ? 'done' : 'active';
          const category = parts[3] ?? 'ALL';
          const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          return jsonResponse(
            buildRegularPursuitsResponse(
              getRegularPursuits(),
              completed,
              page,
              undefined,
              mode,
              category,
              getRegularPursuitCategories()
            )
          );
        }

        if (customId.startsWith('pursuit:reg_cat:')) {
          const mode: 'active' | 'done' =
            customId.split(':')[2] === 'done' ? 'done' : 'active';
          const category = interaction.data?.values?.[0] ?? 'ALL';
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          return jsonResponse(
            buildRegularPursuitsResponse(
              getRegularPursuits(),
              completed,
              0,
              undefined,
              mode,
              category,
              getRegularPursuitCategories()
            )
          );
        }

        if (customId.startsWith('pursuit:reg_done:')) {
          const parts = customId.split(':');
          const pursuitId = parts[2] ?? '';
          const mode: 'active' | 'done' =
            parts[3] === 'done' ? 'done' : 'active';
          const category = parts[4] ?? 'ALL';
          const page = Number.parseInt(parts[5] ?? '0', 10) || 0;
          const pursuit = getRegularPursuitById(pursuitId);
          if (!pursuit) {
            return ephemeralMessage('Pursuit not found.');
          }
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const result = await completeRegularPursuit(env.DB, save.save_id, pursuit);
          const note = result.alreadyCompleted
            ? `ℹ️ **${pursuitId}** was already completed.`
            : `✅ Claimed **${pursuitId}**: **+${result.coinsEarned} Evo Coins**${result.cardReward ? ` + **${result.cardReward}**` : ''}`;
          const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
          return jsonResponse(
            buildRegularPursuitsResponse(
              getRegularPursuits(),
              completed,
              page,
              note,
              mode,
              category,
              getRegularPursuitCategories()
            )
          );
        }

        if (
          customId === 'nav:shop' ||
          customId.startsWith('shop:tab:') ||
          customId.startsWith('shop:page:')
        ) {
          const parts = customId.split(':');
          const currency: ShopCurrency =
            parts[2] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
          const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(
            chibiIds,
            save.streak_shields_used,
            save.free_rerolls_used
          );
          return jsonResponse(
            buildShopResponse({
              save,
              items: getShopItemsByCurrency(currency),
              currency,
              discountPct: passives.shopDiscountPct,
              page,
            })
          );
        }

        if (customId.startsWith('shop:buy_ask:')) {
          const parts = customId.split(':');
          const itemId = parts[2] ?? '';
          const currency: ShopCurrency =
            parts[3] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
          const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
          const item = getShopItemById(itemId);
          if (!item) {
            return ephemeralMessage('Shop item not found.');
          }
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(
            chibiIds,
            save.streak_shields_used,
            save.free_rerolls_used
          );
          return jsonResponse(
            buildShopConfirmResponse({
              save,
              item,
              currency,
              discountPct: passives.shopDiscountPct,
              page,
            })
          );
        }

        if (customId.startsWith('shop:buy_confirm:')) {
          const parts = customId.split(':');
          const itemId = parts[2] ?? '';
          const currency: ShopCurrency =
            parts[3] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
          const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
          const item = getShopItemById(itemId);
          if (!item) {
            return ephemeralMessage('Shop item not found.');
          }
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const result = await purchaseShopItem(env.DB, save, item);
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const chibiIds = await getOwnedChibiIds(env.DB, updated.save_id);
          const passives = calculateChibiPassives(
            chibiIds,
            updated.streak_shields_used,
            updated.free_rerolls_used
          );
          const balanceLabel =
            currency === 'evo_coins'
              ? `${updated.evo_coins.toLocaleString()} Evo Coins`
              : `${updated.primal_essence.toLocaleString()} Primal Essence`;
          const note = result.ok
            ? `${result.message}\nNew balance: **${balanceLabel}**`
            : result.message;
          return jsonResponse(
            buildShopResponse({
              save: updated,
              items: getShopItemsByCurrency(currency),
              currency,
              discountPct: passives.shopDiscountPct,
              page,
              note,
            })
          );
        }

        if (
          customId === 'nav:inventory' ||
          customId.startsWith('inv:tab:') ||
          customId.startsWith('inv:page:')
        ) {
          const parts = customId.split(':');
          const tab: InventoryTab =
            parts[2] === 'tames'
              ? 'tames'
              : parts[2] === 'chibis'
                ? 'chibis'
                : 'cards';
          const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const [cards, tameIds, chibiIds] = await Promise.all([
            getInventoryCards(env.DB, save.save_id),
            getOwnedLicenseIds(env.DB, save.save_id, 'tame'),
            getOwnedLicenseIds(env.DB, save.save_id, 'chibi'),
          ]);
          return jsonResponse(
            buildInventoryResponse({
              save,
              tab,
              cards,
              tameIds,
              chibiIds,
              page,
            })
          );
        }

        if (customId.startsWith('inv:redeem:')) {
          const cardIndex = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const invCard = cards[cardIndex];
          if (!invCard) {
            return ephemeralMessage('Card not found in your inventory.');
          }
          const card = getCardByName(invCard.card_name);
          if (!card) {
            return ephemeralMessage(
              `Card \`${invCard.card_name}\` is not mapped in cardDB.json.`
            );
          }
          const quality = save.difficulty_value
            ? calculateQuality(save.difficulty_value)
            : 0;
          const cardType = card.card_type.toLowerCase();
          const specialKind = detectSpecialCardKind(
            card.reward_category,
            card.card_name
          );
          if (specialKind) {
            return jsonResponse(
              buildSpecialCardModal(specialKind, cardIndex, card.card_name)
            );
          }

          if (cardType === 'selector') {
            const pool = getPoolOptionsForCategory(
              card.reward_category,
              quality
            );
            const subCats = getSubCategories(pool);
            if (pool.length > 25 && subCats.length > 1) {
              return jsonResponse(
                buildSelectorCategoryResponse({
                  cardName: card.card_name,
                  cardIndex,
                  subCategories: subCats,
                  totalOptions: pool.length,
                })
              );
            }
            return jsonResponse(
              buildSelectorPageResponse({
                cardName: card.card_name,
                cardIndex,
                pool,
                page: 0,
              })
            );
          }

          const consumed = await consumeInventoryCard(
            env.DB,
            save.save_id,
            invCard.card_name
          );
          if (!consumed) {
            return ephemeralMessage('You no longer have this card.');
          }

          if (cardType === 'draw') {
            const pool = getPoolOptionsForCategory(
              card.reward_category,
              quality
            );
            const drawn = drawFromPool(pool);
            if (!drawn) {
              return ephemeralMessage('No rewards available for this card.');
            }
            if (drawn.kind === 'tame' || drawn.kind === 'chibi') {
              const res = await grantOrShatterLicense(
                env.DB,
                save.save_id,
                drawn.kind,
                drawn.id,
                drawn.shatterEssence ?? 10
              );
              const summary = res.unlocked
                ? `🆕 Unlocked **${drawn.label}** license!`
                : `✨ Duplicate **${drawn.label}** auto-shattered for **+${res.essenceGained} Primal Essence**!`;
              return jsonResponse(
                buildCardRedeemedResponse({
                  cardName: card.card_name,
                  summary,
                })
              );
            }
            const code = drawn.code ?? '';
            const vaultEntry = code
              ? await addCodeVaultEntry(
                  env.DB,
                  save.save_id,
                  `${card.card_name}: ${drawn.label}`,
                  code
                )
              : undefined;
            return jsonResponse(
              buildCardRedeemedResponse({
                cardName: card.card_name,
                summary: `🎲 Drew **${drawn.label}**!`,
                code: code || undefined,
                vaultId: vaultEntry?.vault_id,
              })
            );
          }

          // Normal card
          const result = redeemNormalCard(card, quality);
          const vaultEntry = result.code
            ? await addCodeVaultEntry(
                env.DB,
                save.save_id,
                result.label,
                result.code
              )
            : undefined;
          return jsonResponse(
            buildCardRedeemedResponse({
              cardName: card.card_name,
              summary: `Redeemed **${card.card_name}**!`,
              code: result.code || undefined,
              vaultId: vaultEntry?.vault_id,
            })
          );
        }

        if (customId.startsWith('card:sel_cat:')) {
          const cardIndex = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
          const subCategory = interaction.data?.values?.[0] ?? 'ALL';
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const invCard = cards[cardIndex];
          if (!invCard) {
            return ephemeralMessage('Card not found in your inventory.');
          }
          const card = getCardByName(invCard.card_name);
          if (!card) {
            return ephemeralMessage('Card definition not found.');
          }
          const quality = save.difficulty_value
            ? calculateQuality(save.difficulty_value)
            : 0;
          const pool = getPoolOptionsForCategory(card.reward_category, quality);
          return jsonResponse(
            buildSelectorPageResponse({
              cardName: card.card_name,
              cardIndex,
              pool,
              page: 0,
              subCategory,
            })
          );
        }

        if (customId.startsWith('card:sel_page:')) {
          const parts = customId.split(':');
          const cardIndex = Number.parseInt(parts[2] ?? '-1', 10);
          const subCategory = parts[3] ?? 'ALL';
          const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const invCard = cards[cardIndex];
          if (!invCard) {
            return ephemeralMessage('Card not found in your inventory.');
          }
          const card = getCardByName(invCard.card_name);
          if (!card) {
            return ephemeralMessage('Card definition not found.');
          }
          const quality = save.difficulty_value
            ? calculateQuality(save.difficulty_value)
            : 0;
          const pool = getPoolOptionsForCategory(card.reward_category, quality);
          return jsonResponse(
            buildSelectorPageResponse({
              cardName: card.card_name,
              cardIndex,
              pool,
              page,
              subCategory,
            })
          );
        }

        if (customId.startsWith('card:sel_pick:')) {
          const parts = customId.split(':');
          const cardIndex = Number.parseInt(parts[2] ?? '-1', 10);
          const selectedId = interaction.data?.values?.[0] ?? '';
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const invCard = cards[cardIndex];
          if (!invCard) {
            return ephemeralMessage('Card not found in your inventory.');
          }
          const card = getCardByName(invCard.card_name);
          if (!card) {
            return ephemeralMessage('Card definition not found.');
          }
          const quality = save.difficulty_value
            ? calculateQuality(save.difficulty_value)
            : 0;
          const pool = getPoolOptionsForCategory(card.reward_category, quality);
          const picked = pool.find((o) => o.id === selectedId);
          if (!picked) {
            return ephemeralMessage('Selected reward not found.');
          }
          const consumed = await consumeInventoryCard(
            env.DB,
            save.save_id,
            invCard.card_name
          );
          if (!consumed) {
            return ephemeralMessage('You no longer have this card.');
          }
          if (picked.kind === 'tame' || picked.kind === 'chibi') {
            const res = await grantOrShatterLicense(
              env.DB,
              save.save_id,
              picked.kind,
              picked.id,
              picked.shatterEssence ?? 10
            );
            const summary = res.unlocked
              ? `🆕 Unlocked **${picked.label}** license!`
              : `✨ Duplicate **${picked.label}** auto-shattered for **+${res.essenceGained} Primal Essence**!`;
            return jsonResponse(
              buildCardRedeemedResponse({
                cardName: card.card_name,
                summary,
              })
            );
          }
          const code = picked.code ?? '';
          const vaultEntry = code
            ? await addCodeVaultEntry(
                env.DB,
                save.save_id,
                `${card.card_name}: ${picked.label}`,
                code
              )
            : undefined;
          return jsonResponse(
            buildCardRedeemedResponse({
              cardName: card.card_name,
              summary: `Selected **${picked.label}**!`,
              code: code || undefined,
              vaultId: vaultEntry?.vault_id,
            })
          );
        }

        if (customId === 'dash:death_plus') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          await incrementDeathCount(env.DB, save.save_id, 1);
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const [admin, chibiIds] = await Promise.all([
            isServerAdmin(interaction, env.DB),
            getOwnedChibiIds(env.DB, updated.save_id),
          ]);
          const passives = calculateChibiPassives(
            chibiIds,
            updated.streak_shields_used,
            updated.free_rerolls_used
          );
          return jsonResponse(
            buildDashboardResponse(updated, displayName, admin, 7, passives)
          );
        }

        if (customId === 'nav:trading') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          return jsonResponse(
            buildTradingResponse({
              cards,
              evoCoins: save.evo_coins,
            })
          );
        }

        if (customId.startsWith('trade:sell_card:')) {
          const idx = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const target = cards[idx];
          if (!target) {
            return ephemeralMessage('Card not found.');
          }
          const result = await sellCardToSystem(
            env.DB,
            save.save_id,
            target.card_name
          );
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const updatedCards = await getInventoryCards(env.DB, updated.save_id);
          return jsonResponse(
            buildTradingResponse({
              cards: updatedCards,
              evoCoins: updated.evo_coins,
              note: result.message,
            })
          );
        }

        if (customId === 'trade:sell_license_menu') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const [tameIds, chibiIds] = await Promise.all([
            getOwnedLicenseIds(env.DB, save.save_id, 'tame'),
            getOwnedLicenseIds(env.DB, save.save_id, 'chibi'),
          ]);
          const options = [
            ...tameIds.map((id) => ({
              type: 'tame' as const,
              id,
              label: getTameById(id)?.name ?? id,
            })),
            ...chibiIds.map((id) => ({
              type: 'chibi' as const,
              id,
              label: getChibiById(id)?.name ?? id,
            })),
          ];
          return jsonResponse(buildSellLicenseSelectResponse(options));
        }

        if (customId === 'trade:sell_license_pick') {
          const raw = interaction.data?.values?.[0] ?? '';
          const [licType, ...rest] = raw.split(':');
          const itemId = rest.join(':');
          if ((licType !== 'tame' && licType !== 'chibi') || !itemId) {
            return ephemeralMessage('Invalid license selected.');
          }
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const result = await sellLicenseToSystem(
            env.DB,
            save.save_id,
            licType,
            itemId
          );
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const updatedCards = await getInventoryCards(env.DB, updated.save_id);
          return jsonResponse(
            buildTradingResponse({
              cards: updatedCards,
              evoCoins: updated.evo_coins,
              note: result.message,
            })
          );
        }

        if (customId === 'trade:listings') {
          const listings = await getOpenListings(env.DB, guildId);
          return jsonResponse(
            buildTradeListingsResponse({ listings, currentUserId: user.id })
          );
        }

        if (customId === 'trade:post_for_sale') {
          return jsonResponse(buildTradeListingModal('for_sale'));
        }

        if (customId === 'trade:post_looking_for') {
          return jsonResponse(buildTradeListingModal('looking_for'));
        }

        if (customId.startsWith('trade:close_listing:')) {
          const listingId = customId.split(':')[2] ?? '';
          await closeTradeListing(env.DB, guildId, user.id, listingId);
          const listings = await getOpenListings(env.DB, guildId);
          return jsonResponse(
            buildTradeListingsResponse({
              listings,
              currentUserId: user.id,
              note: `✅ Closed listing **#${listingId}**.`,
            })
          );
        }

        if (customId === 'trade:direct') {
          const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
          return jsonResponse(
            buildDirectTradesResponse({ trades, currentUserId: user.id })
          );
        }

        if (customId === 'trade:new_offer') {
          return jsonResponse(buildTradeUserSelectResponse());
        }

        if (customId === 'trade:pick_user') {
          const targetUserId = interaction.data?.values?.[0] ?? '';
          if (!targetUserId || targetUserId === user.id) {
            return ephemeralMessage('Please select another player to trade with.');
          }
          return jsonResponse(buildDirectTradeOfferModal(targetUserId));
        }

        if (customId.startsWith('trade:accept:')) {
          const tradeId = customId.split(':')[2] ?? '';
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const res = await acceptDirectTrade(
            env.DB,
            guildId,
            tradeId,
            user.id,
            save.save_id
          );
          const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
          return jsonResponse(
            buildDirectTradesResponse({
              trades,
              currentUserId: user.id,
              note: res.message,
            })
          );
        }

        if (customId.startsWith('trade:cancel:')) {
          const tradeId = customId.split(':')[2] ?? '';
          await cancelDirectTrade(env.DB, guildId, tradeId, user.id);
          const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
          return jsonResponse(
            buildDirectTradesResponse({
              trades,
              currentUserId: user.id,
              note: `Cancelled trade **#${tradeId}**.`,
            })
          );
        }

        if (customId === 'daily:reroll') {
          const [save, settings] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            getGuildSettings(env.DB, guildId),
          ]);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(chibiIds, 0, 0);
          const recharged = calculateRechargedRerollsUsed(
            passives.legendaryCount,
            save.free_rerolls_used,
            save.last_reroll_recharge_at
          );
          const left = Math.max(0, passives.legendaryCount - recharged.nextUsed);
          if (left <= 0) {
            return ephemeralMessage('No Legendary Chibi free rerolls available.');
          }
          const today = getCurrentResetDateKey(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const nextResetIso = getNextResetIso(
            new Date(),
            settings.daily_reset_hour_utc,
            settings.daily_reset_minute_utc
          );
          const { tameOptions, chibiOptions } = rollDailyDraftOptions(today);
          await env.DB.batch([
            env.DB
              .prepare(
                `UPDATE saves
                 SET free_rerolls_used = ?1,
                     last_reroll_recharge_at = COALESCE(last_reroll_recharge_at, ?2),
                     updated_at = datetime('now')
                 WHERE save_id = ?3`
              )
              .bind(recharged.nextUsed + 1, new Date().toISOString(), save.save_id),
            env.DB
              .prepare(
                `INSERT OR REPLACE INTO daily_draft_rolls
                   (save_id, roll_date, tame_option_ids_json, chibi_option_ids_json,
                    tame_picked_ids_json, chibi_picked_ids_json, completed)
                 VALUES (?1, ?2, ?3, ?4, '[]', '[]', 0)`
              )
              .bind(
                save.save_id,
                today,
                JSON.stringify(tameOptions.map((t) => t.id)),
                JSON.stringify(chibiOptions.map((c) => c.id))
              ),
          ]);
          const updated = await getDailyDraftRoll(env.DB, save.save_id, today);
          if (!updated) {
            return ephemeralMessage('Failed to reroll daily draft.');
          }
          return jsonResponse(
            buildDailyRollResponse(
              updated,
              7,
              `🎲 **Free Reroll used!** (${left - 1} left)`,
              nextResetIso,
              left - 1
            )
          );
        }

        if (customId === 'nav:leaderboard' || customId.startsWith('lb:cat:')) {
          const rawCat = customId.startsWith('lb:cat:')
            ? customId.split(':')[2]
            : 'evo_coins';
          const category: LeaderboardCategory =
            rawCat === 'primal_essence' ||
            rawCat === 'streak' ||
            rawCat === 'pursuits' ||
            rawCat === 'deaths'
              ? rawCat
              : 'evo_coins';
          const rows = await getServerLeaderboard(env.DB, guildId, category, 10);
          return jsonResponse(buildLeaderboardResponse(category, rows));
        }

        if (customId.startsWith('lb:inspect:')) {
          const rawCat = customId.split(':')[2];
          const category: LeaderboardCategory =
            rawCat === 'primal_essence' ||
            rawCat === 'streak' ||
            rawCat === 'pursuits' ||
            rawCat === 'deaths'
              ? rawCat
              : 'evo_coins';
          const targetUserId = interaction.data?.values?.[0] ?? '';
          const profile = await getPlayerPublicProfile(
            env.DB,
            guildId,
            targetUserId
          );
          if (!profile) {
            return ephemeralMessage('Player profile not found.');
          }
          return jsonResponse(
            buildLeaderboardProfileResponse(profile, category)
          );
        }

        if (customId === 'nav:vault') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const entries = await getActiveCodeVaultEntries(env.DB, save.save_id);
          return jsonResponse(buildCodeVaultResponse(entries, 7));
        }

        if (customId === 'onboard:kit_copy') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_state !== 'completed') {
            return ephemeralMessage(
              'You must claim your Starter Kit before copying the spawn code.'
            );
          }
          const tame = save.starter_kit_tame_id
            ? getStarterTameById(save.starter_kit_tame_id)
            : undefined;
          const stitched = getStitchedStarterKitCode(
            save.difficulty_value ?? 1,
            tame
          );
          return jsonResponse(buildRawCodeCopyResponse(stitched));
        }

        if (customId.startsWith('vault:copy:')) {
          const vaultId = customId.split(':')[2] ?? '';
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const entries = await getActiveCodeVaultEntries(env.DB, save.save_id);
          const entry = entries.find((e) => e.vault_id === vaultId);
          if (!entry) {
            return ephemeralMessage('Code Vault entry not found or expired.');
          }
          return jsonResponse(buildRawCodeCopyResponse(entry.code));
        }

        if (customId === 'onboard:kit_codes') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_state !== 'completed') {
            return ephemeralMessage(
              'You must claim your Starter Kit before viewing the spawn codes.'
            );
          }
          return jsonResponse(buildStarterKitCodesResponse(save, 4));
        }

        if (customId === 'onboard:kit_claim') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_kit_state === 'denied') {
            return ephemeralMessage(
              'Starter Kit was denied and is permanently unavailable for this save slot.'
            );
          }
          if (save.starter_kit_tame_id) {
            await unlockLicenses(env.DB, save.save_id, 'tame', [
              save.starter_kit_tame_id,
            ]);
          }
          await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
            state: 'completed',
            mapId: save.starter_kit_map_id,
            rerollsUsed: save.starter_kit_rerolls_used,
            tameId: save.starter_kit_tame_id,
          });
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const tame = updated.starter_kit_tame_id
            ? getStarterTameById(updated.starter_kit_tame_id)
            : undefined;
          const stitched = getStitchedStarterKitCode(
            updated.difficulty_value ?? 1,
            tame
          );
          await addCodeVaultEntry(
            env.DB,
            updated.save_id,
            `Starter Kit${tame ? ` (${tame.name})` : ''}`,
            stitched
          );
          return jsonResponse(buildStarterKitCodesResponse(updated, 7));
        }

        if (customId === 'onboard:draft_open') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_draft_completed === 1) {
            return ephemeralMessage(
              'You already completed the Starter Draft Roll for this save.'
            );
          }
          let existing = await getStarterDraftRoll(env.DB, save.save_id);
          if (!existing) {
            const rolled = rollStarterDraftOptions(25);
            const optionIds = rolled.map((t) => t.id);
            await saveStarterDraftRoll(env.DB, save.save_id, optionIds);
            existing = { optionIds, pickedIds: [] };
          }
          const options = existing.optionIds
            .map((id) => getTameById(id))
            .filter((t): t is TameEntry => Boolean(t));
          return jsonResponse(buildStarterDraftResponse(options));
        }

        if (customId === 'onboard:draft_pick') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          if (save.starter_draft_completed === 1) {
            return ephemeralMessage(
              'Starter Draft Roll is already completed for this save.'
            );
          }
          const picked = interaction.data?.values ?? [];
          if (picked.length !== 5) {
            return ephemeralMessage('Please select exactly 5 tame licenses.');
          }
          await completeStarterDraftRoll(env.DB, save.save_id, picked);
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const admin = await isServerAdmin(interaction, env.DB);
          return jsonResponse(
            buildDashboardResponse(updated, displayName, admin, 7)
          );
        }

        return ephemeralMessage(
          `Navigation button \`${customId || 'unknown'}\` is coming soon!`
        );
      }

      // 5 = MODAL_SUBMIT
      if (interaction.type === 5) {
        const customId = interaction.data?.custom_id ?? '';
        const rawValue =
          interaction.data?.components?.[0]?.components?.[0]?.value ?? '';

        if (isAdminCustomId(customId)) {
          const admin = await isServerAdmin(interaction, env.DB);
          if (!admin) {
            return ephemeralMessage(
              'You do not have server admin permission for this action.'
            );
          }
          if (customId === 'admin:modal_reset_time') {
            const match = rawValue.trim().match(/^(\d{1,2}):(\d{2})$/);
            if (!match) {
              return ephemeralMessage(
                '❌ Invalid format. Please enter time as `HH:MM` (e.g. `00:00` or `05:30`).'
              );
            }
            const hour = Number.parseInt(match[1], 10);
            const minute = Number.parseInt(match[2], 10);
            await setGuildDailyResetTime(env.DB, guildId, hour, minute);
            return jsonResponse(
              buildAdminPanelResponse(
                hour,
                minute,
                `✅ Daily reset time updated to **${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} UTC**.`
              )
            );
          }

          const fieldMap = new Map<string, string>();
          for (const row of interaction.data?.components ?? []) {
            for (const comp of row.components ?? []) {
              if (comp.custom_id && comp.value !== undefined) {
                fieldMap.set(comp.custom_id, comp.value.trim());
              }
            }
          }
          const targetUserId = fieldMap.get('target_user_id') || user.id;
          const settings = await getGuildSettings(env.DB, guildId);

          if (
            customId === 'admin:modal_currency' ||
            customId.startsWith('admin:modal_cur:')
          ) {
            const modalTargetId = customId.startsWith('admin:modal_cur:')
              ? customId.split(':')[2] ?? user.id
              : targetUserId;
            const currencyRaw = (fieldMap.get('currency') ?? 'evo_coins').toLowerCase();
            const currency =
              currencyRaw.includes('primal') || currencyRaw.includes('essence')
                ? 'primal_essence'
                : 'evo_coins';
            const amount = Number.parseInt(fieldMap.get('amount') ?? '0', 10);
            if (!Number.isFinite(amount) || amount === 0) {
              return ephemeralMessage('❌ Amount must be a non-zero integer.');
            }
            const res = await adminAdjustCurrency(
              env.DB,
              guildId,
              modalTargetId,
              currency,
              amount
            );
            const label =
              currency === 'evo_coins' ? 'Evo Coins' : 'Primal Essence';
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc,
                `✅ Updated <@${modalTargetId}> (**${res.saveName}**): **${amount > 0 ? `+${amount}` : amount} ${label}** → New balance: **${res.newBalance.toLocaleString()}**`
              )
            );
          }

          if (customId === 'admin:modal_grant_card') {
            const cardName = fieldMap.get('card_name') ?? '';
            const qty = Number.parseInt(fieldMap.get('quantity') ?? '1', 10) || 1;
            const res = await adminGrantCard(
              env.DB,
              guildId,
              targetUserId,
              cardName,
              qty
            );
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc,
                res.message
              )
            );
          }

          if (customId === 'admin:modal_grant_all_cards') {
            const qty = Number.parseInt(fieldMap.get('quantity') ?? '1', 10) || 1;
            const res = await adminGrantAllCards(
              env.DB,
              guildId,
              targetUserId,
              qty
            );
            return jsonResponse(
              buildAdminPanelResponse(
                settings.daily_reset_hour_utc,
                settings.daily_reset_minute_utc,
                `✅ Granted **${qty}×** of all **${res.count}** cards to <@${targetUserId}> (**${res.saveName}**).`
              )
            );
          }
          return ephemeralMessage(
            `Admin modal \`${customId}\` is not yet implemented.`
          );
        }

        if (customId.startsWith('modal:trade_listing:')) {
          const listingType =
            customId.split(':')[2] === 'looking_for'
              ? 'looking_for'
              : 'for_sale';
          const fields = new Map<string, string>();
          for (const row of interaction.data?.components ?? []) {
            for (const comp of row.components ?? []) {
              if (comp.custom_id && comp.value !== undefined) {
                fields.set(comp.custom_id, comp.value.trim());
              }
            }
          }
          const summary = fields.get('item_summary') ?? '';
          const price = Number.parseInt(fields.get('price_coins') ?? '0', 10) || 0;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          await createTradeListing(
            env.DB,
            guildId,
            user.id,
            save.save_id,
            listingType,
            summary,
            price
          );
          const listings = await getOpenListings(env.DB, guildId);
          return jsonResponse(
            buildTradeListingsResponse({
              listings,
              currentUserId: user.id,
              note: `✅ Posted **${listingType === 'for_sale' ? 'For Sale' : 'Looking For'}** listing!`,
            })
          );
        }

        if (customId.startsWith('modal:trade_offer:')) {
          const targetUserId = customId.split(':')[2] ?? '';
          const fields = new Map<string, string>();
          for (const row of interaction.data?.components ?? []) {
            for (const comp of row.components ?? []) {
              if (comp.custom_id && comp.value !== undefined) {
                fields.set(comp.custom_id, comp.value.trim());
              }
            }
          }
          const offerCoins = Number.parseInt(fields.get('offer_coins') ?? '0', 10) || 0;
          const requestCoins = Number.parseInt(fields.get('request_coins') ?? '0', 10) || 0;
          const noteCard = fields.get('offer_card_name') || null;
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const trade = await createDirectTrade(
            env.DB,
            guildId,
            user.id,
            save.save_id,
            targetUserId,
            offerCoins,
            requestCoins,
            noteCard
          );
          const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
          return jsonResponse(
            buildDirectTradesResponse({
              trades,
              currentUserId: user.id,
              note: `✅ Sent trade offer **#${trade.trade_id}** to <@${targetUserId}>.`,
            })
          );
        }

        if (customId.startsWith('modal:special:')) {
          const parts = customId.split(':');
          const kind = parts[2] as SpecialCardKind;
          const cardIndex = Number.parseInt(parts[3] ?? '-1', 10);
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const cards = await getInventoryCards(env.DB, save.save_id);
          const invCard = cards[cardIndex];
          if (!invCard) {
            return ephemeralMessage('Card not found in your inventory.');
          }
          const fields = new Map<string, string>();
          for (const row of interaction.data?.components ?? []) {
            for (const comp of row.components ?? []) {
              if (comp.custom_id && comp.value !== undefined) {
                fields.set(comp.custom_id, comp.value.trim());
              }
            }
          }
          let code = '';
          if (kind === 'crate') {
            code = buildCrateCommand(Number.parseInt(fields.get('skybox_id') ?? '0', 10) || 0);
          } else if (kind === 'level_up') {
            code = buildLevelUpCommand(
              fields.get('stat') ?? 'health',
              Number.parseInt(fields.get('levels') ?? '1', 10) || 1
            );
          } else if (kind === 'level_up_aoe') {
            code = buildLevelUpAoeCommand(
              fields.get('stat') ?? 'health',
              Number.parseInt(fields.get('range') ?? '1000', 10) || 1000,
              Number.parseInt(fields.get('levels') ?? '1', 10) || 1
            );
          } else if (kind === 'time') {
            code = buildTimeCommand(fields.get('time_str') ?? '12:00:00');
          } else if (kind === 'horde') {
            const mode = (fields.get('mode') ?? 'CRATE').toUpperCase() === 'ELEMENT' ? 'ELEMENT' : 'CRATE';
            code = buildHordeCommand(mode, Number.parseInt(fields.get('difficulty') ?? '1', 10) || 1);
          }
          const consumed = await consumeInventoryCard(env.DB, save.save_id, invCard.card_name);
          if (!consumed) {
            return ephemeralMessage('You no longer have this card.');
          }
          const vaultEntry = await addCodeVaultEntry(env.DB, save.save_id, invCard.card_name, code);
          return jsonResponse(
            buildCardRedeemedResponse({
              cardName: invCard.card_name,
              summary: `Generated custom command for **${invCard.card_name}**!`,
              code,
              vaultId: vaultEntry.vault_id,
            })
          );
        }

        if (customId === 'modal:set_difficulty') {
          const parsed = Number.parseFloat(rawValue.trim());
          if (!Number.isFinite(parsed) || parsed <= 0) {
            return ephemeralMessage(
              '❌ Difficulty value must be a positive number (e.g. 5).'
            );
          }
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          await setSaveDifficulty(env.DB, guildId, user.id, save.save_id, parsed);
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const admin = await isServerAdmin(interaction, env.DB);
          return jsonResponse(
            buildDashboardResponse(updated, displayName, admin, 7)
          );
        }

        if (customId.startsWith('modal:save_create:')) {
          const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
          await createSave(env.DB, guildId, user.id, slotNumber, rawValue);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId.startsWith('modal:save_rename:')) {
          const saveId = customId.split(':')[2] ?? '';
          await renameSave(env.DB, guildId, user.id, saveId, rawValue);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }
      }

      return jsonResponse({ error: 'Unhandled interaction type' }, 400);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error.';
      console.error('Interaction error:', err);
      return ephemeralMessage(`❌ ${message}`);
    }
  },
};
