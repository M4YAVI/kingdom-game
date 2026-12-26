import {
  KINGDOMS,
  KINGDOM_ORDER,
  formatTroops,
  type CrisisKind,
  type KingdomFort,
  type KingdomId,
  type RulerPersonality,
} from './earthKingdoms';
import { arcDegrees } from '../countries';

export type DiplomaticStance = 'war' | 'hostile' | 'neutral' | 'trade' | 'allied' | 'vassal';

export type ChronicleKind =
  | 'war'
  | 'raid'
  | 'alliance'
  | 'betrayal'
  | 'rebellion'
  | 'plague'
  | 'drought'
  | 'zombie'
  | 'conquest';

export interface ChronicleEntry {
  id: number;
  time: number;
  text: string;
  kind: ChronicleKind;
}

export interface KingdomRelation {
  id: KingdomId;
  stance: DiplomaticStance;
  /** -100 (blood feud) to +100 (unbreakable bond) */
  relation: number;
  betrayed: boolean;
  truceUntil: number;
  /** AI kingdom treasury & strategic warchest */
  treasury: number;
  /** Live sum of garrisons + field reserves across all forts held by this kingdom */
  totalTroops: number;
  fortCount: number;
  /** Number of forts currently suffering a crisis */
  crisisCount: number;
}

export interface DiplomacySnapshot {
  relations: Record<KingdomId, KingdomRelation>;
  chronicle: ChronicleEntry[];
  activeCrises: { drought: number; plague: number; zombie: number };
}

const PERSONALITY_BASE_REL: Record<RulerPersonality, number> = {
  diplomat: 22,
  merchant: 16,
  fortress: 4,
  opportunist: -4,
  expansionist: -16,
  ruthless: -34,
};

const BETRAYAL_BIAS: Record<RulerPersonality, number> = {
  opportunist: 0.42,
  ruthless: 0.36,
  expansionist: 0.22,
  merchant: 0.12,
  fortress: 0.08,
  diplomat: 0.04,
};

export function createInitialRelations(forts: readonly KingdomFort[]): Record<KingdomId, KingdomRelation> {
  const out = {} as Record<KingdomId, KingdomRelation>;
  for (const id of KINGDOM_ORDER) {
    const def = KINGDOMS[id];
    const rel = id === 'valerion' ? 100 : PERSONALITY_BASE_REL[def.personality];
    const stance: DiplomaticStance =
      id === 'valerion'
        ? 'allied'
        : id === 'ashenheim' || id === 'blackhorde'
          ? 'war'
          : rel >= 18
            ? 'trade'
            : rel <= -25
              ? 'hostile'
              : 'neutral';
    out[id] = {
      id,
      stance,
      relation: rel,
      betrayed: false,
      truceUntil: 0,
      treasury: 5_000,
      totalTroops: 0,
      fortCount: 0,
      crisisCount: 0,
    };
  }
  syncKingdomStats(out, forts);
  return out;
}

export function syncKingdomStats(
  relations: Record<KingdomId, KingdomRelation>,
  forts: readonly KingdomFort[],
): { drought: number; plague: number; zombie: number } {
  for (const id of KINGDOM_ORDER) {
    relations[id].totalTroops = 0;
    relations[id].fortCount = 0;
    relations[id].crisisCount = 0;
  }
  const active = { drought: 0, plague: 0, zombie: 0 };
  for (const f of forts) {
    const r = relations[f.kingdom];
    if (!r) continue;
    r.fortCount++;
    r.totalTroops += Math.round(f.garrison);
    if (f.crisis !== 'none') {
      r.crisisCount++;
      active[f.crisis]++;
    }
  }
  return active;
}

export function isFriendlyStance(s: DiplomaticStance): boolean {
  return s === 'allied' || s === 'vassal';
}

export function isHostileStance(s: DiplomaticStance): boolean {
  return s === 'war' || s === 'hostile';
}

/**
 * Evaluate whether an AI ally decides to betray the player.
 * Opportunist & ruthless kings betray when you are starving, plagued, or overextended.
 */
export function shouldAiBetray(
  rel: KingdomRelation,
  playerTroops: number,
  playerFood: number,
  playerCrisisCount: number,
  rnd: () => number,
): boolean {
  if (rel.id === 'valerion' || !isFriendlyStance(rel.stance)) return false;
  const def = KINGDOMS[rel.id];
  const bias = BETRAYAL_BIAS[def.personality];
  const weakness =
    (playerFood < 60 ? 0.25 : 0) +
    (playerCrisisCount > 0 ? 0.22 : 0) +
    (rel.totalTroops > playerTroops * 1.4 ? 0.22 : 0) +
    (rel.relation < 35 ? 0.25 : -0.15);
  const chance = Math.max(0.01, Math.min(0.65, bias * (0.45 + weakness)));
  return rnd() < chance * 0.28;
}

/**
 * Compute distance in arc degrees between two forts.
 */
export function fortDistance(a: KingdomFort, b: KingdomFort): number {
  return arcDegrees(a.lon, a.lat, b.lon, b.lat);
}

/**
 * Pick a realistic systemic crisis to erupt somewhere in the world (Drought, Plague, or Zombie Outbreak).
 */
export function triggerRandomCrisis(
  forts: KingdomFort[],
  rnd: () => number,
): { fort: KingdomFort; crisis: CrisisKind; headline: string } | null {
  const healthy = forts.filter((f) => f.crisis === 'none');
  if (!healthy.length) return null;

  const roll = rnd();
  let crisis: CrisisKind;
  let fort: KingdomFort;

  if (roll < 0.42) {
    // Drought tends to strike dry/warm or heavily farmed provinces
    crisis = 'drought';
    const warm = healthy.filter((f) => Math.abs(f.lat) < 42);
    const pool = warm.length ? warm : healthy;
    fort = pool[Math.floor(rnd() * pool.length)];
    fort.crisis = 'drought';
    fort.crisisTimer = 110 + rnd() * 70;
    fort.crop = Math.max(0.08, fort.crop * 0.35);
    return {
      fort,
      crisis,
      headline: `SEVERE DROUGHT STRIKES ${fort.name} (${KINGDOMS[fort.kingdom].short})! CROPS WITHER.`,
    };
  }

  if (roll < 0.78) {
    // Plague strikes dense capitals & trade hubs
    crisis = 'plague';
    const dense = healthy.filter((f) => f.isCapital || f.population > 40_000);
    const pool = dense.length ? dense : healthy;
    fort = pool[Math.floor(rnd() * pool.length)];
    fort.crisis = 'plague';
    fort.crisisTimer = 125 + rnd() * 75;
    return {
      fort,
      crisis,
      headline: `BLACK PLAGUE ERUPTS IN ${fort.name} (${KINGDOMS[fort.kingdom].short})!`,
    };
  }

  // Zombie outbreak erupts near Ashenheim/Siberia or from a plagued/high-unrest fort
  crisis = 'zombie';
  const plagued = forts.filter((f) => f.crisis === 'plague');
  const pool = plagued.length ? plagued : healthy.filter((f) => f.kingdom === 'ashenheim' || f.lon > 40);
  const pickPool = pool.length ? pool : healthy;
  fort = pickPool[Math.floor(rnd() * pickPool.length)];
  fort.crisis = 'zombie';
  fort.crisisTimer = 160 + rnd() * 90;
  fort.garrison = Math.max(fort.garrison, 4_500);
  return {
    fort,
    crisis,
    headline: `ZOMBIE OUTBREAK IN ${fort.name}! THE DEAD RISE (${formatTroops(fort.garrison)} UNDEAD)!`,
  };
}
