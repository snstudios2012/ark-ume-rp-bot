export type LeaderboardCategory =
  | 'evo_coins'
  | 'primal_essence'
  | 'streak'
  | 'pursuits'
  | 'deaths';

export interface LeaderboardRow {
  user_id: string;
  save_id: string;
  name: string;
  evo_coins: number;
  primal_essence: number;
  streak: number;
  max_streak: number;
  death_count: number;
  pursuits_completed: number;
  score: number;
}

export async function getServerLeaderboard(
  db: D1Database,
  guildId: string,
  category: LeaderboardCategory,
  limit = 10
): Promise<LeaderboardRow[]> {
  let orderCol = 's.evo_coins';
  switch (category) {
    case 'primal_essence':
      orderCol = 's.primal_essence';
      break;
    case 'streak':
      orderCol = 's.streak';
      break;
    case 'deaths':
      orderCol = 's.death_count';
      break;
    case 'pursuits':
      orderCol = 'pursuits_completed';
      break;
  }

  const result = await db
    .prepare(
      `SELECT
         s.user_id,
         s.save_id,
         s.name,
         s.evo_coins,
         s.primal_essence,
         s.streak,
         s.max_streak,
         s.death_count,
         (
           SELECT COUNT(*)
           FROM pursuit_completions pc
           WHERE pc.save_id = s.save_id AND pc.pursuit_type = 'regular'
         ) AS pursuits_completed,
         ${orderCol === 'pursuits_completed' ? `(SELECT COUNT(*) FROM pursuit_completions pc WHERE pc.save_id = s.save_id AND pc.pursuit_type = 'regular')` : orderCol} AS score
       FROM saves s
       WHERE s.guild_id = ?1 AND s.is_active = 1
       ORDER BY score DESC, s.updated_at ASC
       LIMIT ?2`
    )
    .bind(guildId, limit)
    .all<LeaderboardRow>();

  return result.results ?? [];
}

export async function getPlayerPublicProfile(
  db: D1Database,
  guildId: string,
  targetUserId: string
): Promise<LeaderboardRow | null> {
  return db
    .prepare(
      `SELECT
         s.user_id,
         s.save_id,
         s.name,
         s.evo_coins,
         s.primal_essence,
         s.streak,
         s.max_streak,
         s.death_count,
         (
           SELECT COUNT(*)
           FROM pursuit_completions pc
           WHERE pc.save_id = s.save_id AND pc.pursuit_type = 'regular'
         ) AS pursuits_completed,
         s.evo_coins AS score
       FROM saves s
       WHERE s.guild_id = ?1 AND s.user_id = ?2 AND s.is_active = 1
       LIMIT 1`
    )
    .bind(guildId, targetUserId)
    .first<LeaderboardRow>();
}
