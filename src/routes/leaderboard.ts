import {
  getPlayerPublicProfile,
  getServerLeaderboard,
  type LeaderboardCategory,
} from '../db/leaderboard';
import {
  buildLeaderboardProfileResponse,
  buildLeaderboardResponse,
} from '../ui/leaderboard';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

function parseCategory(raw: string | undefined): LeaderboardCategory {
  return raw === 'primal_essence' ||
    raw === 'streak' ||
    raw === 'pursuits' ||
    raw === 'deaths'
    ? raw
    : 'evo_coins';
}

export async function handleLeaderboardComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, customId } = ctx;

  if (customId === 'nav:leaderboard' || customId.startsWith('lb:cat:')) {
    const rawCat = customId.startsWith('lb:cat:')
      ? customId.split(':')[2]
      : 'evo_coins';
    const category = parseCategory(rawCat);
    const rows = await getServerLeaderboard(env.DB, guildId, category, 10);
    return jsonResponse(buildLeaderboardResponse(category, rows));
  }

  if (customId.startsWith('lb:inspect:')) {
    const category = parseCategory(customId.split(':')[2]);
    const targetUserId = interaction.data?.values?.[0] ?? '';
    const profile = await getPlayerPublicProfile(env.DB, guildId, targetUserId);
    if (!profile) {
      return ephemeralMessage('Player profile not found.');
    }
    return jsonResponse(buildLeaderboardProfileResponse(profile, category));
  }

  return null;
}
