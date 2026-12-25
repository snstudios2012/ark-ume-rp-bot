import calendarData from '../../docs/raw/dailyPursuitsCalendar.json';
import pursuitsDbData from '../../docs/raw/pursuitsDB.json';

export interface PursuitEntry {
  pursuit_id: string;
  pursuit_name: string;
  pursuit_type: string;
  category: string;
  card_reward: string;
  item_reward: string;
  coin_reward: number;
}

export interface CalendarPursuitEntry {
  date: string;
  pursuit_name: string;
  pursuit_type: string;
  reward: string;
  evo_coins: number;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const pursuits = pursuitsDbData as PursuitEntry[];
const calendar = calendarData as CalendarPursuitEntry[];

export function normalizeCardReward(reward: string | null | undefined): string | null {
  if (!reward) return null;
  const trimmed = reward.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none') return null;
  return trimmed;
}

export function getCalendarDateString(date: Date = new Date()): string {
  const month = MONTHS[date.getUTCMonth()];
  const day = String(date.getUTCDate()).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${month} ${day}, ${year}`;
}

export function getUtcWeekKey(date: Date = new Date()): string {
  const temp = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getTodaysDailyPursuit(date: Date = new Date()): CalendarPursuitEntry | null {
  const target = getCalendarDateString(date);
  return calendar.find((e) => e.date === target) ?? calendar[0] ?? null;
}

export function getAlternativeDailyPursuit(
  currentName: string
): CalendarPursuitEntry | null {
  const pool = calendar.filter((e) => e.pursuit_name !== currentName);
  if (pool.length === 0) return calendar[0] ?? null;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? null;
}

export function getMonthlyCalendarEntries(date: Date = new Date()): CalendarPursuitEntry[] {
  const prefix = `${MONTHS[date.getUTCMonth()]} `;
  const suffix = `, ${date.getUTCFullYear()}`;
  return calendar.filter((e) => e.date.startsWith(prefix) && e.date.endsWith(suffix));
}

export function getRegularPursuits(): PursuitEntry[] {
  return pursuits.filter(
    (p) =>
      p.pursuit_type.toLowerCase() !== 'daily' &&
      p.pursuit_type.toLowerCase() !== 'weekly'
  );
}

export function getRegularPursuitCategories(): string[] {
  const seen = new Set<string>();
  for (const p of getRegularPursuits()) {
    if (p.category) seen.add(p.category);
  }
  return [...seen];
}

export function getRegularPursuitById(pursuitId: string): PursuitEntry | undefined {
  return getRegularPursuits().find((p) => p.pursuit_id === pursuitId);
}

export function getWeeklyPursuit(): PursuitEntry {
  const found = pursuits.find((p) => p.pursuit_type.toLowerCase() === 'weekly');
  return (
    found ?? {
      pursuit_id: 'WP-01',
      pursuit_name: 'Complete your Weekly RP Challenge',
      pursuit_type: 'Weekly',
      category: 'WEEKLY',
      card_reward: 'Blueprint Selector Card',
      item_reward: 'None',
      coin_reward: 0,
    }
  );
}

export function calculateDailyPursuitCoins(
  baseCoins: number,
  streakMultiplier: number,
  chibiBonusPct = 0,
  dailyPassiveCoins = 0
): number {
  const multiplied = baseCoins * streakMultiplier * (1 + chibiBonusPct / 100);
  return Math.round(multiplied) + dailyPassiveCoins;
}
