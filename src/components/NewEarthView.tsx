import { useEffect, useRef, useState } from 'react';
import {
  MAX_VETERANCY,
  RECRUITS,
  recruitOptionFor,
  WarsEarthEngine,
  type SpectatorCamMode,
  type WarsEarthHudSnap,
} from '../game/wars/WarsEarthEngine';
import {
  TABS_FACTIONS,
  UNIT_CATEGORIES,
  UNIT_SPECS,
  UNIT_TYPES,
  type TabsFaction,
  type UnitCategory,
  type UnitType,
} from '../game/wars/units';
import { FORMATIONS, type ArmyGroup } from '../game/wars/tactics';
import { WarMap } from './WarMap';
import { KingdomPanel } from './KingdomPanel';
import { DiplomacyPanel } from './DiplomacyPanel';
import { TabsSandboxBar } from './TabsSandboxBar';
import { FarmFrenzyView } from './FarmFrenzyView';
import type { KingdomLiveContext } from '../game/farm/farmTypes';
import { formatTroops } from '../game/wars/earthKingdoms';
import { BOMB_SPECS, type Settings, type Stats } from '../game/types';

function AllWarriorsDrawer({
  onPlayAs,
  onSpawnAlly,
  onSpawnEnemy,
  onClose,
}: {
  onPlayAs: (u: UnitType) => void;
  onSpawnAlly: (u: UnitType) => void;
  onSpawnEnemy: (u: UnitType) => void;
  onClose: () => void;
}) {
  const [cat, setCat] = useState<UnitCategory>('all');
  const [q, setQ] = useState('');
  const filtered = UNIT_TYPES.filter((u) => {
    const sp = UNIT_SPECS[u];
    if (cat !== 'all' && sp.category !== cat) return false;
    if (q && !sp.name.toLowerCase().includes(q.toLowerCase()) && !sp.era.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-2xl border border-amber-400/35 bg-zinc-950/95 p-5 shadow-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display text-2xl font-bold tracking-wider text-amber-300">
              ALL {UNIT_TYPES.length} WARS WARRIORS (EXACT GITHUB COPY)
            </div>
            <div className="text-xs text-zinc-400">
              Play as any warrior, summon allies, or drop enemies right in front of you.
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-white/20"
          >
            Close (U)
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          {UNIT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                cat === c.id ? 'border-amber-400 bg-amber-600/40 text-white' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
              }`}
            >
              {c.label}
            </button>
          ))}
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search warrior or era..."
            className="ml-auto w-56 rounded-lg border border-white/15 bg-black/60 px-3 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400"
          />
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
          {filtered.map((u) => {
            const sp = UNIT_SPECS[u];
            return (
              <div key={u} className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="text-xs font-bold text-zinc-100">{sp.name}</div>
                <div className="text-[9.5px] text-zinc-400">{sp.role} · {sp.hp} HP</div>
                <div className="mt-2 flex gap-1">
                  <button
                    onClick={() => { onPlayAs(u); onClose(); }}
                    className="flex-1 rounded bg-teal-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-teal-600"
                  >
                    PLAY
                  </button>
                  <button
                    onClick={() => onSpawnAlly(u)}
                    className="rounded bg-blue-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-blue-600"
                  >
                    +ALLY
                  </button>
                  <button
                    onClick={() => onSpawnEnemy(u)}
                    className="rounded bg-red-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-red-600"
                  >
                    +FOE
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Barracks({ hud, onRecruit, onDrill, onClose }: {
  hud: WarsEarthHudSnap;
  onRecruit: (u: UnitType, count?: number) => void;
  onDrill: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'tabs' | 'core' | 'all'>('tabs');
  const [faction, setFaction] = useState<TabsFaction>('tribal');
  const [q, setQ] = useState('');
  const canRecruitHere = hud.hereOurs || hud.warPhase === 'muster';
  const full = hud.rosterSize >= hud.armyCap || hud.men < 1 || !canRecruitHere;
  const elite = hud.veterancy >= MAX_VETERANCY;

  const activeFaction = TABS_FACTIONS.find((f) => f.id === faction) ?? TABS_FACTIONS[0];
  const list: UnitType[] = q.trim()
    ? UNIT_TYPES.filter((u) => {
        const sp = UNIT_SPECS[u];
        const s = q.trim().toLowerCase();
        return sp.name.toLowerCase().includes(s) || sp.era.toLowerCase().includes(s) || sp.role.toLowerCase().includes(s);
      })
    : tab === 'core'
      ? RECRUITS.map((r) => r.unit)
      : tab === 'tabs'
        ? activeFaction.units
        : [...UNIT_TYPES];

  return (
    <div className="pointer-events-auto fixed inset-x-4 bottom-24 z-30 mx-auto flex max-h-[68vh] w-full max-w-3xl flex-col rounded-2xl border border-amber-300/40 bg-zinc-950/95 p-4 shadow-2xl backdrop-blur-md">
      <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-display text-xl font-bold tracking-wider text-amber-200">
            ROYAL BARRACKS &amp; TABS TRAINING HALL
          </div>
          <div className="text-[11px] text-zinc-300">
            Army {hud.rosterSize}/{hud.armyCap} · Free men {hud.men} · Gold <span className="font-bold text-emerald-300">{hud.money}</span>
            {!canRecruitHere && <span className="ml-2 text-red-300">(Recruit at your castle or during muster)</span>}
          </div>
        </div>
        <button onClick={onClose} className="rounded-md border border-white/20 px-2.5 py-1 text-[11px] font-bold hover:bg-white/15">Close (B)</button>
      </div>

      {/* Mode Tabs + Search */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {([
          ['tabs', 'All 14 TABS Factions'],
          ['core', 'Core Troops'],
          ['all', `All ${UNIT_TYPES.length} Units`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
              tab === id ? 'border-amber-300 bg-amber-500/35 text-white' : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/15'
            }`}
          >
            {label}
          </button>
        ))}
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search TABS unit (e.g. Mammoth, Jarl, Shogun)..."
          className="ml-auto w-60 rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400"
        />
      </div>

      {/* 14 TABS Faction Pills */}
      {tab === 'tabs' && !q.trim() && (
        <div className="mb-2 flex flex-wrap gap-1">
          {TABS_FACTIONS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFaction(f.id)}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
                faction === f.id
                  ? 'border-white text-white shadow'
                  : 'border-white/12 bg-white/5 text-zinc-300 hover:bg-white/15'
              }`}
              style={faction === f.id ? { backgroundColor: f.color } : undefined}
            >
              {f.label} ({f.units.length})
            </button>
          ))}
        </div>
      )}

      {/* Trainable Units Grid */}
      <div className="grid flex-1 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
        {list.map((u) => {
          const sp = UNIT_SPECS[u];
          const opt = recruitOptionFor(u);
          const off1 = hud.money < opt.cost || full;
          const off5 = hud.money < opt.cost * 5 || hud.men < 5 || full;
          return (
            <div key={u} className="flex flex-col justify-between rounded-lg border border-white/12 bg-white/5 p-2">
              <div>
                <div className="text-xs font-bold text-zinc-100">{sp.name}</div>
                <div className="text-[10px] text-zinc-400">{sp.role} · {sp.hp} HP</div>
                <div className="text-[10px] text-amber-200/90">{opt.cost}g · {opt.time}s</div>
              </div>
              <div className="mt-1.5 flex gap-1">
                <button
                  disabled={off1}
                  onClick={() => onRecruit(u, 1)}
                  className="flex-1 rounded bg-emerald-600/80 px-2 py-1 text-[10px] font-bold text-white transition enabled:hover:bg-emerald-500 disabled:opacity-35"
                >
                  TRAIN +1
                </button>
                <button
                  disabled={off5}
                  onClick={() => onRecruit(u, 5)}
                  className="rounded bg-amber-600/80 px-2 py-1 text-[10px] font-bold text-white transition enabled:hover:bg-amber-500 disabled:opacity-35"
                >
                  ×5 RANK
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Army Drill Bar */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
        <button
          disabled={elite || hud.drilling || hud.warPhase === 'battle' || hud.money < hud.drillCost}
          onClick={onDrill}
          className="rounded-lg border border-amber-300/50 bg-amber-600/30 px-3 py-1.5 text-left transition enabled:hover:bg-amber-500/45 disabled:opacity-40"
        >
          <span className="text-xs font-bold text-amber-100">
            {hud.drilling ? 'Drilling…' : elite ? 'Army is elite' : `Drill Whole Army · ${hud.drillCost}g (+8% HP/DMG)`}
          </span>
        </button>
        <div className="text-[10px] text-zinc-400">
          Trained units march straight into your formations (I / Y) · Spar dummies: {hud.sparHits}/10
        </div>
      </div>
    </div>
  );
}

export function NewEarthView({
  settings,
  onSwitchPlanet,
  onExitToMenu,
  onEndStats,
}: {
  settings: Settings;
  onSwitchPlanet?: () => void;
  onExitToMenu: () => void;
  onEndStats: (s: Stats) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WarsEarthEngine | null>(null);
  const [hud, setHud] = useState<WarsEarthHudSnap | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [farmOpen, setFarmOpen] = useState(false);
  const [campaign, setCampaign] = useState(0);

  const openFarmFrenzy = () => {
    engineRef.current?.setExternalModalOpen(true);
    setFarmOpen(true);
  };
  const closeFarmFrenzy = () => {
    setFarmOpen(false);
    engineRef.current?.setExternalModalOpen(false);
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const eng = new WarsEarthEngine(
      el,
      settings,
      (snap) => setHud(snap),
      (st) => {
        if (st.status === 'dead' || st.status === 'won') onEndStats(st);
      },
    );
    engineRef.current = eng;
    eng.setOnOpenFarm(() => setFarmOpen(true));
    if (import.meta.env.DEV) (window as unknown as { warsEngine?: WarsEarthEngine }).warsEngine = eng;
    return () => {
      eng.setOnOpenFarm(null);
      eng.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || farmOpen) return;
      if (e.code === 'KeyU') {
        e.preventDefault();
        setRosterOpen((prev) => {
          const next = !prev;
          if (next) {
            try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
          }
          return next;
        });
      } else if (e.code === 'Escape') {
        if (rosterOpen) setRosterOpen(false);
        else if (hud?.spectator) engineRef.current?.exitSpectator(true);
        else if (engineRef.current?.diplomacyOpen) engineRef.current.toggleDiplomacy();
        else if (engineRef.current?.kingdomOpen) engineRef.current.toggleKingdom();
        else if (engineRef.current?.barracksOpen) engineRef.current.toggleBarracks();
        else if (engineRef.current?.mapOpen) engineRef.current.toggleMap();
        else onExitToMenu();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rosterOpen, farmOpen, hud?.spectator, onExitToMenu, onSwitchPlanet]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white select-none">
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />
      {!hud && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black">
          <div className="font-display text-3xl font-bold text-teal-200">Raising your kingdom</div>
          <div className="mt-2 text-sm text-zinc-300">Shaping the world takes a few seconds the first time.</div>
        </div>
      )}

      {/* Floating 3D Damage / Headshot / Kill Popups */}
      {hud && !hud.mapOpen && hud.popups.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.popups.map((p) => (
            <div
              key={p.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 font-black tracking-wider drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                p.kind === 'kill'
                  ? 'text-base text-red-400'
                  : p.kind === 'headshot'
                    ? 'text-sm text-amber-300'
                    : 'text-xs text-white'
              }`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, opacity: p.alpha }}
            >
              {p.text}
            </div>
          ))}
        </div>
      )}

      {/* Floating 3D Village Raid / Looting Warnings */}
      {hud && !hud.mapOpen && hud.raidAlerts.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.raidAlerts.map((a, idx) => (
            <div
              key={`${a.plotKind}-${idx}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border border-orange-400 bg-black/85 px-2.5 py-1 text-center shadow-lg"
              style={{ left: `${a.x}%`, top: `${a.y}%` }}
            >
              <div className="text-[10px] font-black uppercase tracking-wider text-orange-300">
                LOOTING {a.plotKind} · {Math.round(a.progress * 100)}%
              </div>
              <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full bg-orange-500 transition-all" style={{ width: `${a.progress * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pixel-Perfect SVG Valorant × WuWa Crosshair + Hitmarker + Target HP Readout */}
      {hud && !hud.mapOpen && !hud.tabsFreeCam && !hud.spectator && (() => {
        const cx = 32;
        const cy = 32;
        const gap = Math.max(4, Math.min(18, Math.round(hud.crosshairGap)));
        const len = hud.adsActive ? 6 : 8;
        const col =
          hud.crosshairState === 'head'
            ? '#ffdf38'
            : hud.crosshairState === 'enemy'
              ? '#ff4655'
              : '#00f5ff';
        const dotCol =
          hud.crosshairState === 'head'
            ? '#ff2e43'
            : '#ffffff';
        const hm = hud.hitmarker;
        const hmCol = hm?.kind === 'kill' ? '#ff2e43' : hm?.kind === 'headshot' ? '#ffdf38' : '#ffffff';
        const hmInner = 5;
        const hmOuter = hm?.kind === 'kill' ? 14 : hm?.kind === 'headshot' ? 12 : 10;
        const hmW = hm?.kind === 'kill' ? 2.5 : 2;
        return (
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
            <div className="relative h-16 w-16">
              <svg
                width="64"
                height="64"
                viewBox="0 0 64 64"
                className="block h-16 w-16 overflow-visible"
                shapeRendering="geometricPrecision"
              >
                {/* WuWa gold diamond flare only when aiming directly at an enemy head */}
                {hud.crosshairState === 'head' && (
                  <polygon
                    points={`${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}`}
                    fill="none"
                    stroke="#ffdf38"
                    strokeWidth="1.5"
                    strokeOpacity="0.9"
                  />
                )}

                {/* Crisp dark outer outline for readability on grass, sky, stone & fire */}
                <g stroke="rgba(0,0,0,0.88)" strokeWidth="4" strokeLinecap="square">
                  <line x1={cx} y1={cy - gap - len} x2={cx} y2={cy - gap} />
                  <line x1={cx} y1={cy + gap} x2={cx} y2={cy + gap + len} />
                  <line x1={cx - gap - len} y1={cy} x2={cx - gap} y2={cy} />
                  <line x1={cx + gap} y1={cy} x2={cx + gap + len} y2={cy} />
                </g>

                {/* Crisp colored Valorant crosshair arms */}
                <g stroke={col} strokeWidth="2" strokeLinecap="square">
                  <line x1={cx} y1={cy - gap - len} x2={cx} y2={cy - gap} />
                  <line x1={cx} y1={cy + gap} x2={cx} y2={cy + gap + len} />
                  <line x1={cx - gap - len} y1={cy} x2={cx - gap} y2={cy} />
                  <line x1={cx + gap} y1={cy} x2={cx + gap + len} y2={cy} />
                </g>

                {/* Exact center dot */}
                <circle cx={cx} cy={cy} r="2.2" fill="rgba(0,0,0,0.85)" />
                <circle cx={cx} cy={cy} r="1.25" fill={dotCol} />

                {/* Symmetric diagonal hitmarker X on body hit / headshot / kill */}
                {hm && (
                  <g key={hm.id} strokeLinecap="round">
                    <g stroke="rgba(0,0,0,0.78)" strokeWidth={hmW + 1.8}>
                      <line x1={cx - hmOuter} y1={cy - hmOuter} x2={cx - hmInner} y2={cy - hmInner} />
                      <line x1={cx + hmInner} y1={cy - hmInner} x2={cx + hmOuter} y2={cy - hmOuter} />
                      <line x1={cx - hmOuter} y1={cy + hmOuter} x2={cx - hmInner} y2={cy + hmInner} />
                      <line x1={cx + hmInner} y1={cy + hmInner} x2={cx + hmOuter} y2={cy + hmOuter} />
                    </g>
                    <g stroke={hmCol} strokeWidth={hmW}>
                      <line x1={cx - hmOuter} y1={cy - hmOuter} x2={cx - hmInner} y2={cy - hmInner} />
                      <line x1={cx + hmInner} y1={cy - hmInner} x2={cx + hmOuter} y2={cy - hmOuter} />
                      <line x1={cx - hmOuter} y1={cy + hmOuter} x2={cx - hmInner} y2={cy + hmInner} />
                      <line x1={cx + hmInner} y1={cy + hmInner} x2={cx + hmOuter} y2={cy + hmOuter} />
                    </g>
                  </g>
                )}
              </svg>

              {/* Compact WuWa-style Enemy Target Chip cleanly below crosshair */}
              {hud.aimTarget && (
                <div className="absolute left-1/2 top-[60px] flex -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-md border border-white/15 bg-black/75 px-2.5 py-0.5 backdrop-blur-sm">
                  <div className="flex items-center gap-1.5 text-[9.5px] font-bold tracking-wider">
                    <span className={hud.aimTarget.isHead ? 'text-amber-300' : 'text-red-300'}>
                      {hud.aimTarget.name}
                    </span>
                    {hud.aimTarget.isHead && (
                      <span className="rounded bg-red-600 px-1 text-[8px] font-black text-white">HEAD</span>
                    )}
                    <span className="text-zinc-400">{hud.aimTarget.dist}m</span>
                  </div>
                  <div className="mt-0.5 h-1 w-24 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all ${hud.aimTarget.isHead ? 'bg-amber-400' : 'bg-red-500'}`}
                      style={{ width: `${(hud.aimTarget.hp / Math.max(1, hud.aimTarget.maxHp)) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* TRUE ZERO-CONTROL 3D AI-VS-AI BATTLE SPECTATOR SIMULATOR HUD */}
      {hud?.spectator && !hud.mapOpen && (() => {
        const sp = hud.spectator;
        const atkTotal = sp.attackerAlive + sp.attackerReserves;
        const defTotal = sp.defenderAlive + sp.defenderReserves;
        const pct = (atkTotal / Math.max(1, atkTotal + defTotal)) * 100;
        const cams: Array<[SpectatorCamMode, string]> = [
          ['director', 'Auto Director'],
          ['free', 'Free Fly (WASD)'],
          ['attacker', `Follow ${sp.attackerName.split(' ')[0]}`],
          ['defender', `Follow ${sp.defenderName.split(' ')[0]}`],
        ];
        return (
          <>
            {/* Broadcast Top Scoreboard */}
            <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-4">
              <div className="pointer-events-auto w-[620px] max-w-[94vw] rounded-2xl border border-amber-400/40 bg-black/85 p-3.5 shadow-2xl backdrop-blur-md">
                <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-black uppercase tracking-[0.2em]">
                  <span className="rounded bg-amber-400/20 px-2 py-0.5 text-amber-300">
                    LIVE BATTLE SIMULATOR · NO CONTROL
                  </span>
                  <span className="text-zinc-300">
                    {sp.kind === 'raid' ? 'VILLAGE RAID' : 'FORT SIEGE'} AT {sp.fortName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 text-sm font-black">
                  <span className="truncate" style={{ color: sp.attackerColor === '#18181b' ? '#e4e4e7' : sp.attackerColor }}>
                    {sp.attackerName} · {sp.attackerAlive} <span className="text-xs font-semibold text-zinc-400">(+{sp.attackerReserves})</span>
                  </span>
                  <span className="text-xs text-zinc-500">VS</span>
                  <span className="truncate text-right" style={{ color: sp.defenderColor === '#18181b' ? '#e4e4e7' : sp.defenderColor }}>
                    <span className="text-xs font-semibold text-zinc-400">(+{sp.defenderReserves}) </span>{sp.defenderAlive} · {sp.defenderName}
                  </span>
                </div>

                <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full border border-white/20 bg-zinc-900">
                  <div className="h-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: sp.attackerColor }} />
                  <div className="h-full transition-all duration-300" style={{ width: `${100 - pct}%`, backgroundColor: sp.defenderColor }} />
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300">
                  <span>
                    Gate:{' '}
                    <strong className={sp.gateBroken ? 'text-red-400' : 'text-sky-300'}>
                      {sp.gateBroken ? 'BREACHED' : `${sp.gateHp}/${sp.gateMaxHp}`}
                    </strong>
                  </span>
                  {sp.lootStolen > 0 && (
                    <span className="font-bold text-orange-300">Village Looted: {sp.lootStolen}g</span>
                  )}
                  <span>
                    Warlords: <strong className="text-white">{sp.attackerWarlordHp > 0 ? `${sp.attackerWarlordHp} HP` : 'SLAIN'}</strong> vs{' '}
                    <strong className="text-white">{sp.defenderWarlordHp > 0 ? `${sp.defenderWarlordHp} HP` : 'SLAIN'}</strong>
                  </span>
                </div>

                {sp.finished && sp.winnerName && (
                  <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-amber-400/50 bg-amber-950/50 px-3 py-2 text-xs">
                    <span className="font-black uppercase tracking-wider" style={{ color: sp.winnerColor ?? '#facc15' }}>
                      BATTLE DECIDED: {sp.winnerName} WINS!
                    </span>
                    <button
                      onClick={() => engineRef.current?.exitSpectator(true)}
                      className="rounded bg-amber-400 px-3 py-1 font-black text-black hover:bg-amber-300"
                    >
                      RETURN TO WORLD GLOBE (M)
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Live Battle Event Ticker */}
            {sp.events.length > 0 && (
              <div className="pointer-events-none absolute left-4 top-40 z-20 w-72 space-y-1 rounded-xl border border-white/15 bg-black/70 p-2.5 backdrop-blur">
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Live Battle Log</div>
                {sp.events.map((ev, i) => (
                  <div key={i} className="text-[11px] leading-snug text-zinc-200">{ev}</div>
                ))}
              </div>
            )}

            {/* Spectator Bottom Observer Bar */}
            <div className="pointer-events-auto absolute inset-x-4 bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/82 px-4 py-2.5 backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Camera (C)</span>
                {cams.map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => engineRef.current?.setSpectatorCamera(id)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                      sp.cameraMode === id
                        ? 'border-amber-300 bg-amber-400 text-black'
                        : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Speed</span>
                {[0, 0.25, 1, 2, 3].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => engineRef.current?.setTimeScale(spd)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                      hud.timeScale === spd
                        ? 'border-cyan-300 bg-cyan-400 text-black'
                        : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15'
                    }`}
                  >
                    {spd === 0 ? 'PAUSE' : `${spd}×`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => engineRef.current?.exitSpectator(true)}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-black hover:bg-sky-400"
                >
                  World Globe (M)
                </button>
                <button
                  onClick={() => engineRef.current?.exitSpectator(false)}
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20"
                >
                  My Kingdom
                </button>
              </div>
            </div>
          </>
        );
      })()}

      {/* Top HUD Bar */}
      {hud && !hud.spectator && (
        <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-4">
          <div className="rounded-xl border border-white/15 bg-black/70 px-4 py-2.5 backdrop-blur">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]">
              <span style={{ color: hud.kingdomColor }}>{hud.kingdomName}</span>
              <span className="text-zinc-500">·</span>
              <span className="text-sky-200">{hud.country}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 whitespace-nowrap text-xs font-semibold tabular-nums">
              <span className="text-blue-300 font-bold">ARMY {formatTroops(hud.ourTotalTroops)}</span>
              <span className="text-emerald-300">GOLD {hud.money}</span>
              <span className={hud.goods.food < 40 ? 'animate-pulse text-red-300' : 'text-lime-300'}>FOOD {hud.goods.food}</span>
              <span className="text-cyan-300">FISH {hud.goods.fish}</span>
              <span className="text-orange-200">WOOD {hud.goods.wood}</span>
              <span className="text-stone-300">STONE {hud.goods.stone}</span>
              <span className="text-slate-200">METAL {hud.goods.metal}</span>
              <span className="text-amber-300">KILLS {hud.kills}</span>
              <span className="text-blue-200">FORTS {hud.fortsOwned}/{hud.fortsTotal}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[10px] text-zinc-400">
              <span>
                MANPOWER {formatTroops(hud.men)} · CAP {formatTroops(hud.armyCap)} ·{' '}
                <strong className="uppercase text-sky-200">{hud.extras.season} {hud.extras.year}</strong> ·{' '}
                <strong className="uppercase text-amber-200">{hud.extras.era} ERA</strong> · {hud.extras.weather.toUpperCase()} · {hud.dayLabel} {Math.floor(hud.dayHour)}:00
              </span>
              {hud.hereCrisis !== 'none' && (
                <span className="rounded bg-red-600/80 px-1.5 py-0.5 font-bold uppercase text-white">
                  {hud.hereCrisis} ACTIVE HERE
                </span>
              )}
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <button
              onClick={openFarmFrenzy}
              className="rounded-lg border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-3 py-1.5 text-[11px] font-black tracking-wider text-black shadow-[0_0_16px_rgba(245,158,11,0.45)] hover:from-amber-300 hover:to-amber-500"
            >
              FARM FRENZY 3D
            </button>
            <button
              onClick={() => engineRef.current?.toggleWagon()}
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold tracking-wider ${hud.wagonMounted ? 'border-blue-300 bg-blue-500 text-white hover:bg-blue-400' : 'border-blue-400/60 bg-blue-950/85 text-blue-200 hover:bg-blue-800/85'}`}
            >
              {hud.wagonMounted ? `WAGON ${hud.wagonSpeedKmh} KM/H (V)` : 'HORSE WAGON (V)'}
            </button>
            <button
              onClick={() => engineRef.current?.toggleTabsMode()}
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold tracking-wider ${hud.tabsMode ? 'border-cyan-300 bg-cyan-400 text-black hover:bg-cyan-300' : 'border-cyan-400/60 bg-cyan-950/85 text-cyan-200 hover:bg-cyan-800/85'}`}
            >
              TABS SANDBOX {hud.tabsMode ? 'ON' : ''}
            </button>
            <button
              onClick={() => engineRef.current?.setTimeScale(hud.timeScale === 0.25 ? 1 : 0.25)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold tracking-wider ${hud.timeScale < 1 && hud.timeScale > 0 ? 'border-amber-300 bg-amber-400 text-black' : 'border-white/25 bg-black/70 text-zinc-200 hover:bg-white/15'}`}
            >
              {hud.timeScale === 0 ? 'PAUSED' : hud.timeScale < 1 ? `SLOW-MO ${hud.timeScale}×` : 'SLOW-MO'}
            </button>
            <button
              onClick={() => engineRef.current?.toggleAuto()}
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold tracking-wider ${hud.auto ? 'border-emerald-300 bg-emerald-500 text-black hover:bg-emerald-400' : 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200 hover:bg-emerald-800/85'}`}
            >
              AUTO BATTLE {hud.auto ? 'ON' : 'OFF'} (O)
            </button>
            {hud.auto && [1, 2, 3].map((n) => (
              <button
                key={n}
                onClick={() => engineRef.current?.setSpeed(n)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${hud.speed === n ? 'border-white bg-white text-black' : 'border-white/30 bg-black/70 hover:bg-white/20'}`}
              >
                {n}×
              </button>
            ))}
            <button
              onClick={() => engineRef.current?.toggleKingdom()}
              className="rounded-lg border border-blue-400/60 bg-blue-950/85 px-3 py-1.5 text-[11px] font-bold tracking-wider text-blue-100 hover:bg-blue-800/85"
            >
              KINGDOM (K)
            </button>
            <button
              onClick={() => engineRef.current?.toggleDiplomacy()}
              className="rounded-lg border border-rose-400/60 bg-rose-950/85 px-3 py-1.5 text-[11px] font-bold tracking-wider text-rose-100 hover:bg-rose-800/85"
            >
              POLITICS (P)
            </button>
            <button
              onClick={() => {
                try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
                setRosterOpen(true);
              }}
              className="rounded-lg border border-purple-400/50 bg-purple-950/85 px-3 py-1.5 text-[11px] font-bold tracking-wider text-purple-200 hover:bg-purple-800/85"
            >
              ALL {UNIT_TYPES.length} (U)
            </button>
            <button
              onClick={() => engineRef.current?.rollRandomWarrior()}
              className="rounded-lg border border-amber-400/40 bg-amber-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-amber-200 hover:bg-amber-800/80"
            >
              RANDOM WARRIOR (H)
            </button>
            <button
              onClick={() => engineRef.current?.toggleMap()}
              className="rounded-lg border border-sky-400/40 bg-sky-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-sky-200 hover:bg-sky-800/80"
            >
              WAR MAP (M)
            </button>
            <button
              onClick={() => engineRef.current?.toggleDayNight()}
              className="rounded-lg border border-lime-400/40 bg-lime-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-lime-200 hover:bg-lime-800/80"
            >
              {hud.dayLabel} (N)
            </button>
            {onSwitchPlanet && (
              <button
                onClick={onSwitchPlanet}
                className="rounded-lg border border-red-400/40 bg-red-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-red-200 hover:bg-red-800/80"
              >
                BATTLEWORLD (P)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fort-vs-Fort War Phase Bar (Muster / Tug-of-War Battle / Victory) */}
      {hud && !hud.mapOpen && !hud.spectator && (
        <div className="pointer-events-none absolute inset-x-0 top-28 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-black/78 px-4 py-2 backdrop-blur-md shadow-xl">
            {hud.warPhase === 'peace' && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="text-blue-300">♛ {hud.ourFortLabel} ({formatTroops(hud.ourTotalTroops)})</span>
                <button onClick={openFarmFrenzy} className="rounded-lg bg-amber-400 px-3 py-1 font-black text-black hover:bg-amber-300">Farm Frenzy 3D</button>
                <button onClick={() => engineRef.current?.toggleKingdom()} className="rounded-lg border border-white/30 bg-white/10 px-3 py-1 hover:bg-white/25">Rule (K)</button>
                <button onClick={() => engineRef.current?.toggleDiplomacy()} className="rounded-lg border border-rose-400/40 bg-rose-950/60 px-3 py-1 text-rose-100 hover:bg-rose-800/70">Politics (P)</button>
                <button onClick={() => engineRef.current?.toggleBarracks()} className="rounded-lg border border-white/30 bg-white/10 px-3 py-1 hover:bg-white/25">Train (B)</button>
                <button onClick={() => engineRef.current?.toggleMap()} className="rounded-lg bg-blue-500 px-3 py-1 text-white hover:bg-blue-400">Conquer (M)</button>
              </div>
            )}
            {hud.warPhase !== 'peace' && <>
            <div className="flex w-[440px] max-w-[88vw] items-center justify-between gap-3 text-[11px] font-bold tracking-wider">
              <span className="truncate text-blue-300">
                ♛ {hud.ourFortLabel}{' '}
                <span className="text-white">{hud.alliesAlive}</span>
                <span className="text-blue-300/80"> [{formatTroops(hud.ourTotalTroops)}]</span>
              </span>
              <span className="shrink-0 text-[10px] text-zinc-400">
                {hud.enemyArmyDist}m
              </span>
              <span className="truncate text-right" style={{ color: hud.enemyKingdomColor === '#18181b' ? '#d4d4d8' : hud.enemyKingdomColor }}>
                <span className="opacity-80">[{formatTroops(hud.enemyFortTroops)}] </span>
                <span className="text-white">{hud.enemiesAlive}</span> {hud.enemyFortLabel}
              </span>
            </div>

            {/* Live Army Strength Tug-of-War Bar */}
            <div className="flex h-2 w-[440px] max-w-[88vw] overflow-hidden rounded-full border border-white/20 bg-zinc-900">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${(hud.alliesAlive / Math.max(1, hud.alliesAlive + hud.enemiesAlive)) * 100}%` }}
              />
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${(hud.enemiesAlive / Math.max(1, hud.alliesAlive + hud.enemiesAlive)) * 100}%`,
                  backgroundColor: hud.enemyKingdomColor,
                }}
              />
            </div>

            {/* Real High King Fort Status Row */}
            <div className="flex w-[440px] max-w-[88vw] items-center justify-between gap-2 text-[10px] font-bold tracking-wider">
              <div className={`flex items-center gap-1.5 ${hud.highKingUnderAttack ? 'animate-pulse text-red-400' : 'text-amber-300'}`}>
                <span>♛ HIGH KING</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all ${hud.highKingUnderAttack ? 'bg-red-500' : 'bg-amber-400'}`}
                    style={{ width: `${(hud.highKingHp / Math.max(1, hud.highKingMaxHp)) * 100}%` }}
                  />
                </div>
                <span className="tabular-nums text-white/90">{hud.highKingHp}/{hud.highKingMaxHp}</span>
              </div>
              <span className="text-[9.5px] uppercase tracking-widest text-zinc-400">
                {hud.isControllingHighKing
                  ? 'LAST STAND'
                  : hud.highKingUnderAttack
                    ? '⚠ FORT BREACHED!'
                    : hud.possessions > 0
                      ? `SAFE IN FORT · SUCCESSION ×${hud.possessions}`
                      : 'SAFE IN FORT'}
              </span>
            </div>

            </>}
            {hud.invasion && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-red-400/50 bg-red-950/70 px-3 py-1 text-xs font-bold text-red-200">
                <span className="animate-pulse">
                  INCOMING {hud.invasion.kind.toUpperCase()}: {hud.forts.find((f) => f.id === hud.invasion!.fortId)?.name} attacked in {Math.max(0, Math.ceil(hud.invasion.eta))}s
                </span>
                {hud.invasion.fortId !== hud.hereId ? (
                  <button
                    onClick={() => engineRef.current?.marchOn(hud.invasion!.fortId)}
                    className="rounded bg-red-500 px-2 py-0.5 text-[10px] font-black text-white hover:bg-red-400"
                  >
                    DEFEND NOW
                  </button>
                ) : (
                  <button
                    onClick={() => engineRef.current?.toggleKingdom()}
                    className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black hover:bg-amber-300"
                  >
                    BUILD WALLS (K)
                  </button>
                )}
              </div>
            )}
            {hud.hornIn > 0 && <div className="text-xs font-bold text-red-300">They attack in {hud.hornIn}s</div>}
            {(hud.routed.ours > 0 || hud.routed.theirs > 0) && (
              <div className="flex gap-4 text-xs font-bold">
                {hud.routed.ours > 0 && <span className="text-red-300">{hud.routed.ours} of ours fleeing</span>}
                {hud.routed.theirs > 0 && <span className="text-teal-300">{hud.routed.theirs} of theirs fleeing</span>}
              </div>
            )}
            <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/90">{hud.objective}</div>
            {hud.gate && (
              <div className="flex w-[440px] max-w-[88vw] items-center gap-2 text-[10px] font-bold tracking-wider">
                <span className={hud.gate.ours ? 'text-teal-300' : 'text-orange-300'}>{hud.gate.ours ? 'OUR GATE' : 'ENEMY GATE'}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div className={`h-full transition-all ${hud.gate.ours ? 'bg-teal-400' : 'bg-orange-400'}`} style={{ width: `${(hud.gate.hp / hud.gate.maxHp) * 100}%` }} />
                </div>
                <span className="tabular-nums text-white/90">{hud.gate.hp}</span>
              </div>
            )}
            {hud.warlord && (
              <div className="flex w-[440px] max-w-[88vw] items-center gap-2 text-[10px] font-bold tracking-wider">
                <span className="text-red-300">WARLORD · {hud.warlord.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div className="h-full bg-red-500 transition-all" style={{ width: `${Math.min(100, (hud.warlord.hp / hud.warlord.maxHp) * 100)}%` }} />
                </div>
              </div>
            )}

            {/* Phase Action Row */}
            {hud.warPhase === 'muster' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <button
                  onClick={() => engineRef.current?.toggleBarracks()}
                  className="rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-white/25"
                >
                  Train soldiers (B)
                </button>
                <button
                  onClick={() => engineRef.current?.startBattle()}
                  className="rounded-lg border border-amber-300/70 bg-amber-600/85 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-black shadow-[0_0_16px_rgba(251,191,36,0.45)] transition hover:bg-amber-400"
                >
                  SOUND WAR HORN (ENTER)
                </button>
              </div>
            )}

            {hud.warPhase === 'battle' && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {(['hold', 'follow', 'charge', 'advance', 'retreat'] as const).map((ord, idx) => (
                  <button
                    key={ord}
                    onClick={() => engineRef.current?.setArmyOrder(ord)}
                    className={`rounded border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
                      hud.armyOrder === ord
                        ? 'border-amber-300 bg-amber-500/35 text-amber-200'
                        : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/15'
                    }`}
                  >
                    {ord === 'retreat' ? 'L' : `F${idx + 1}`} {ord}
                  </button>
                ))}
              </div>
            )}

            {(hud.warPhase === 'muster' || hud.warPhase === 'battle') && (
              <div className="flex max-w-[640px] flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold">
                {FORMATIONS.map((f) => (
                  <button
                    key={f.id}
                    title={f.hint}
                    onClick={() => engineRef.current?.setFormation(f.id)}
                    className={`rounded border px-2 py-0.5 ${hud.formation === f.id ? 'border-teal-300 bg-teal-500/35 text-teal-100' : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/15'}`}
                  >
                    {f.name}
                  </button>
                ))}
                <button onClick={() => engineRef.current?.formUpHere()} className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-zinc-200 hover:bg-white/15">Form up here (Y)</button>
                <select
                  aria-label="Troops to command"
                  value={hud.group}
                  onChange={(e) => { engineRef.current?.setGroup(e.target.value as ArmyGroup); e.target.blur(); }}
                  className="rounded border border-white/20 bg-zinc-900 px-1.5 py-0.5 text-zinc-100"
                >
                  <option value="all">Whole army (F5)</option>
                  <option value="infantry">Infantry (F5)</option>
                  <option value="archers">Archers (F5)</option>
                  <option value="cavalry">Cavalry (F5)</option>
                </select>
              </div>
            )}

            {hud.warPhase === 'victory' && hud.settle && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 text-xs font-bold">
                <button onClick={() => engineRef.current?.settleFort(false)} className="rounded-lg bg-teal-400 px-3 py-1.5 text-black hover:bg-teal-300">
                  Spare the town: {hud.settle.spare} gold, loyal land, more recruits (Enter)
                </button>
                <button onClick={() => engineRef.current?.settleFort(true)} className="rounded-lg bg-red-500 px-3 py-1.5 text-black hover:bg-red-400">
                  Sack it: {hud.settle.sack} gold, village ruined
                </button>
              </div>
            )}
            {hud.warPhase === 'victory' && !hud.settle && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-300">
                  VICTORY · FRONT SECURED
                </span>
                <button
                  onClick={() => engineRef.current?.nextWave()}
                  className="rounded-lg border border-amber-300/60 bg-amber-600/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black hover:bg-amber-400"
                >
                  CONTINUE (ENTER)
                </button>
                <button
                  onClick={() => engineRef.current?.toggleMap()}
                  className="rounded-lg border border-sky-300/60 bg-sky-700/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-sky-600"
                >
                  MAP (M)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Trainees at drill and veterancy */}
      {hud && !hud.mapOpen && !hud.spectator && (hud.trainees.length > 0 || hud.veterancy > 0) && (
        <div className="pointer-events-none absolute left-4 top-32 w-48 rounded-xl border border-white/15 bg-black/65 px-3 py-2">
          <div className="flex justify-between text-[10px] font-bold tracking-wider text-amber-200">
            <span>VETERANCY</span>
            <span>{'★'.repeat(hud.veterancy)}<span className="text-zinc-600">{'★'.repeat(MAX_VETERANCY - hud.veterancy)}</span></span>
          </div>
          {hud.trainees.map((t) => (
            <div key={t.id} className="mt-1.5">
              <div className="text-[10px] text-zinc-300">Training {t.name}</div>
              <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full bg-amber-400" style={{ width: `${t.progress * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Center Banner */}
      {hud?.banner && (
        <div className="pointer-events-none absolute inset-x-0 top-80 flex justify-center">
          <div className="rounded-xl border border-white/15 bg-black/75 px-6 py-2.5 text-center backdrop-blur">
            <div className="font-display text-2xl font-bold tracking-[0.14em]" style={{ color: hud.banner.col }}>
              {hud.banner.title}
            </div>
            <div className="text-[11px] tracking-[0.18em] text-zinc-300">{hud.banner.sub}</div>
          </div>
        </div>
      )}

      {/* Wounded: blood closes in from the edges */}
      {hud && !hud.mapOpen && !hud.spectator && hud.hp < hud.maxHp * 0.45 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(ellipse at center, transparent 48%, rgba(96,4,8,0.85) 118%)', opacity: 1 - hud.hp / (hud.maxHp * 0.45) }}
        />
      )}

      {hud?.prompt && !hud.mapOpen && !hud.kingdomOpen && (
        <div
          className={`pointer-events-none absolute bottom-40 left-1/2 -translate-x-1/2 rounded-lg border px-4 py-1.5 text-sm font-bold shadow-lg ${
            hud.prompt.includes('FARM FRENZY')
              ? 'border-emerald-300/80 bg-emerald-950/90 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.4)]'
              : 'border-amber-300/50 bg-black/80 text-amber-100'
          }`}
        >
          {hud.prompt}
        </div>
      )}

      {/* Live Feed */}
      {hud?.feed && (
        <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-black/70 px-4 py-1 text-xs font-bold tracking-wider text-amber-200">
          {hud.feed}
        </div>
      )}

      {/* Bottom HUD: Knight Portrait + HP / Stamina / Weapon / Bombs (hidden when TABS Sandbox Dock or Spectator Simulator is open) */}
      {hud && !hud.tabsMode && !hud.spectator && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-4">
          <div className="rounded-xl border border-white/15 bg-black/70 p-3 backdrop-blur">
            <div className="w-64">
              <div className="mb-1 flex justify-between text-xs font-bold">
                <span className={hud.isControllingHighKing ? 'text-amber-300' : 'text-teal-300'}>{hud.playerUnitName}</span>
                <span>{hud.hp} / {hud.maxHp}</span>
              </div>
              <div className="mb-1 text-[9.5px] uppercase tracking-wider text-zinc-400">
                {hud.playerUnitRole} · {hud.totalWarsUnits} WARS UNITS
              </div>
              <div className="h-3 w-full overflow-hidden rounded bg-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-red-800 to-red-500 transition-all"
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                <div className="h-full bg-emerald-400 transition-all" style={{ width: `${hud.stamina}%` }} />
              </div>
              <div className="mt-1 text-[9.5px] text-zinc-400">
                LMB 4-Hit Combo (Hold: Heavy Sever) · RMB/Shift Dodge · Q Timed Parry/Guard · F/Ctrl Kick &amp; Execute · E Skill · R Burst · B Train TABS · TAB Lock · ALT Cursor
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-black/70 p-3 text-right backdrop-blur">
            <div className="mb-2 flex justify-end gap-1.5 text-center text-[10px] font-bold">
              {[
                { key: 'SHIFT', label: 'Dodge', ready: hud.dodgeReady },
                { key: 'E', label: hud.skillCD > 0 ? `${hud.skillCD.toFixed(1)}s` : 'Skill', ready: hud.skillCD <= 0 },
                { key: 'R', label: hud.weapon > 0 ? 'Reload' : hud.ultCharge < 100 ? `${hud.ultCharge}%` : 'Burst', ready: hud.weapon > 0 || hud.ultCharge >= 100 },
              ].map((a) => (
                <div
                  key={a.key}
                  className={`w-14 rounded border px-1 py-1 ${a.ready ? 'border-cyan-300/60 bg-cyan-950/70 text-cyan-100' : 'border-white/10 bg-zinc-900/60 text-zinc-500'}`}
                >
                  <div className="text-xs">{a.key}</div>
                  <div>{a.label}</div>
                </div>
              ))}
            </div>
            <div className="text-xs font-bold tracking-wider text-amber-300">
              {hud.weaponName}
              {hud.weapon > 0 && <span className="ml-2 text-white">{hud.mag} / {hud.reserve}</span>}
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-1.5">
              {BOMB_SPECS.map((b) => (
                <div
                  key={b.kind}
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                    hud.bombs[b.kind] > 0 ? 'border-orange-400/50 bg-orange-950/60 text-orange-200' : 'border-white/10 bg-zinc-900/60 text-zinc-500'
                  }`}
                >
                  {b.key || '–'}:{b.short} ×{hud.bombs[b.kind]}
                </div>
              ))}
            </div>
            <div className="mt-1 text-[10px] text-zinc-400">
              1–0 Weapons · R Reload (guns) · Z/X/C/T Bombs · Scroll Zoom
            </div>
          </div>
        </div>
      )}

      {hud?.tabsMode && !hud.mapOpen && (
        <TabsSandboxBar
          hud={hud}
          onSelectUnit={(u) => engineRef.current?.setTabsUnit(u)}
          onSelectTeam={(t) => engineRef.current?.setTabsTeam(t)}
          onSelectBrush={(n) => engineRef.current?.setTabsBrush(n)}
          onSetTimeScale={(s) => engineRef.current?.setTimeScale(s)}
          onToggleFreeCam={() => engineRef.current?.toggleFreeCam()}
          onStartFight={() => engineRef.current?.startTabsFight()}
          onClearField={() => engineRef.current?.clearSandboxField()}
          onExit={() => engineRef.current?.toggleTabsMode()}
        />
      )}

      {/* War map with live territory & live AI-vs-AI wars */}
      {hud?.mapOpen && (
        <WarMap
          hud={hud}
          onMarch={(id) => engineRef.current?.marchOn(id)}
          onRaid={(id) => engineRef.current?.raidOn(id)}
          onSpectate={(battleId) => engineRef.current?.spectateBattle(battleId)}
          onSetMapSpeed={(spd) => engineRef.current?.setMapSimSpeed(spd)}
          onSparkWar={() => engineRef.current?.sparkWorldWar()}
          onTriggerThreat={(kind) => engineRef.current?.triggerPlayerThreat(kind)}
          onClose={() => engineRef.current?.toggleMap()}
        />
      )}

      {hud?.kingdomOpen && (
        <KingdomPanel
          hud={hud}
          onOpenFarmFrenzy={() => {
            engineRef.current?.toggleKingdom();
            openFarmFrenzy();
          }}
          onBuild={(id) => engineRef.current?.build(id)}
          onRepair={() => engineRef.current?.repairFort()}
          onTriggerThreat={(kind) => engineRef.current?.triggerPlayerThreat(kind)}
          onTrade={(g, buying) => engineRef.current?.trade(g, buying)}
          onGarrison={() => engineRef.current?.reinforceGarrison()}
          onRaiseRegiment={() => engineRef.current?.raiseRegiment()}
          onPacify={() => engineRef.current?.pacifyFort()}
          onTreatCrisis={() => engineRef.current?.treatCrisis()}
          onJob={(job) => engineRef.current?.doJob(job)}
          onSellFeasts={() => engineRef.current?.sellFeasts()}
          onUpgradeBusiness={(id) => engineRef.current?.upgradeBusiness(id)}
          onUnlockTech={(id) => engineRef.current?.unlockTech(id)}
          onBuildShip={(kind) => engineRef.current?.buildShip(kind)}
          onAppointGeneral={() => engineRef.current?.appointGeneral()}
          onRewardGeneral={(id) => engineRef.current?.rewardGeneral(id)}
          onNew={() => { engineRef.current?.newCampaign(); setHud(null); setCampaign((n) => n + 1); }}
          onClose={() => engineRef.current?.toggleKingdom()}
        />
      )}

      {hud?.diplomacyOpen && (
        <DiplomacyPanel
          hud={hud}
          onAction={(kind, id) => engineRef.current?.diplomacyAction(kind, id)}
          onRecruitSpy={() => engineRef.current?.recruitSpy()}
          onSpyOp={(op, id) => engineRef.current?.spyOperation(op, id)}
          onBombard={(id) => engineRef.current?.bombardKingdom(id)}
          onClose={() => engineRef.current?.toggleDiplomacy()}
        />
      )}

      {hud?.barracksOpen && (
        <Barracks
          hud={hud}
          onRecruit={(u, count) => engineRef.current?.recruit(u, count)}
          onDrill={() => engineRef.current?.drillArmy()}
          onClose={() => engineRef.current?.toggleBarracks()}
        />
      )}

      {/* Full Warrior Picker Drawer */}
      {rosterOpen && (
        <AllWarriorsDrawer
          onPlayAs={(u) => engineRef.current?.rollRandomWarrior(u)}
          onSpawnAlly={(u) => engineRef.current?.spawnUnitNearPlayer(u, 'blue')}
          onSpawnEnemy={(u) => engineRef.current?.spawnUnitNearPlayer(u, 'red')}
          onClose={() => setRosterOpen(false)}
        />
      )}

      {/* Fullscreen 3D Farm Frenzy: Imperial Farm Tycoon synced live to your Kingdom! */}
      {farmOpen && (() => {
        let kingdomContext: KingdomLiveContext | undefined;
        if (hud) {
          const ours = hud.forts.filter((f) => f.kingdom === 'valerion');
          const population = ours.reduce((sum, f) => sum + Math.round(f.population), 0);
          const avgUnrest = ours.length > 0 ? ours.reduce((sum, f) => sum + f.unrest, 0) / ours.length : 0;
          kingdomContext = {
            kingdomName: hud.kingdomName,
            gold: hud.money,
            food: hud.goods.food,
            fish: hud.goods.fish,
            population,
            avgUnrest,
            troops: hud.ourTotalTroops,
            legitimacy: Math.round(hud.extras.dynasty.legitimacy),
            activeCrisis: hud.hereCrisis,
          };
        }
        return (
          <FarmFrenzyView
            connectedToKingdom
            kingdomContext={kingdomContext}
            onSyncToKingdom={(reward) => engineRef.current?.applyFarmSync(reward)}
            onClose={closeFarmFrenzy}
          />
        );
      })()}
    </div>
  );
}
