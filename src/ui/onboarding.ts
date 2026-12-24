import type { SaveSlot } from '../db/saves';
import { calculateMaxWildLevel, calculateQuality } from '../game/quality';
import type { TameEntry } from '../game/starter-draft';
import {
  getStarterMapById,
  getStarterMaps,
  getStarterTameById,
  getStitchedStarterKitCode,
  MAX_STARTER_REROLLS,
} from '../game/starter-kit';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildDifficultyModal() {
  return {
    type: 9, // MODAL
    data: {
      custom_id: 'modal:set_difficulty',
      title: 'Set In-Game Difficulty Value',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4, // TextInput
              custom_id: 'difficulty_value',
              label: 'Difficulty Value (e.g. 5 or 6)',
              style: 1,
              min_length: 1,
              max_length: 8,
              required: true,
              placeholder: 'e.g. 5 (Max wild level = value × 25)',
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterKitOfferResponse(save: SaveSlot) {
  const diff = save.difficulty_value ?? 1;
  const quality = calculateQuality(diff);
  const maxWild = calculateMaxWildLevel(diff);

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x2ecc71,
          components: [
            {
              type: 10,
              content:
                `## 🎒 Starter Kit — Slot ${save.slot_number} (${save.name})\n` +
                `**Difficulty:** ${diff} | **Max Wild Level:** ${maxWild} | **Quality:** ${quality}\n\n` +
                `Would you like to **Accept** your one-time Starter Kit?\n` +
                `*(⚠️ If you **Deny**, the Starter Kit is gone forever for this save slot.)*`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 3, // Success
                  label: 'Accept Starter Kit',
                  custom_id: 'onboard:kit_accept',
                },
                {
                  type: 2,
                  style: 4, // Danger
                  label: 'Deny Forever',
                  custom_id: 'onboard:kit_deny_ask',
                },
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterKitDenyConfirmResponse() {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe74c3c,
          components: [
            {
              type: 10,
              content:
                `## ⚠️ Confirm Deny Starter Kit\n` +
                `Are you sure? If you deny the Starter Kit, it will be **permanently unavailable** for this save slot.`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 4,
                  label: 'Yes, Deny Forever',
                  custom_id: 'onboard:kit_deny_confirm',
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Cancel',
                  custom_id: 'onboard:kit_open',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterKitMapSelectResponse() {
  const maps = getStarterMaps();
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x3498db,
          components: [
            {
              type: 10,
              content:
                `## 🗺️ Choose Your Starter Map\n` +
                `Select a map (or **Random**) to roll your Starter Tame.\n` +
                `*(Aberration & Genesis 1 use the restricted flyer-free pool.)*`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 3, // StringSelect
                  custom_id: 'onboard:kit_map',
                  placeholder: 'Select your map...',
                  options: [
                    ...maps.map((m) => ({
                      label: m.name,
                      value: m.id,
                    })),
                    {
                      label: '🎲 Random Map',
                      value: 'random',
                      description: 'Pick one of the 7 maps randomly',
                    },
                  ],
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterKitRollResponse(save: SaveSlot) {
  const map = save.starter_kit_map_id
    ? getStarterMapById(save.starter_kit_map_id)
    : undefined;
  const tame = save.starter_kit_tame_id
    ? getStarterTameById(save.starter_kit_tame_id)
    : undefined;
  const rerollsLeft = Math.max(
    0,
    MAX_STARTER_REROLLS - save.starter_kit_rerolls_used
  );
  const diff = save.difficulty_value ?? 1;
  const maxWild = calculateMaxWildLevel(diff);

  const actionButtons: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: 3,
      label: 'Claim Kit & Unlock License',
      custom_id: 'onboard:kit_claim',
    },
  ];
  if (rerollsLeft > 0) {
    actionButtons.push({
      type: 2,
      style: 1,
      label: `Reroll Tame (${rerollsLeft} left)`,
      custom_id: 'onboard:kit_reroll',
    });
  }

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x2ecc71,
          components: [
            {
              type: 10,
              content:
                `## 🦖 Your Starter Kit Roll\n` +
                `**Map:** ${map?.name ?? 'Unknown'}\n` +
                `**Starter Tame:** **${tame?.name ?? 'Unknown'}** (Level ${maxWild})\n` +
                `**Rerolls Remaining:** ${rerollsLeft}/${MAX_STARTER_REROLLS}\n\n` +
                `Includes: Flak Armor Set, Metal Pickaxe, Metal Hatchet, Spyglass, Sword, Crossbow, and 100 Tranq Arrows.`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: actionButtons,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterKitCodesResponse(
  save: SaveSlot,
  responseType: 4 | 7 = 4
) {
  const diff = save.difficulty_value ?? 1;
  const tame = save.starter_kit_tame_id
    ? getStarterTameById(save.starter_kit_tame_id)
    : undefined;
  const stitched = getStitchedStarterKitCode(diff, tame);

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x9b59b6,
          components: [
            {
              type: 10,
              content:
                `## ✅ Starter Kit Claimed — Spawn Codes\n` +
                `Discord cannot auto-copy to your clipboard — please copy the code below manually (or tap **Copy Code** to get just the plain code):\n\n` +
                `${stitched}\n\n` +
                `⚠️ **Important:** If you dismiss this panel before copying, you may miss it here—` +
                `a backup has been saved in your **Code Vault** for **24 hours**!`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 3,
                  label: 'Copy Code',
                  custom_id: 'onboard:kit_copy',
                },
                {
                  type: 2,
                  style: 1,
                  label: 'Open Code Vault',
                  custom_id: 'nav:vault',
                },
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildStarterDraftResponse(options: TameEntry[]) {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xf1c40f,
          components: [
            {
              type: 10,
              content:
                `## 🎲 Starter Draft Roll (Pick 5 of ${options.length})\n` +
                `Choose **exactly 5** tame licenses to unlock for this save slot.\n` +
                `*(Weighted by game stage: Early > Midgame > Endgame.)*`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 3, // StringSelect (multi)
                  custom_id: 'onboard:draft_pick',
                  placeholder: 'Select 5 starter tame licenses...',
                  min_values: 5,
                  max_values: 5,
                  options: options.slice(0, 25).map((t) => ({
                    label: t.name.slice(0, 100),
                    value: t.id,
                    description: `${t.gameStage} • ${t.role}`.slice(0, 100),
                  })),
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
