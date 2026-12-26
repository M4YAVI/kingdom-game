import type { WarsEarthHudSnap } from '../game/wars/WarsEarthEngine';
import { KINGDOMS, KINGDOM_ORDER, formatTroops, type KingdomId } from '../game/wars/earthKingdoms';
import type { ChronicleKind, DiplomaticStance } from '../game/wars/diplomacy';

const STANCE_BADGE: Record<DiplomaticStance, { label: string; cls: string }> = {
  allied: { label: 'ALLY', cls: 'border-blue-400/60 bg-blue-500/25 text-blue-200' },
  vassal: { label: 'VASSAL', cls: 'border-cyan-400/60 bg-cyan-500/25 text-cyan-200' },
  trade: { label: 'TRADE', cls: 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200' },
  neutral: { label: 'NEUTRAL', cls: 'border-zinc-500/60 bg-zinc-700/35 text-zinc-200' },
  hostile: { label: 'HOSTILE', cls: 'border-amber-400/60 bg-amber-500/25 text-amber-200' },
  war: { label: 'AT WAR', cls: 'border-red-400/70 bg-red-600/35 text-red-200' },
};

const CHRONICLE_COL: Record<ChronicleKind, string> = {
  war: 'text-red-300',
  raid: 'text-orange-400 font-semibold',
  alliance: 'text-blue-300',
  betrayal: 'text-rose-400 font-bold',
  rebellion: 'text-orange-300 font-bold',
  plague: 'text-lime-300',
  drought: 'text-amber-300',
  zombie: 'text-emerald-400 font-bold',
  conquest: 'text-sky-200',
};

const BTN =
  'rounded border border-white/20 bg-white/5 px-2 py-1 text-[11px] font-bold transition enabled:hover:border-blue-300 enabled:hover:bg-blue-500/20 disabled:opacity-35';

export function DiplomacyPanel({
  hud,
  onAction,
  onRecruitSpy,
  onSpyOp,
  onBombard,
  onClose,
}: {
  hud: WarsEarthHudSnap;
  onAction: (kind: 'gift' | 'trade' | 'alliance' | 'vassal' | 'war' | 'aid', id: KingdomId) => void;
  onRecruitSpy: () => void;
  onSpyOp: (op: 'intel' | 'sabotage' | 'poison' | 'assassinate', id: KingdomId) => void;
  onBombard: (id: KingdomId) => void;
  onClose: () => void;
}) {
  const { relations, chronicle, activeCrises } = hud.diplomacy;
  const rivals = KINGDOM_ORDER.filter((id) => id !== 'valerion' && relations[id].fortCount > 0).sort(
    (a, b) => relations[b].totalTroops - relations[a].totalTroops,
  );

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-xl border border-blue-400/35 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <div className="font-display text-2xl font-bold tracking-wider text-blue-300">
              WORLD DIPLOMACY & IMPERIAL COUNCIL
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-4 text-xs text-zinc-300">
              <span>
                Your Crown: <strong className="text-blue-300">{formatTroops(hud.ourTotalTroops)} troops</strong> ({hud.fortsOwned} forts)
              </span>
              <span>
                Treasury: <strong className="text-emerald-300">{hud.money.toLocaleString()} gold</strong>
              </span>
              <span>
                Spies: <strong className="text-purple-300">{hud.extras.spies.spies}</strong>
              </span>
              <span>
                Warships: <strong className="text-sky-300">{hud.extras.fleet.galleys + hud.extras.fleet.frigates}</strong>
              </span>
              {activeCrises.drought > 0 && <span className="text-amber-300">Droughts: {activeCrises.drought}</span>}
              {activeCrises.plague > 0 && <span className="text-lime-300">Plagues: {activeCrises.plague}</span>}
              {activeCrises.zombie > 0 && <span className="text-emerald-400 font-bold">Zombie Outbreaks: {activeCrises.zombie}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onRecruitSpy}
              disabled={hud.money < 300}
              className="rounded-md border border-purple-400/50 bg-purple-950/70 px-3 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-800/70 disabled:opacity-40"
            >
              + Recruit Spy (300g)
            </button>
            <button
              onClick={onClose}
              className="rounded-md border border-white/25 px-3 py-1.5 text-sm font-semibold hover:bg-white/15"
            >
              Close (P)
            </button>
          </div>
        </div>

        <div className="mt-4 grid min-h-0 flex-1 gap-5 lg:grid-cols-[2fr_1fr]">
          <div className="min-h-0 overflow-y-auto pr-1">
            <div className="space-y-2">
              {rivals.map((id) => {
                const k = KINGDOMS[id];
                const r = relations[id];
                const badge = STANCE_BADGE[r.stance];
                const isAlly = r.stance === 'allied' || r.stance === 'vassal';
                const isBlack = k.color === '#18181b' || k.color === '#3f3f46';
                return (
                  <div
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5"
                  >
                    <div className="flex min-w-[230px] flex-1 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sm font-bold ${
                          isBlack ? 'border border-zinc-400 text-white' : 'text-black'
                        }`}
                        style={{ backgroundColor: k.color }}
                      >
                        {k.emblem}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{k.name}</span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {r.betrayed && (
                            <span className="rounded bg-rose-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                              TRAITOR
                            </span>
                          )}
                          {r.crisisCount > 0 && (
                            <span className="rounded bg-amber-900/70 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                              {r.crisisCount} CRISIS
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {k.rulerName} ({k.personality}) ·{' '}
                          <span className="font-semibold text-zinc-200">{formatTroops(r.totalTroops)} troops</span> ·{' '}
                          {r.fortCount} forts · Relation{' '}
                          <span className={r.relation >= 20 ? 'text-emerald-300' : r.relation <= -20 ? 'text-red-300' : 'text-zinc-200'}>
                            {r.relation >= 0 ? `+${Math.round(r.relation)}` : Math.round(r.relation)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        className={BTN}
                        disabled={hud.money < 400}
                        onClick={() => onAction('gift', id)}
                        title="Send 400 gold to improve relations (+22)"
                      >
                        Gift 400g
                      </button>
                      {!isAlly && r.stance !== 'trade' && (
                        <button
                          className={BTN}
                          disabled={r.stance === 'war' || r.relation < 0}
                          onClick={() => onAction('trade', id)}
                        >
                          Trade
                        </button>
                      )}
                      {!isAlly && (
                        <button
                          className={BTN}
                          disabled={r.stance === 'war' || r.relation < 28}
                          onClick={() => onAction('alliance', id)}
                        >
                          Ally
                        </button>
                      )}
                      {isAlly && (
                        <button
                          className="rounded border border-blue-400/60 bg-blue-600/30 px-2 py-1 text-[11px] font-bold text-blue-100 hover:bg-blue-500/45"
                          onClick={() => onAction('aid', id)}
                        >
                          Call Troops
                        </button>
                      )}
                      {r.stance !== 'vassal' && (
                        <button
                          className={BTN}
                          onClick={() => onAction('vassal', id)}
                          title="Requires 2.2x their army strength"
                        >
                          Vassalize
                        </button>
                      )}
                      {r.stance !== 'war' && (
                        <button
                          className="rounded border border-red-400/50 bg-red-950/60 px-2 py-1 text-[11px] font-bold text-red-200 hover:bg-red-800/70"
                          onClick={() => onAction('war', id)}
                        >
                          War
                        </button>
                      )}
                      <button
                        className="rounded border border-purple-400/40 bg-purple-950/50 px-2 py-1 text-[11px] font-bold text-purple-200 hover:bg-purple-800/60 disabled:opacity-35"
                        disabled={hud.extras.spies.spies < 1 || hud.money < 250}
                        onClick={() => onSpyOp('sabotage', id)}
                        title="Spy sabotages fort gate & garrison (-22%)"
                      >
                        Sabotage
                      </button>
                      <button
                        className="rounded border border-fuchsia-400/40 bg-fuchsia-950/50 px-2 py-1 text-[11px] font-bold text-fuchsia-200 hover:bg-fuchsia-800/60 disabled:opacity-35"
                        disabled={hud.extras.spies.spies < 1 || hud.money < 250}
                        onClick={() => onSpyOp('assassinate', id)}
                        title="Assassinate rival King to spark civil war"
                      >
                        Assassinate
                      </button>
                      <button
                        className="rounded border border-sky-400/40 bg-sky-950/50 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-800/60 disabled:opacity-35"
                        disabled={hud.extras.fleet.galleys + hud.extras.fleet.frigates < 1 || hud.money < 200}
                        onClick={() => onBombard(id)}
                        title="Naval bombardment & coastal blockade (200g)"
                      >
                        Bombard
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex min-h-0 flex-col rounded-lg border border-white/10 bg-black/50 p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">
              World Chronicle (Wars, Betrayals & Crises)
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {chronicle.map((c) => (
                <div key={c.id} className="border-b border-white/5 pb-1.5 leading-snug">
                  <span className="mr-1.5 tabular-nums text-[10px] text-zinc-500">
                    [{Math.floor(c.time / 60)}m]
                  </span>
                  <span className={CHRONICLE_COL[c.kind]}>{c.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
