import { useState } from 'react';
import type { WarsEarthHudSnap } from '../game/wars/WarsEarthEngine';
import { TABS_FACTIONS, UNIT_CATEGORIES, UNIT_SPECS, UNIT_TYPES, type TabsFaction, type Team, type UnitCategory, type UnitType } from '../game/wars/units';

const SPEEDS = [
  { label: 'PAUSE', val: 0 },
  { label: '0.15×', val: 0.15 },
  { label: '0.35×', val: 0.35 },
  { label: '1×', val: 1 },
  { label: '2×', val: 2 },
  { label: '3×', val: 3 },
] as const;

export function TabsSandboxBar({
  hud,
  onSelectUnit,
  onSelectTeam,
  onSelectBrush,
  onSetTimeScale,
  onToggleFreeCam,
  onStartFight,
  onClearField,
  onExit,
}: {
  hud: WarsEarthHudSnap;
  onSelectUnit: (u: UnitType) => void;
  onSelectTeam: (t: Team) => void;
  onSelectBrush: (n: 1 | 5 | 10) => void;
  onSetTimeScale: (s: number) => void;
  onToggleFreeCam: () => void;
  onStartFight: () => void;
  onClearField: () => void;
  onExit: () => void;
}) {
  const [cat, setCat] = useState<UnitCategory>('tabs');
  const [faction, setFaction] = useState<TabsFaction>('tribal');
  const activeFaction = TABS_FACTIONS.find((f) => f.id === faction) ?? TABS_FACTIONS[0];
  const units = cat === 'tabs'
    ? activeFaction.units
    : UNIT_TYPES.filter((u) => cat === 'all' || UNIT_SPECS[u].category === cat);

  return (
    <div className="pointer-events-auto fixed inset-x-3 bottom-3 z-25 flex flex-col gap-2 rounded-2xl border border-blue-400/40 bg-zinc-950/92 p-3 shadow-2xl backdrop-blur-md">
      {/* Top Control Row: Team, Brush, Time-Scale Slow-Mo, Fight, Clear, Free-Cam */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-display text-sm font-bold tracking-wider text-blue-300">TABS SANDBOX</span>
          <button
            onClick={() => onSelectTeam('blue')}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
              hud.tabsTeam === 'blue' ? 'border-blue-300 bg-blue-600 text-white' : 'border-white/15 bg-white/5 text-zinc-300'
            }`}
          >
            BLUE TEAM
          </button>
          <button
            onClick={() => onSelectTeam('red')}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
              hud.tabsTeam === 'red' ? 'border-red-300 bg-red-600 text-white' : 'border-white/15 bg-white/5 text-zinc-300'
            }`}
          >
            RED TEAM
          </button>
          <div className="mx-1 h-4 w-px bg-white/15" />
          {([1, 5, 10] as const).map((n) => (
            <button
              key={n}
              onClick={() => onSelectBrush(n)}
              className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                hud.tabsBrush === n ? 'border-amber-300 bg-amber-500 text-black' : 'border-white/15 bg-white/5 text-zinc-300'
              }`}
            >
              {n}×
            </button>
          ))}
        </div>

        {/* TABS Time-Scale Slow-Mo Controls */}
        <div className="flex flex-wrap items-center gap-1">
          {SPEEDS.map((sp) => (
            <button
              key={sp.label}
              onClick={() => onSetTimeScale(sp.val)}
              className={`rounded-md border px-2 py-1 text-[10.5px] font-bold ${
                hud.timeScale === sp.val ? 'border-cyan-300 bg-cyan-400 text-black' : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={onStartFight}
            className="rounded-md bg-amber-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-black hover:bg-amber-300"
          >
            START FIGHT!
          </button>
          <button
            onClick={onToggleFreeCam}
            className="rounded-md border border-sky-400/50 bg-sky-950/80 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-800/80"
          >
            {hud.tabsFreeCam ? 'GOD CAM ON (C)' : 'POSSESSING (C)'}
          </button>
          <button
            onClick={onClearField}
            className="rounded-md border border-red-400/40 bg-red-950/70 px-2.5 py-1 text-[11px] font-bold text-red-200 hover:bg-red-800/70"
          >
            CLEAR
          </button>
          <button
            onClick={onExit}
            className="rounded-md border border-white/25 px-2.5 py-1 text-[11px] font-bold hover:bg-white/15"
          >
            EXIT
          </button>
        </div>
      </div>

      {/* Faction Tabs */}
      <div className="flex flex-wrap items-center gap-1">
        {UNIT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              cat === c.id ? 'border-blue-400 bg-blue-600/40 text-white' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
            }`}
          >
            {c.label}
          </button>
        ))}
        <span className="ml-auto text-[10.5px] text-zinc-400">
          {hud.warPhase === 'battle'
            ? 'Battle live: Click any living soldier to POSSESS them · Right-drag to look · WASD fly'
            : 'Left-click 3D ground to place units · Right-drag to look · WASD + Q/E fly'}
        </span>
      </div>

      {/* 14 TABS Faction Pills when viewing TABS tab */}
      {cat === 'tabs' && (
        <div className="flex flex-wrap items-center gap-1">
          {TABS_FACTIONS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFaction(f.id)}
              className={`rounded border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider transition ${
                faction === f.id ? 'border-white text-white shadow' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
              }`}
              style={faction === f.id ? { backgroundColor: f.color } : undefined}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Scrollable TABS Unit Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {units.map((u) => {
          const sp = UNIT_SPECS[u];
          const active = hud.tabsUnit === u;
          return (
            <button
              key={u}
              onClick={() => onSelectUnit(u)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left transition ${
                active
                  ? 'border-amber-300 bg-amber-500/30 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-200 hover:border-white/30 hover:bg-white/15'
              }`}
            >
              <div className="text-[11px] font-bold leading-tight">{sp.name}</div>
              <div className="text-[9.5px] text-zinc-400">{sp.hp} HP · {sp.role}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
