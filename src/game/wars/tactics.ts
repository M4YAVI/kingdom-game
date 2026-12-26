/** Battle formations. Offsets are metres forward (f) and to the right (r) of the army's anchor. */
export type FormationId = 'line' | 'wall' | 'wedge' | 'crescent';
export type ArmyGroup = 'all' | 'infantry' | 'archers' | 'cavalry';
export interface Slot { f: number; r: number }

export interface FormationSpec { id: FormationId; name: string; hint: string; /** Damage taken. */ resist: number; might: number; pace: number }
export const FORMATIONS: readonly FormationSpec[] = [
  { id: 'line', name: 'Battle line', hint: 'Balanced, archers behind', resist: 1, might: 1, pace: 1 },
  { id: 'wall', name: 'Shield wall', hint: 'Takes 28% less damage, slow', resist: 0.72, might: 0.94, pace: 0.7 },
  { id: 'wedge', name: 'Wedge', hint: 'Hits 18% harder, exposed', resist: 1.12, might: 1.18, pace: 1.15 },
  { id: 'crescent', name: 'Crescent', hint: 'Wings forward to encircle', resist: 1, might: 1.06, pace: 1 },
];

const centred = (i: number, n: number, gap: number) => (i - (n - 1) / 2) * gap;

function rows(count: number, width: number, gap: number, depth: number, f0: number): Slot[] {
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / width);
    const n = Math.min(width, count - row * width);
    return { f: f0 - row * depth, r: centred(i % width, n, gap) };
  });
}

export function formationSlots(kind: FormationId, melee: number, ranged: number, cavalry: number): { melee: Slot[]; ranged: Slot[]; cavalry: Slot[] } {
  let front: Slot[];
  if (kind === 'wedge') {
    front = [];
    for (let row = 0; front.length < melee; row++) {
      const n = Math.min(row * 2 + 1, 9, melee - front.length);
      for (let i = 0; i < n; i++) front.push({ f: 3 - row * 1.7, r: centred(i, n, 1.7) });
    }
  } else if (kind === 'wall') front = rows(melee, 9, 1.2, 1.25, 1);
  else {
    front = rows(melee, 10, 1.9, 1.9, 0.5);
    for (const s of front) s.r += Math.sign(s.r) * 0.9; // lane for the commander
    if (kind === 'crescent') for (const s of front) s.f += Math.min(6, s.r * s.r * 0.07);
  }
  const back = Math.min(0, ...front.map((s) => s.f));
  const half = Math.max(5, ...front.map((s) => Math.abs(s.r)));
  return {
    melee: front,
    ranged: rows(ranged, 8, 2.1, 1.8, back - 2.4),
    cavalry: Array.from({ length: cavalry }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return { f: (kind === 'crescent' ? 5 : 0.2) - Math.floor(i / 4) * 3, r: side * (half + 3 + (Math.floor(i / 2) % 2) * 2.6) };
    }),
  };
}
