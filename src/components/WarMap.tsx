import { useEffect, useMemo, useRef, useState } from 'react';
import type { WarsEarthHudSnap } from '../game/wars/WarsEarthEngine';
import { KINGDOMS, KINGDOM_ARMIES, KINGDOM_ORDER, formatTroops, nearestFort, type KingdomFort } from '../game/wars/earthKingdoms';
import { BUILDINGS, type WorldBattle } from '../game/wars/realm';
import { UNIT_SPECS } from '../game/wars/units';
import { GlobeScene, greatCirclePoint, rulerAt, type GlobeWarArc } from './globeScene';

export function WarMap({
  hud,
  onMarch,
  onRaid,
  onSpectate,
  onSetMapSpeed,
  onSparkWar,
  onTriggerThreat,
  onClose,
}: {
  hud: WarsEarthHudSnap;
  onMarch: (id: string) => void;
  onRaid: (id: string) => void;
  onSpectate: (battleId: string) => void;
  onSetMapSpeed: (speed: number) => void;
  onSparkWar: () => void;
  onTriggerThreat: (kind: 'raid' | 'siege') => void;
  onClose: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeScene | null>(null);
  const pins = useRef(new Map<string, HTMLButtonElement>());
  const warPins = useRef(new Map<string, HTMLButtonElement>());
  const hereDot = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const press = useRef({ x: 0, y: 0, moved: 0 });
  const [pick, setPick] = useState<string>(hud.reachable[0] ?? hud.hereId);
  const [selectedWarId, setSelectedWarId] = useState<string | null>(hud.worldBattles[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);

  const { forts, worldBattles } = hud;
  const live = useRef(forts);
  live.current = forts;
  const liveWars = useRef(worldBattles);
  liveWars.current = worldBattles;

  const f = forts.find((e) => e.id === pick) ?? forts[0];
  const here = forts.find((e) => e.id === hud.hereId) ?? forts[0];
  const reach = useMemo(() => new Set(hud.reachable), [hud.reachable]);
  const owners = forts.map((e) => e.kingdom).join();

  const selectedWar: WorldBattle | null = useMemo(() => {
    if (selectedWarId) {
      const exact = worldBattles.find((b) => b.id === selectedWarId);
      if (exact) return exact;
    }
    return worldBattles.find((b) => b.targetFortId === pick) ?? null;
  }, [selectedWarId, worldBattles, pick]);

  useEffect(() => {
    const el = host.current!;
    let g: GlobeScene;
    try { g = new GlobeScene(el); } catch { setFailed(true); return; }
    globe.current = g;
    g.flyTo(here, 3.0, true);
    const fit = new ResizeObserver(() => g.resize(el.clientWidth, el.clientHeight));
    fit.observe(el);
    const place = (node: HTMLElement | null | undefined, p: { x: number; y: number } | null, scale = 1) => {
      if (!node) return;
      node.style.visibility = p ? 'visible' : 'hidden';
      if (p) node.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale})`;
    };
    g.onFrame = () => {
      const scale = Math.min(1.25, Math.max(0.6, 1.5 - (g.distance - 1) * 0.55));
      const allForts = live.current;
      for (const e of allForts) place(pins.current.get(e.id), g.project(e), scale);
      place(hereDot.current, g.project(here), scale);

      for (const b of liveWars.current) {
        const node = warPins.current.get(b.id);
        if (!node) continue;
        const from = allForts.find((ft) => ft.id === b.fromFortId);
        const to = allForts.find((ft) => ft.id === b.targetFortId);
        if (!from || !to) { node.style.visibility = 'hidden'; continue; }
        const pt = b.phase === 'marching' ? greatCirclePoint(from, to, b.progress) : to;
        place(node, g.project(pt), Math.min(1.15, Math.max(0.75, scale * 1.05)));
      }
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); g.zoom(Math.exp(e.deltaY * 0.0012)); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel);
      fit.disconnect();
      g.dispose();
      globe.current = null;
    };
    // The globe lives as long as the map is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Repaint political territories when a fort changes hands.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { globe.current?.paint(live.current); }, [owners]);

  // Sync live 3D war arcs, marching orbs, and clash shockwave rings onto the globe.
  useEffect(() => {
    const g = globe.current;
    if (!g) return;
    const arcs: GlobeWarArc[] = [];
    for (const b of worldBattles) {
      const from = forts.find((ft) => ft.id === b.fromFortId);
      const to = forts.find((ft) => ft.id === b.targetFortId);
      if (!from || !to) continue;
      arcs.push({
        id: b.id,
        from,
        to,
        colorHex: KINGDOMS[b.attacker].colorHex,
        progress: b.progress,
        phase: b.phase,
        isThreatToPlayer: b.defender === 'valerion',
      });
    }
    g.setWars(arcs);
  }, [worldBattles, forts]);

  useEffect(() => {
    const to = live.current.find((e) => e.id === pick);
    const ours = live.current.filter((e) => e.kingdom === 'valerion');
    const canMarch = to && to.kingdom !== 'valerion' && reach.has(to.id);
    globe.current?.march(canMarch ? nearestFort(ours, to.lon, to.lat) : null, canMarch ? to : null);
  }, [pick, owners, reach]);

  const select = (e: KingdomFort, dist?: number) => {
    setPick(e.id);
    const warAt = worldBattles.find((b) => b.targetFortId === e.id);
    setSelectedWarId(warAt?.id ?? null);
    globe.current?.flyTo(e, dist);
  };

  const focusWar = (b: WorldBattle) => {
    setSelectedWarId(b.id);
    setPick(b.targetFortId);
    const from = forts.find((ft) => ft.id === b.fromFortId);
    const to = forts.find((ft) => ft.id === b.targetFortId);
    if (from && to) {
      const pt = b.phase === 'marching' ? greatCirclePoint(from, to, b.progress) : to;
      globe.current?.flyTo(pt, 1.85);
    }
  };

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return forts.filter((e) => [e.name, e.country, KINGDOMS[e.kingdom].name].some((s) => s.toLowerCase().includes(q)));
    }
    return forts.filter((e) => reach.has(e.id)).sort((a, b) => a.garrison - b.garrison);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, owners, reach]);

  const kd = KINGDOMS[f.kingdom];
  const ours = f.kingdom === 'valerion';
  const inReach = reach.has(f.id);
  const army = KINGDOM_ARMIES[f.kingdom];
  const troops = [...new Set([...army.line, ...army.ranged, ...army.elite])].map((u) => UNIT_SPECS[u].name).join(', ');
  const count = (k: string) => forts.filter((e) => e.kingdom === k).length;
  const lands = useMemo(() => {
    const all = new Map<string, boolean>();
    for (const e of forts) all.set(e.country, (all.get(e.country) ?? true) && e.kingdom === 'valerion');
    return { total: all.size, ours: [...all.values()].filter(Boolean).length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owners]);

  const local = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const hover = (e: React.PointerEvent) => {
    const el = tip.current;
    const g = globe.current;
    if (!el || !g) return;
    const p = local(e);
    const warPin = (e.target as HTMLElement).closest<HTMLElement>('[data-war]')?.dataset.war;
    if (warPin) {
      const b = worldBattles.find((w) => w.id === warPin);
      if (b) {
        const tgt = forts.find((o) => o.id === b.targetFortId);
        el.style.visibility = 'visible';
        el.textContent = `${KINGDOMS[b.attacker].short} vs ${KINGDOMS[b.defender].short} · ${b.kind.toUpperCase()} at ${tgt?.name ?? ''}`;
        el.style.transform = `translate(${p.x}px, ${p.y - 22}px) translate(-50%, -100%)`;
        return;
      }
    }
    const pin = (e.target as HTMLElement).closest<HTMLElement>('[data-fort]')?.dataset.fort;
    const fort = pin && forts.find((o) => o.id === pin);
    const at = fort ? { country: fort.country, fort } : (() => { const q = g.pick(p.x, p.y); return q && rulerAt(forts, q); })();
    el.style.visibility = at ? 'visible' : 'hidden';
    if (!at) return;
    el.textContent = `${fort ? `${fort.name}, ` : ''}${at.country} · ${KINGDOMS[at.fort.kingdom].name}`;
    el.style.transform = `translate(${p.x}px, ${p.y - 18}px) translate(-50%, -100%)`;
  };

  const incomingOnUs = worldBattles.filter((b) => b.defender === 'valerion');

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#03060d] lg:flex-row">
      <div
        ref={host}
        className="relative min-h-[45vh] min-w-0 flex-1 overflow-hidden"
        onPointerDown={(e) => {
          press.current = { ...local(e), moved: 0 };
          const g = globe.current;
          if (e.target !== g?.canvas) return;
          g.held = true;
          g.halt();
          g.canvas.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const g = globe.current;
          if (!g?.held) { hover(e); return; }
          if (tip.current) tip.current.style.visibility = 'hidden';
          const p = local(e);
          const dx = p.x - press.current.x, dy = p.y - press.current.y;
          press.current = { ...p, moved: press.current.moved + Math.abs(dx) + Math.abs(dy) };
          if (press.current.moved > 4) g.drag(dx, dy);
        }}
        onPointerUp={(e) => {
          const g = globe.current;
          if (!g?.held) return;
          g.held = false;
          if (press.current.moved > 4) return;
          const p = local(e);
          const at = g.pick(p.x, p.y);
          const ruler = at && rulerAt(forts, at);
          if (ruler) setPick(ruler.fort.id);
        }}
        onPointerCancel={() => { if (globe.current) globe.current.held = false; }}
        onPointerLeave={() => { if (tip.current) tip.current.style.visibility = 'hidden'; }}
      >
        {failed && <div className="absolute inset-0 grid place-items-center p-8 text-center text-zinc-200">This browser could not start a second 3D view. Use the fort list to plan your march.</div>}
        {!failed && forts.map((e) => (
          <button
            key={e.id}
            ref={(n) => { if (n) pins.current.set(e.id, n); else pins.current.delete(e.id); }}
            data-fort={e.id}
            aria-label={`${e.name}, ${e.country}`}
            onClick={() => select(e)}
            style={{ visibility: 'hidden' }}
            className={`absolute left-0 top-0 flex h-5 w-5 items-center justify-center ${pick === e.id ? 'z-20' : e.isCapital || reach.has(e.id) || e.crisis !== 'none' ? 'z-10' : ''}`}
          >
            {reach.has(e.id) && <span className="absolute h-5 w-5 rounded-full border-2 border-white motion-safe:animate-ping" />}
            {e.crisis !== 'none' && (
              <span
                className={`absolute h-6 w-6 rounded-full border-2 ${
                  e.crisis === 'zombie'
                    ? 'animate-pulse border-emerald-400'
                    : e.crisis === 'plague'
                      ? 'border-lime-400'
                      : 'border-amber-400'
                }`}
              />
            )}
            <span
              className={`flex items-center justify-center rounded-sm border text-[10px] font-bold leading-none shadow-[0_1px_3px_#000] ${
                KINGDOMS[e.kingdom].color === '#18181b' || KINGDOMS[e.kingdom].color === '#3f3f46' ? 'text-white border-zinc-300' : 'text-black'
              } ${e.isCapital ? 'h-[18px] w-[18px]' : 'h-[11px] w-[11px]'} ${pick === e.id ? 'border-white ring-2 ring-white' : reach.has(e.id) ? 'border-white' : 'border-black/80'} ${hud.invasion?.fortId === e.id ? 'animate-pulse ring-2 ring-red-500' : ''}`}
              style={{ backgroundColor: KINGDOMS[e.kingdom].color }}
            >
              {e.isCapital ? '★' : ''}
            </span>
          </button>
        ))}

        {/* Live AI-vs-AI & Incoming Threat Battle Badges on the 3D Globe */}
        {!failed && worldBattles.map((b) => {
          const isThreat = b.defender === 'valerion';
          const isSelected = selectedWar?.id === b.id;
          const label = isThreat
            ? b.kind === 'raid' ? 'RAID ON US' : 'INVASION!'
            : b.phase === 'marching'
              ? `${KINGDOMS[b.attacker].short} →`
              : b.phase === 'looting'
                ? 'LOOTING'
                : 'BATTLE';
          return (
            <button
              key={b.id}
              ref={(n) => { if (n) warPins.current.set(b.id, n); else warPins.current.delete(b.id); }}
              data-war={b.id}
              onClick={() => focusWar(b)}
              style={{ visibility: 'hidden' }}
              className={`absolute left-0 top-0 z-25 flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition hover:scale-110 ${
                isThreat
                  ? 'animate-pulse border-red-300 bg-red-600/95 text-white'
                  : b.phase === 'looting'
                    ? 'border-orange-300 bg-orange-600/90 text-white'
                    : b.phase === 'fighting'
                      ? 'border-amber-300 bg-amber-500/95 text-black'
                      : 'border-white/50 bg-zinc-900/90 text-zinc-100'
              } ${isSelected ? 'ring-2 ring-white' : ''}`}
            >
              <span>{isThreat ? '!' : b.kind === 'raid' ? '🔥' : '⚔'}</span>
              <span>{label}</span>
            </button>
          );
        })}

        <div ref={hereDot} className="pointer-events-none absolute left-0 top-0 z-10 h-7 w-7 rounded-full border-2 border-blue-400" style={{ visibility: 'hidden' }} />
        <div ref={tip} className="pointer-events-none absolute left-0 top-0 z-30 whitespace-nowrap rounded bg-black/85 px-2 py-1 text-sm text-white" style={{ visibility: 'hidden' }} />

        {/* Top-Left Globe Status & Live War Speed Controls */}
        <div className="absolute left-4 top-4 flex max-w-[75%] flex-col gap-2">
          <div className="pointer-events-none rounded-lg border border-white/10 bg-black/80 px-4 py-2.5 backdrop-blur">
            <div className="font-display text-2xl font-bold text-blue-300">World War Map</div>
            <div className="text-sm text-zinc-200">
              You hold {hud.fortsOwned}/{hud.fortsTotal} forts · Army: <strong className="text-blue-300">{formatTroops(hud.ourTotalTroops)}</strong> · Countries: {lands.ours}/{lands.total} · <strong className="text-amber-300">{worldBattles.length} Live Wars</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/15 bg-black/80 px-2.5 py-1.5 backdrop-blur">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Globe Sim</span>
            {[0, 1, 2, 4].map((spd) => (
              <button
                key={spd}
                onClick={() => onSetMapSpeed(spd)}
                className={`rounded border px-2 py-0.5 text-[11px] font-bold transition ${
                  hud.mapSimSpeed === spd
                    ? 'border-amber-300 bg-amber-400 text-black'
                    : 'border-white/20 bg-white/5 text-zinc-200 hover:bg-white/15'
                }`}
              >
                {spd === 0 ? 'PAUSE' : `${spd}×`}
              </button>
            ))}
            <div className="mx-1 h-4 w-px bg-white/15" />
            <button
              onClick={onSparkWar}
              className="rounded border border-amber-400/50 bg-amber-950/70 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 hover:bg-amber-800/70"
            >
              + Spark AI War
            </button>
            <button
              onClick={() => onTriggerThreat('raid')}
              className="rounded border border-red-400/50 bg-red-950/70 px-2.5 py-0.5 text-[11px] font-bold text-red-200 hover:bg-red-800/70"
              title="Provoke a rival king to march on your fort & loot your village"
            >
              Provoke Attack on Us
            </button>
          </div>

          {incomingOnUs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-400/70 bg-red-950/90 px-3 py-2 text-xs text-red-100 shadow-lg">
              <span className="font-black text-red-300">
                INCOMING {incomingOnUs[0].kind.toUpperCase()}: {KINGDOMS[incomingOnUs[0].attacker].name} → {forts.find((ft) => ft.id === incomingOnUs[0].targetFortId)?.name} ({Math.ceil(incomingOnUs[0].eta)}s)
              </span>
              <button
                onClick={() => onMarch(incomingOnUs[0].targetFortId)}
                className="rounded bg-red-500 px-2.5 py-1 text-[11px] font-black text-white hover:bg-red-400"
              >
                DEFEND FORT NOW
              </button>
            </div>
          )}
        </div>

        <div className="absolute bottom-5 left-5 flex gap-2">
          <button aria-label="Zoom in" onClick={() => globe.current?.zoom(0.6)} className="h-10 w-10 rounded-md border border-white/25 bg-black/60 text-xl hover:bg-white/15">+</button>
          <button aria-label="Zoom out" onClick={() => globe.current?.zoom(1.65)} className="h-10 w-10 rounded-md border border-white/25 bg-black/60 text-xl hover:bg-white/15">−</button>
          <button onClick={() => select(here, 1.6)} className="h-10 rounded-md border border-white/25 bg-black/60 px-3 text-sm font-semibold hover:bg-white/15">My army</button>
        </div>
      </div>

      {/* Right Strategic Sidebar */}
      <div className="flex max-h-[50vh] w-full shrink-0 flex-col gap-4 overflow-y-auto border-white/15 bg-zinc-950 p-5 max-lg:border-t lg:max-h-none lg:w-96 lg:border-l">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-display text-xl font-bold leading-tight">{f.name}</div>
            <div className="text-sm text-zinc-200">{f.country}</div>
            <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
              <span className="h-3 w-3 shrink-0 rounded-sm border border-white/30" style={{ backgroundColor: kd.color }} />
              {kd.name}{f.isCapital ? ' (capital)' : ''}
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              {kd.rulerName} · {hud.diplomacy.relations[f.kingdom].stance.toUpperCase()}
              {f.crisis !== 'none' && <span className="ml-1.5 font-bold text-emerald-300">· {f.crisis.toUpperCase()}</span>}
              {(f.devastation ?? 0) > 0.1 && <span className="ml-1.5 font-bold text-orange-400">· LOOTED {Math.round(f.devastation * 100)}%</span>}
            </div>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-md border border-white/25 px-3 py-1.5 text-sm font-semibold hover:bg-white/15">Close (M)</button>
        </div>

        {/* Selected Live Battle Card with 3D Spectator Simulator Button */}
        {selectedWar && (() => {
          const atk = KINGDOMS[selectedWar.attacker];
          const def = KINGDOMS[selectedWar.defender];
          const tgt = forts.find((ft) => ft.id === selectedWar.targetFortId);
          const total = Math.max(1, selectedWar.attackerTroops + selectedWar.defenderTroops);
          const atkPct = Math.round((selectedWar.attackerTroops / total) * 100);
          const isPlayerDef = selectedWar.defender === 'valerion';
          return (
            <div className={`rounded-xl border p-3 ${isPlayerDef ? 'border-red-400/60 bg-red-950/40' : 'border-amber-400/50 bg-amber-950/25'}`}>
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider">
                <span className={isPlayerDef ? 'text-red-300' : 'text-amber-300'}>
                  {selectedWar.kind === 'raid' ? 'Village Raid' : 'Fort Siege'} · {selectedWar.phase}
                </span>
                <span className="tabular-nums text-zinc-300">
                  {selectedWar.phase === 'marching' ? `ETA ${Math.ceil(selectedWar.eta)}s` : `Walls ${Math.round(selectedWar.wallIntegrity)}%`}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs font-bold">
                <span style={{ color: atk.color === '#18181b' ? '#e4e4e7' : atk.color }}>
                  {atk.emblem} {atk.short} ({formatTroops(selectedWar.attackerTroops)})
                </span>
                <span className="text-zinc-500">vs</span>
                <span style={{ color: def.color === '#18181b' ? '#e4e4e7' : def.color }}>
                  {formatTroops(selectedWar.defenderTroops)} {def.short} {def.emblem}
                </span>
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-zinc-900">
                <div className="h-full transition-all" style={{ width: `${atkPct}%`, backgroundColor: atk.color }} />
                <div className="h-full transition-all" style={{ width: `${100 - atkPct}%`, backgroundColor: def.color }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-zinc-300">
                <span>Target: {tgt?.name}</span>
                {selectedWar.lootStolen > 0 && <span className="text-orange-300">Looted {selectedWar.lootStolen}g</span>}
              </div>
              {isPlayerDef ? (
                <button
                  onClick={() => onMarch(selectedWar.targetFortId)}
                  className="mt-2.5 w-full rounded-lg bg-red-500 px-3 py-2 text-xs font-black uppercase tracking-wider text-white transition hover:bg-red-400"
                >
                  Rush to Defend {tgt?.name}
                </button>
              ) : (
                <button
                  onClick={() => onSpectate(selectedWar.id)}
                  className="mt-2.5 w-full rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-2 text-xs font-black uppercase tracking-wider text-black shadow-lg transition hover:from-amber-300 hover:to-orange-400"
                >
                  Watch Battle Live (3D Simulator · No Control)
                </button>
              )}
            </div>
          );
        })()}

        {/* March / Conquer / Village Raid Actions */}
        <div className="space-y-2">
          <button
            disabled={!ours && !inReach}
            onClick={() => onMarch(f.id)}
            className={`w-full rounded-lg px-3 py-2.5 text-sm font-bold text-black transition disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300 ${ours ? 'bg-blue-400 hover:bg-blue-300' : 'bg-amber-400 hover:bg-amber-300'}`}
          >
            {ours ? 'Move the court here' : inReach ? `Siege & Conquer (${formatTroops(hud.ourTotalTroops)} troops)` : 'Out of reach'}
          </button>
          {!ours && inReach && (
            <button
              onClick={() => onRaid(f.id)}
              className="w-full rounded-lg border border-orange-400/60 bg-orange-950/60 px-3 py-2 text-xs font-bold uppercase tracking-wider text-orange-200 transition hover:bg-orange-800/70"
            >
              Launch Village Raid & Loot ({Math.max(1, Math.round((hud.march[f.id] ?? 10) * 0.5))} Food · Fast Pillage)
            </button>
          )}
          {!ours && !inReach && <div className="text-xs text-zinc-400">Capture a fort closer to it first.</div>}
        </div>

        <dl className="grid grid-cols-2 gap-y-1 text-xs">
          <dt className="text-zinc-400">Garrison</dt><dd className="text-right tabular-nums font-semibold">{formatTroops(f.garrison)}</dd>
          <dt className="text-zinc-400">Population</dt><dd className="text-right tabular-nums text-zinc-300">{formatTroops(f.population)}</dd>
          <dt className="text-zinc-400">Walls / Towers</dt><dd className="text-right tabular-nums text-sky-300">Lv.{f.town.walls} / Lv.{f.town.watchtower}</dd>
          {!ours && <><dt className="text-zinc-400">Loot if sacked</dt><dd className="text-right tabular-nums text-amber-300">{hud.loot[f.id]} gold</dd></>}
          {!ours && <><dt className="text-zinc-400">Food for siege</dt><dd className="text-right tabular-nums">{hud.march[f.id]} of {hud.goods.food}</dd></>}
          {BUILDINGS.map((b) => f.town[b.id] > 0 && (
            <div key={b.id} className="contents"><dt className="text-zinc-400">{b.name}</dt><dd className="text-right tabular-nums">Lv.{f.town[b.id]}</dd></div>
          ))}
        </dl>
        {!ours && <div className="text-xs text-zinc-300">They field {troops}, led by a {UNIT_SPECS[army.warlord].name}.</div>}

        {/* Live World Wars Feed (Click any AI vs AI war to fly to it or spectate in 3D!) */}
        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-300">Live World Wars ({worldBattles.length})</span>
            <span className="text-[10px] uppercase tracking-wider text-zinc-400">Click to watch</span>
          </div>
          {worldBattles.length === 0 ? (
            <div className="text-xs text-zinc-400">No wars active right now. Click &quot;+ Spark AI War&quot; to start one.</div>
          ) : (
            <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {worldBattles.map((b) => {
                const atk = KINGDOMS[b.attacker];
                const def = KINGDOMS[b.defender];
                const tgt = forts.find((ft) => ft.id === b.targetFortId);
                const isThreat = b.defender === 'valerion';
                return (
                  <li
                    key={b.id}
                    className={`rounded-lg border p-2 text-xs transition ${
                      selectedWar?.id === b.id
                        ? 'border-amber-300 bg-white/10'
                        : isThreat
                          ? 'border-red-500/60 bg-red-950/35'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button onClick={() => focusWar(b)} className="min-w-0 flex-1 text-left">
                        <div className="truncate font-bold text-white">
                          {atk.short} {b.kind === 'raid' ? 'raids' : 'vs'} {def.short}
                        </div>
                        <div className="truncate text-[10.5px] text-zinc-400">
                          {tgt?.name} · {b.phase === 'marching' ? `Marching (${Math.ceil(b.eta)}s)` : b.phase === 'looting' ? 'Looting village' : 'Battle clashing'}
                        </div>
                      </button>
                      {isThreat ? (
                        <button
                          onClick={() => onMarch(b.targetFortId)}
                          className="shrink-0 rounded bg-red-500 px-2 py-1 text-[10px] font-black text-white hover:bg-red-400"
                        >
                          DEFEND
                        </button>
                      ) : (
                        <button
                          onClick={() => onSpectate(b.id)}
                          className="shrink-0 rounded bg-amber-400 px-2 py-1 text-[10px] font-black text-black hover:bg-amber-300"
                        >
                          WATCH
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-white/10 pt-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
            aria-label="Find a country, fort or kingdom"
            placeholder="Find a country, fort or kingdom"
            className="w-full rounded-md border border-white/20 bg-black/50 px-3 py-2 text-sm placeholder:text-zinc-400"
          />
          <div className="mb-1 mt-3 text-sm font-semibold text-zinc-200">{query.trim() ? `${found.length} found` : 'Within marching distance'}</div>
          <ul className="max-h-44 overflow-y-auto">
            {found.map((e) => (
              <li key={e.id}>
                <button onClick={() => select(e, 1.6)} className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-white/10 ${pick === e.id ? 'bg-white/10' : ''}`}>
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: KINGDOMS[e.kingdom].color }} />
                  <span className="min-w-0 flex-1 truncate">{e.name}<span className="text-zinc-400"> {e.country}</span></span>
                  <span className="tabular-nums text-zinc-300">{formatTroops(e.garrison)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 text-sm font-semibold text-zinc-200">World Kingdoms & Armies</div>
          <ul className="space-y-1.5">
            {KINGDOM_ORDER.filter((k) => count(k) > 0)
              .sort((a, b) => hud.diplomacy.relations[b].totalTroops - hud.diplomacy.relations[a].totalTroops)
              .map((k) => {
                const rel = hud.diplomacy.relations[k];
                return (
                  <li key={k} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/30"
                      style={{ backgroundColor: KINGDOMS[k].color }}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">{KINGDOMS[k].short}</span>
                    <span className="tabular-nums text-zinc-300">{formatTroops(rel.totalTroops)}</span>
                    <span className="w-6 text-right tabular-nums text-zinc-500">{count(k)}</span>
                  </li>
                );
              })}
          </ul>
        </div>
      </div>
    </div>
  );
}
