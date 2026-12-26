import { useEffect, useRef, useState } from 'react';
import { FarmFrenzyEngine } from '../game/farm/FarmFrenzyEngine';
import {
  BIOMES,
  COUNTRY_MARKETS,
  FACTORIES,
  FACTORY_ORDER,
  FARM_TIERS,
  HELPERS,
  LIVESTOCK,
  LIVESTOCK_ORDER,
  PRODUCTS,
  PRODUCT_ORDER,
  UPGRADES,
  UPGRADE_ORDER,
  VILLAGERS,
  VILLAGER_ORDER,
  type BiomeId,
  type FarmHudSnap,
  type FarmSyncReward,
  type KingdomLiveContext,
  type ProductId,
} from '../game/farm/farmTypes';
import type { KingdomId } from '../game/wars/earthKingdoms';

type OverlayModal = 'none' | 'trade' | 'airship' | 'upgrades' | 'villagers';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function FarmFrenzyView({
  connectedToKingdom = false,
  kingdomContext,
  onSyncToKingdom,
  onClose,
}: {
  connectedToKingdom?: boolean;
  kingdomContext?: KingdomLiveContext;
  onSyncToKingdom?: (reward: FarmSyncReward) => void;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FarmFrenzyEngine | null>(null);
  const syncRef = useRef(onSyncToKingdom);
  syncRef.current = onSyncToKingdom;

  const [hud, setHud] = useState<FarmHudSnap | null>(null);
  const [modal, setModal] = useState<OverlayModal>('none');
  const [selectedCountry, setSelectedCountry] = useState<KingdomId>('francia');
  const [truckCart, setTruckCart] = useState<Partial<Record<ProductId, number>>>({});
  const [barterMode, setBarterMode] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const eng = new FarmFrenzyEngine(
      el,
      (snap) => setHud(snap),
      (reward) => syncRef.current?.(reward),
    );
    engineRef.current = eng;
    return () => {
      eng.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (modal !== 'none') setModal('none');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, onClose]);

  const ownedInventoryItems = hud
    ? PRODUCT_ORDER.filter((pid) => (hud.inventory[pid] ?? 0) > 0)
    : [];

  const totalFoodReady = hud
    ? PRODUCT_ORDER.reduce((sum, pid) => {
        const qty = hud.inventory[pid] ?? 0;
        const spec = PRODUCTS[pid];
        return spec.category === 'supply' ? sum : sum + qty * spec.kingdomFood;
      }, 0)
    : 0;

  const activeCountry =
    COUNTRY_MARKETS.find((c) => c.kingdomId === selectedCountry) ?? COUNTRY_MARKETS[0];

  const cartStats = (() => {
    if (!hud) return { slots: 0, gold: 0, barterQty: 0 };
    let slots = 0;
    let gold = 0;
    const feverMul = hud.feverActive ? 1.5 : 1.0;
    const autumnMul = hud.season === 'autumn' ? 1.3 : 1.0;
    for (const pid of PRODUCT_ORDER) {
      const want = Math.min(truckCart[pid] ?? 0, hud.inventory[pid] ?? 0);
      if (want <= 0) continue;
      slots += want * PRODUCTS[pid].storageSize;
      const dem = activeCountry.demands.find((d) => d.product === pid)?.multiplier ?? 1.0;
      const trend = hud.marketTrend[pid] ?? 1.0;
      gold += Math.round(PRODUCTS[pid].basePrice * dem * trend * feverMul * autumnMul) * want;
    }
    const barterQty = Math.max(0, Math.round((gold / 100) * activeCountry.barterQtyPer100g));
    return { slots, gold, barterQty };
  })();

  const adjustCart = (pid: ProductId, delta: number) => {
    if (!hud) return;
    const have = hud.inventory[pid] ?? 0;
    setTruckCart((prev) => {
      const next = Math.max(0, Math.min(have, (prev[pid] ?? 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[pid];
      else copy[pid] = next;
      return copy;
    });
  };

  const loadAllHighDemand = () => {
    if (!hud) return;
    const next: Partial<Record<ProductId, number>> = {};
    let used = 0;
    const prioritized = [...ownedInventoryItems].sort((a, b) => {
      const ma = activeCountry.demands.find((d) => d.product === a)?.multiplier ?? 1;
      const mb = activeCountry.demands.find((d) => d.product === b)?.multiplier ?? 1;
      return PRODUCTS[b].basePrice * mb - PRODUCTS[a].basePrice * ma;
    });
    for (const pid of prioritized) {
      if (PRODUCTS[pid].category === 'supply') continue;
      const have = hud.inventory[pid] ?? 0;
      const size = PRODUCTS[pid].storageSize;
      const fit = Math.min(have, Math.floor((hud.truckCapacity - used) / size));
      if (fit > 0) {
        next[pid] = fit;
        used += fit * size;
      }
    }
    setTruckCart(next);
  };

  const totalVillagers = hud
    ? VILLAGER_ORDER.reduce((sum, r) => sum + hud.villagerCounts[r], 0)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Fullscreen Interactive 3D Farm Canvas */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full cursor-pointer" />

      {/* 3D Landmark World Badges */}
      {hud && modal === 'none' && hud.landmarkLabels.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.landmarkLabels.map((l) => (
            <div
              key={l.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border bg-zinc-950/78 px-2 py-0.5 text-center shadow-md backdrop-blur-sm ${
                l.ready ? 'animate-pulse border-emerald-400' : 'border-white/15'
              }`}
              style={{ left: `${l.x}%`, top: `${l.y}%` }}
            >
              <div className="text-[9px] font-black tracking-wider" style={{ color: l.accent }}>
                {l.title}
              </div>
              <div className="text-[8.5px] font-bold text-zinc-200">{l.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* 3D Animal Status Bubbles (Hungry, Sick, Golden, Baby, Near-Ready) */}
      {hud && modal === 'none' && hud.animalStatuses.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.animalStatuses.map((a) => (
            <div
              key={a.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
              style={{ left: `${a.x}%`, top: `${a.y}%` }}
            >
              {a.sick && (
                <div className="animate-bounce rounded border border-purple-400 bg-purple-950/90 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-purple-200">
                  SICK!
                </div>
              )}
              {!a.sick && a.hungry && (
                <div className="animate-bounce rounded border border-red-400 bg-red-950/90 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-red-200">
                  HUNGRY!
                </div>
              )}
              {!a.sick && !a.hungry && a.golden && (
                <div className="rounded bg-amber-400/90 px-1.5 py-0.2 text-[8px] font-black uppercase text-black">
                  ★ GOLD 2×
                </div>
              )}
              {!a.sick && !a.hungry && !a.golden && a.isBaby && (
                <div className="rounded bg-pink-500/85 px-1 text-[7.5px] font-black uppercase text-white">
                  BABY
                </div>
              )}
              {(a.hungry || a.produceRatio >= 0.72) && !a.sick && (
                <div className="h-1 w-10 overflow-hidden rounded-full bg-black/75">
                  <div
                    className={`h-full ${a.hungry ? 'bg-red-500' : 'bg-emerald-400'}`}
                    style={{ width: `${Math.round((a.hungry ? a.hungerRatio : a.produceRatio) * 100)}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3D Floating Popups */}
      {hud && hud.popups.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.popups.map((p) => (
            <div
              key={p.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-black tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                color: p.color,
                opacity: p.alpha,
                fontSize: `${Math.round(13 * p.scale)}px`,
              }}
            >
              {p.text}
            </div>
          ))}
        </div>
      )}

      {/* 3D Predator Cage Alerts */}
      {hud && hud.predatorAlerts.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.predatorAlerts.map((a) => (
            <div
              key={a.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border border-red-400 bg-black/85 px-2.5 py-1 text-center shadow-xl"
              style={{ left: `${a.x}%`, top: `${a.y}%` }}
            >
              <div className="text-[10px] font-black uppercase tracking-wider text-red-300">
                {a.incoming ? `INCOMING ${a.name}!` : a.clicksLeft === 0 ? a.name : `CLICK ${a.clicksLeft}× TO CAGE!`}
              </div>
              {!a.incoming && a.clicksLeft > 0 && (
                <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${((a.totalClicks - a.clicksLeft) / Math.max(1, a.totalClicks)) * 100}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TOP HUD BAR */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          {/* Left: Economy, Revenue, Farm Tier, Season & Weather */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/35 bg-zinc-950/88 px-3.5 py-2 shadow-xl backdrop-blur-md">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em]">
                <span className="text-amber-300">IMPERIAL FARM TYCOON</span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                  TIER {hud.farmTier}/4 · {hud.farmTierName}
                </span>
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                  {hud.season} {hud.year} · {hud.weather}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs font-bold">
                <span className="text-emerald-300 tabular-nums text-sm font-black">{hud.gold.toLocaleString()}g</span>
                <span className="text-lime-300 tabular-nums">+{hud.revenuePerMin}g/min</span>
                <span className="text-amber-200 tabular-nums">
                  HERD {hud.livestockCount}/{hud.livestockCap}
                </span>
                {hud.goldenAnimalCount > 0 && (
                  <span className="text-yellow-300 tabular-nums">★ GOLD {hud.goldenAnimalCount}</span>
                )}
                <span className="text-sky-300 tabular-nums">WATER {hud.water}/{hud.maxWater}</span>
              </div>
              {connectedToKingdom && kingdomContext && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-white/10 pt-1 text-[10.5px] font-bold">
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-blue-300">
                    {kingdomContext.kingdomName} LIVE
                  </span>
                  <span className="text-emerald-300 tabular-nums">Treasury {kingdomContext.gold.toLocaleString()}g</span>
                  <span className={kingdomContext.food < 60 ? 'animate-pulse text-red-300 tabular-nums' : 'text-lime-300 tabular-nums'}>
                    Food {kingdomContext.food}
                  </span>
                  <span className="text-sky-200 tabular-nums">
                    People {kingdomContext.population.toLocaleString()} ({Math.max(0, 100 - Math.round(kingdomContext.avgUnrest * 100))}% Happy)
                  </span>
                  <span className="text-amber-200 tabular-nums">Crown {kingdomContext.legitimacy}%</span>
                  {kingdomContext.activeCrisis !== 'none' && (
                    <span className="rounded bg-red-600/80 px-1.5 py-0.5 text-[9.5px] font-black uppercase text-white">
                      {kingdomContext.activeCrisis} CRISIS
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Center: Emergency Disaster Counterplay & Harvest Fever */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {(hud.disaster !== 'none' || hud.sickAnimalCount > 0) && (
              <div className="flex items-center gap-2 rounded-2xl border border-red-400/75 bg-red-950/90 px-3 py-1.5 shadow-xl">
                <div className="text-[11px] font-black uppercase tracking-wider text-red-200">
                  {hud.disaster === 'drought' && `SEVERE DROUGHT (${hud.disasterLeft}s)`}
                  {hud.disaster === 'blizzard' && `ARCTIC BLIZZARD (${hud.disasterLeft}s)`}
                  {hud.disaster === 'locusts' && `LOCUST SWARM (${hud.locustClicksLeft} hits left)`}
                  {(hud.disaster === 'plague' || (hud.disaster === 'none' && hud.sickAnimalCount > 0)) &&
                    `HERD PLAGUE (${hud.sickAnimalCount} sick)`}
                </div>
                <button
                  onClick={() => engineRef.current?.resolveDisaster()}
                  className="rounded-lg bg-amber-400 px-2.5 py-1 text-[10.5px] font-black uppercase text-black hover:bg-amber-300"
                >
                  {hud.disaster === 'drought' && 'IRRIGATE (220g)'}
                  {hud.disaster === 'blizzard' && 'LIGHT BRAZIERS (200g)'}
                  {hud.disaster === 'locusts' && 'DISPERSE SWARM!'}
                  {(hud.disaster === 'plague' || (hud.disaster === 'none' && hud.sickAnimalCount > 0)) &&
                    'CURE HERD (240g)'}
                </button>
              </div>
            )}

            <button
              onClick={() => engineRef.current?.activateFever()}
              disabled={!hud.feverActive && hud.feverCharge < 100}
              className={`rounded-xl border px-3 py-2 text-[11px] font-black uppercase tracking-wider transition ${
                hud.feverActive
                  ? 'animate-pulse border-amber-300 bg-amber-400 text-black shadow-[0_0_24px_rgba(251,191,36,0.75)]'
                  : hud.feverCharge >= 100
                    ? 'animate-bounce border-amber-300 bg-gradient-to-r from-amber-500 to-orange-500 text-black'
                    : 'border-white/15 bg-zinc-950/85 text-zinc-300'
              }`}
            >
              {hud.feverActive
                ? `FEVER ${hud.feverLeft.toFixed(0)}s!`
                : hud.feverCharge >= 100
                  ? 'ACTIVATE FEVER! (SPACE)'
                  : `FEVER ${hud.feverCharge}%${hud.combo >= 2 ? ` · ×${hud.combo}` : ''}`}
            </button>
          </div>

          {/* Right: Villagers & Expand Farm + Speed + Exit */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setModal('villagers')}
              className="rounded-lg border border-emerald-400/70 bg-gradient-to-b from-emerald-500 to-teal-600 px-3 py-1.5 text-[11px] font-black text-black shadow hover:from-emerald-400 hover:to-teal-500"
            >
              VILLAGERS ({totalVillagers}) &amp; EXPAND FARM
            </button>
            <button
              onClick={() => engineRef.current?.toggleSpeed()}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                hud.speed === 2
                  ? 'border-cyan-300 bg-cyan-400 text-black'
                  : 'border-white/20 bg-zinc-950/85 text-zinc-200 hover:bg-white/15'
              }`}
            >
              {hud.speed}× SPEED
            </button>
            <button
              onClick={() => engineRef.current?.setPaused(!hud.paused)}
              className="rounded-lg border border-white/20 bg-zinc-950/85 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/15"
            >
              {hud.paused ? 'RESUME' : 'PAUSE'}
            </button>
            <button
              onClick={() => engineRef.current?.toggleMute()}
              className="rounded-lg border border-white/20 bg-zinc-950/85 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/15"
            >
              {hud.soundMuted ? 'SFX OFF' : 'SFX ON'}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg border border-red-400/50 bg-red-950/85 px-3 py-1.5 text-[11px] font-black text-red-200 hover:bg-red-800/85"
            >
              {connectedToKingdom ? 'BACK TO KINGDOM' : 'MAIN MENU'}
            </button>
          </div>
        </div>
      )}

      {/* CENTER BANNER */}
      {hud?.banner && (
        <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-4">
          <div className="rounded-2xl border border-white/20 bg-zinc-950/85 px-6 py-2.5 text-center shadow-2xl backdrop-blur-md">
            <div className="font-display text-xl font-black tracking-wider" style={{ color: hud.banner.color }}>
              {hud.banner.title}
            </div>
            <div className="text-xs font-semibold text-zinc-200">{hud.banner.sub}</div>
          </div>
        </div>
      )}

      {/* LEFT DOCK: ALL 12 LIVESTOCK ANIMALS + HELPERS + WELL */}
      {hud && (
        <div className="pointer-events-auto absolute left-3 top-24 flex max-h-[63vh] w-52 flex-col gap-1.5 overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950/84 p-2.5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-emerald-300">
            <span>All 12 Animals</span>
            <span className="text-zinc-400">{hud.livestockCount}/{hud.livestockCap}</span>
          </div>
          {LIVESTOCK_ORDER.map((sp) => {
            const spec = LIVESTOCK[sp];
            const count = hud.animalCounts[sp];
            const canBuy = hud.gold >= spec.cost && hud.livestockCount < hud.livestockCap;
            return (
              <button
                key={sp}
                disabled={!canBuy}
                onClick={() => engineRef.current?.buyAnimal(sp)}
                title={spec.desc}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-left transition enabled:hover:border-emerald-400/60 enabled:hover:bg-emerald-950/50 disabled:opacity-40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: spec.color }} />
                    <span className="truncate">{spec.name}</span>
                  </div>
                  <div className="text-[9.5px] text-zinc-400">
                    {PRODUCTS[spec.product].short} · Own {count}
                    {spec.droughtProof && <span className="ml-1 text-amber-300">☀</span>}
                    {spec.winterHardiness && <span className="ml-1 text-sky-300">❄</span>}
                  </div>
                </div>
                <span className="ml-1 shrink-0 text-[11px] font-black text-emerald-300">{spec.cost}g</span>
              </button>
            );
          })}

          <div className="mt-1 border-t border-white/10 pt-1.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
            Animal Helpers
          </div>
          {(['cat', 'dog'] as const).map((h) => {
            const spec = HELPERS[h];
            const count = hud.animalCounts[h];
            const maxed = count >= spec.maxCount;
            return (
              <button
                key={h}
                disabled={maxed || hud.gold < spec.cost}
                onClick={() => engineRef.current?.buyAnimal(h)}
                title={spec.desc}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-left transition enabled:hover:border-amber-400/60 enabled:hover:bg-amber-950/50 disabled:opacity-40"
              >
                <div>
                  <div className="text-[11px] font-bold text-white">{spec.name}</div>
                  <div className="text-[9.5px] text-zinc-400">
                    {count}/{spec.maxCount} · {h === 'cat' ? 'Auto-Collect' : 'Guard Predators'}
                  </div>
                </div>
                <span className="text-[11px] font-black text-amber-300">{maxed ? 'MAX' : `${spec.cost}g`}</span>
              </button>
            );
          })}

          <div className="mt-1 border-t border-white/10 pt-1.5 space-y-1">
            <button
              onClick={() => engineRef.current?.refillWell()}
              disabled={hud.wellRefilling || hud.water >= hud.maxWater}
              className="w-full rounded-lg border border-sky-400/50 bg-sky-950/70 px-2 py-1.5 text-[10.5px] font-bold text-sky-200 hover:bg-sky-800/70 disabled:opacity-40"
            >
              {hud.wellRefilling ? 'REFILLING...' : `REFILL WELL (W) · ${hud.water}/${hud.maxWater}`}
            </button>
            {hud.upgrades.well >= 4 && (
              <button
                onClick={() => engineRef.current?.toggleAutoSprinkler()}
                className={`w-full rounded-lg border px-2 py-1 text-[10px] font-bold ${
                  hud.autoSprinkler
                    ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
                    : 'border-white/15 bg-white/5 text-zinc-300'
                }`}
              >
                AUTO-SPRINKLER: {hud.autoSprinkler ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* RIGHT DOCK: ALL 6 FACTORIES & KITCHENS */}
      {hud && (
        <div className="pointer-events-auto absolute right-3 top-24 flex max-h-[63vh] w-60 flex-col gap-1.5 overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950/84 p-2.5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
              Factories &amp; Kitchens
            </span>
            <span className="text-[9.5px] text-zinc-400">Click active: Turbo!</span>
          </div>

          {FACTORY_ORDER.map((fid) => {
            const spec = FACTORIES[fid];
            const st = hud.factories[fid];
            const recipe = spec.recipes[st.recipeIndex];
            const nextCost =
              st.level === 0
                ? spec.buildCost
                : Math.round(spec.upgradeBaseCost * Math.pow(1.42, st.level - 1));
            const maxed = st.level >= spec.maxLevel;

            return (
              <div key={fid} className="rounded-xl border border-white/12 bg-white/5 p-2">
                <div className="flex items-center justify-between gap-1">
                  <div className="text-[11px] font-bold text-white">
                    {spec.short}{' '}
                    {st.level > 0 && <span className="text-amber-300">Lv.{st.level}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    {st.level >= 3 && (
                      <button
                        onClick={() => engineRef.current?.toggleFactoryAuto(fid)}
                        title="Auto-Craft whenever ingredients are ready (Lv.3+)"
                        className={`rounded px-1.5 py-0.5 text-[9px] font-black transition ${
                          st.autoCraft
                            ? 'bg-emerald-400 text-black'
                            : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                        }`}
                      >
                        AUTO
                      </button>
                    )}
                    <button
                      disabled={maxed || hud.gold < nextCost}
                      onClick={() => engineRef.current?.buildOrUpgradeFactory(fid)}
                      className="rounded bg-amber-500/85 px-1.5 py-0.5 text-[9.5px] font-black text-black transition enabled:hover:bg-amber-400 disabled:opacity-35"
                    >
                      {maxed ? 'MAX' : st.level === 0 ? `BUILD ${nextCost}g` : `UPG ${nextCost}g`}
                    </button>
                  </div>
                </div>

                {st.level > 0 && (
                  <>
                    {spec.recipes.length > 1 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {spec.recipes.map((r, idx) => (
                          <button
                            key={r.id}
                            onClick={() => engineRef.current?.setFactoryRecipe(fid, idx)}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                              st.recipeIndex === idx
                                ? 'bg-blue-500 text-white'
                                : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                            }`}
                          >
                            {r.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-1 text-[9.5px] text-zinc-300">
                      {recipe.inputs.map((i) => `${i.qty} ${PRODUCTS[i.product].short}`).join(' + ')} →{' '}
                      <strong className="text-emerald-300">{PRODUCTS[recipe.output].short}</strong>
                    </div>

                    <button
                      onClick={() => engineRef.current?.triggerFactory(fid)}
                      className={`mt-1.5 w-full overflow-hidden rounded-md border px-2 py-1 text-[10px] font-black uppercase tracking-wider transition ${
                        st.busy
                          ? 'border-orange-400 bg-orange-950/70 text-orange-200 hover:bg-orange-800/80'
                          : st.canStart
                            ? 'border-emerald-400 bg-emerald-600/80 text-white hover:bg-emerald-500'
                            : 'border-white/10 bg-white/5 text-zinc-400'
                      }`}
                    >
                      {st.busy
                        ? `${st.overclocked ? 'TURBO! ' : 'BOOST '}${Math.round(st.progress * 100)}% (×${st.batchCount})`
                        : st.canStart
                          ? `CRAFT ${PRODUCTS[recipe.output].short}`
                          : 'NEED INPUTS'}
                    </button>
                    {st.busy && (
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={`h-full transition-all ${st.overclocked ? 'bg-amber-400' : 'bg-emerald-400'}`}
                          style={{ width: `${Math.round(st.progress * 100)}%` }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* BOTTOM BAR: WAREHOUSE + ACTIONS */}
      {hud && (
        <div className="pointer-events-auto absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-zinc-950/88 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-3 text-[10px] font-black uppercase tracking-wider">
              <span className="text-amber-300">
                WAREHOUSE {hud.warehouseUsed}/{hud.warehouseCap}
              </span>
              {hud.chestActive && (
                <span className="animate-pulse rounded bg-amber-400/25 px-1.5 py-0.5 text-amber-300">
                  ★ GOLDEN CHEST ON MAP!
                </span>
              )}
              <span className="text-zinc-400">
                Drag soil: grass · Click animal: pet (+32%) · C: Collect All · W: Well · S: Sell
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ownedInventoryItems.length === 0 ? (
                <span className="text-xs text-zinc-500">
                  Warehouse empty. Grow grass, hire villagers &amp; collect fresh products!
                </span>
              ) : (
                ownedInventoryItems.map((pid) => {
                  const spec = PRODUCTS[pid];
                  const qty = hud.inventory[pid] ?? 0;
                  return (
                    <div
                      key={pid}
                      title={`${spec.name} · Base ${spec.basePrice}g`}
                      className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2 py-1 text-xs font-bold"
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: spec.color }} />
                      <span className="text-zinc-100">{spec.short}</span>
                      <span className="tabular-nums text-amber-300">×{qty}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => engineRef.current?.collectAllItems()}
              className="rounded-xl border border-cyan-400/50 bg-cyan-950/80 px-2.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-800/80"
            >
              COLLECT ALL (C)
            </button>

            <button
              disabled={hud.truckBusy || ownedInventoryItems.length === 0}
              onClick={() => engineRef.current?.quickSellAll()}
              className="rounded-xl border border-emerald-400/60 bg-emerald-600/85 px-3 py-2 text-xs font-black text-white transition enabled:hover:bg-emerald-500 disabled:opacity-40"
            >
              {hud.truckBusy
                ? `TRUCK ${Math.round(hud.truckProgress * 100)}% (+${hud.truckPayloadGold}g)`
                : 'QUICK SELL TRUCK'}
            </button>

            <button
              onClick={() => {
                setTruckCart({});
                setModal('trade');
              }}
              className="rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-600 px-3.5 py-2 text-xs font-black text-black shadow-[0_0_18px_rgba(245,158,11,0.35)] hover:from-amber-300 hover:to-amber-500"
            >
              WORLD COUNTRY TRADE ({hud.contracts.length})
            </button>

            <button
              disabled={totalFoodReady <= 0}
              onClick={() => engineRef.current?.supplyKingdomWithFood()}
              title="Send farm food to feed your people & army, calm unrest, grow population & stock royal feasts!"
              className="rounded-xl border border-lime-400/60 bg-lime-950/80 px-3 py-2 text-xs font-bold text-lime-200 transition enabled:hover:bg-lime-800/80 disabled:opacity-40"
            >
              FEED PEOPLE &amp; KINGDOM (+{totalFoodReady})
            </button>

            <button
              onClick={() => setModal('airship')}
              className="rounded-xl border border-sky-400/50 bg-sky-950/80 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-800/80"
            >
              {hud.airshipBusy ? `AIRSHIP ${Math.round(hud.airshipProgress * 100)}%` : 'AIRSHIP'}
            </button>

            <button
              onClick={() => setModal('upgrades')}
              className="rounded-xl border border-purple-400/50 bg-purple-950/80 px-3 py-2 text-xs font-bold text-purple-200 hover:bg-purple-800/80"
            >
              UPGRADES
            </button>
          </div>
        </div>
      )}

      {/* MODAL 1: VILLAGERS, FARM EXPANSION & BIOMES */}
      {hud && modal === 'villagers' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-emerald-400/45 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-display text-2xl font-black text-emerald-300">
                  VILLAGER AUTOMATION &amp; FARM ESTATE EXPANSION
                </div>
                <div className="text-xs text-zinc-300">
                  Expand your 3D farm land to hold up to 80 animals, hire 3D villager workers to automate everything &amp; grow passive revenue (+{hud.revenuePerMin}g/min)!
                </div>
              </div>
              <button
                onClick={() => setModal('none')}
                className="rounded-lg border border-white/20 px-3 py-1 text-xs font-bold hover:bg-white/15"
              >
                Close (ESC)
              </button>
            </div>

            <div className="mt-4 space-y-4 overflow-y-auto pr-1">
              {/* Expand Farm Tier Card */}
              <div className="rounded-xl border border-amber-400/45 bg-amber-950/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black uppercase tracking-widest text-amber-300">
                      Current Farm Estate: Tier {hud.farmTier}/4 — {hud.farmTierName}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-200">
                      {FARM_TIERS[hud.farmTier - 1].desc}
                    </div>
                  </div>
                  {hud.farmTier < FARM_TIERS.length ? (() => {
                    const next = FARM_TIERS[hud.farmTier];
                    return (
                      <button
                        disabled={hud.gold < next.upgradeCost}
                        onClick={() => engineRef.current?.expandFarmEstate()}
                        className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2.5 text-xs font-black uppercase text-black shadow-lg enabled:hover:from-amber-300 enabled:hover:to-amber-400 disabled:opacity-40"
                      >
                        EXPAND TO {next.name.toUpperCase()} ({next.upgradeCost.toLocaleString()}g)
                      </button>
                    );
                  })() : (
                    <span className="rounded-lg bg-emerald-500/25 px-3 py-1.5 text-xs font-black text-emerald-300">
                      MAX IMPERIAL DOMAIN!
                    </span>
                  )}
                </div>

                {/* Biome Switcher */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <span className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400">
                    Switch 3D Landscape Biome:
                  </span>
                  {(['meadow', 'savannah', 'arctic', 'imperial'] as BiomeId[]).map((b) => (
                    <button
                      key={b}
                      onClick={() => engineRef.current?.switchBiome(b)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase transition ${
                        hud.biome === b
                          ? 'border-white bg-white/20 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
                      }`}
                    >
                      {BIOMES[b].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5 Villager Automation Workers */}
              <div>
                <div className="mb-2 text-xs font-black uppercase tracking-widest text-emerald-300">
                  Hire 3D Villager Workers (Cap {FARM_TIERS[hud.farmTier - 1].maxVillagersPerRole} per role at Tier {hud.farmTier})
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {VILLAGER_ORDER.map((role) => {
                    const spec = VILLAGERS[role];
                    const cur = hud.villagerCounts[role];
                    const maxForTier = Math.min(spec.maxCount, FARM_TIERS[hud.farmTier - 1].maxVillagersPerRole);
                    const cost = Math.round(spec.cost * Math.pow(1.28, cur));
                    const maxed = cur >= maxForTier;
                    return (
                      <div
                        key={role}
                        className="flex flex-col justify-between rounded-xl border border-white/12 bg-white/5 p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold" style={{ color: spec.color }}>
                              {spec.name}
                            </span>
                            <span className="text-xs font-black text-zinc-200">
                              {cur}/{maxForTier} · +{spec.revenuePerMin}g/min
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-zinc-400">{spec.desc}</div>
                        </div>
                        <button
                          disabled={maxed || hud.gold < cost}
                          onClick={() => engineRef.current?.hireVillager(role)}
                          className="mt-3 w-full rounded-lg bg-emerald-500/85 py-1.5 text-xs font-black text-black transition enabled:hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500"
                        >
                          {maxed ? 'TIER CAP REACHED' : `HIRE ${spec.name.toUpperCase()} (${cost}g)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: WORLD COUNTRY TRADE EXCHANGE */}
      {hud && modal === 'trade' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="font-display text-2xl font-black tracking-wider text-amber-300">
                  WORLD COUNTRY TRADE EXCHANGE
                </div>
                <div className="text-xs text-zinc-300">
                  Sell handcrafted foods, saddles, garments &amp; caged predators to foreign empires for up to 2.1× gold, Kingdom Wood/Stone/Metal/Ore, and Diplomacy!
                  {hud.season === 'autumn' && <span className="ml-1 font-bold text-amber-300">(AUTUMN BOOM +30%!)</span>}
                </div>
              </div>
              <button
                onClick={() => setModal('none')}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-bold hover:bg-white/15"
              >
                Close (ESC)
              </button>
            </div>

            <div className="mt-4 grid min-h-0 flex-1 gap-5 overflow-y-auto lg:grid-cols-[1.15fr_1.45fr]">
              <div className="space-y-2.5">
                <div className="text-xs font-black uppercase tracking-widest text-amber-300">
                  Live Country Export Contracts ({hud.contracts.length})
                </div>
                {hud.contracts.map((c) => {
                  const canFulfill = c.items.every((it) => (hud.inventory[it.product] ?? 0) >= it.qty);
                  return (
                    <div key={c.id} className="rounded-xl border border-white/12 bg-white/5 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-sm font-black text-black"
                            style={{ backgroundColor: c.color }}
                          >
                            {c.emblem}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-white">{c.countryName}</div>
                            <div className="text-[10.5px] text-zinc-400">Expires in {fmtTime(c.timeLeft)}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-black text-emerald-300">+{c.rewardGold.toLocaleString()}g</div>
                          <div className="text-[10px] font-bold text-sky-300">
                            +{c.rewardRelation} Diplomacy
                            {c.rewardResource && ` · +${c.rewardResource.qty} ${c.rewardResource.good.toUpperCase()}`}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.items.map((it) => {
                          const have = hud.inventory[it.product] ?? 0;
                          const ok = have >= it.qty;
                          return (
                            <span
                              key={it.product}
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                                ok
                                  ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
                                  : 'border-white/10 bg-black/40 text-zinc-300'
                              }`}
                            >
                              {PRODUCTS[it.product].name}: {have}/{it.qty}
                            </span>
                          );
                        })}
                      </div>

                      <button
                        disabled={!canFulfill}
                        onClick={() => engineRef.current?.fulfillContract(c.id)}
                        className="mt-2.5 w-full rounded-lg bg-emerald-500 py-1.5 text-xs font-black uppercase tracking-wider text-black transition enabled:hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500"
                      >
                        {canFulfill ? 'SHIP CONTRACT NOW!' : 'CRAFT REQUIRED GOODS FIRST'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col rounded-xl border border-white/12 bg-white/[0.03] p-3.5">
                <div className="text-xs font-black uppercase tracking-widest text-sky-300">
                  Direct Export Caravan to Foreign Kingdoms
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {COUNTRY_MARKETS.map((cm) => (
                    <button
                      key={cm.kingdomId}
                      onClick={() => setSelectedCountry(cm.kingdomId)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        selectedCountry === cm.kingdomId
                          ? 'border-white bg-white/20 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cm.color }} />
                      {cm.short}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 rounded-lg border border-white/10 bg-black/50 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      {activeCountry.emblem} {activeCountry.name}
                    </span>
                    <span className="text-[11px] font-bold text-amber-300">
                      Barter: {activeCountry.barterResource.toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-300">{activeCountry.specialty}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeCountry.demands.map((d) => (
                      <span key={d.product} className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                        {PRODUCTS[d.product].short} {d.multiplier.toFixed(2)}×
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-2.5 flex gap-2">
                  <button
                    onClick={() => setBarterMode(false)}
                    className={`flex-1 rounded-lg border py-1.5 text-xs font-bold ${
                      !barterMode
                        ? 'border-emerald-400 bg-emerald-600/35 text-white'
                        : 'border-white/15 bg-white/5 text-zinc-400'
                    }`}
                  >
                    Sell for Maximum Gold
                  </button>
                  <button
                    onClick={() => setBarterMode(true)}
                    className={`flex-1 rounded-lg border py-1.5 text-xs font-bold ${
                      barterMode
                        ? 'border-sky-400 bg-sky-600/35 text-white'
                        : 'border-white/15 bg-white/5 text-zinc-400'
                    }`}
                  >
                    Barter for {activeCountry.barterResource.toUpperCase()} + Gold
                  </button>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-300">
                    Truck Cargo: <strong className="text-white">{cartStats.slots}/{hud.truckCapacity}</strong>
                  </span>
                  <button
                    onClick={loadAllHighDemand}
                    className="rounded border border-amber-400/50 bg-amber-950/60 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 hover:bg-amber-800/70"
                  >
                    Auto-Load Best Cargo
                  </button>
                </div>

                <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {ownedInventoryItems.length === 0 ? (
                    <div className="py-6 text-center text-xs text-zinc-500">
                      No goods in warehouse yet.
                    </div>
                  ) : (
                    ownedInventoryItems.map((pid) => {
                      const spec = PRODUCTS[pid];
                      const have = hud.inventory[pid] ?? 0;
                      const sel = truckCart[pid] ?? 0;
                      const dem = activeCountry.demands.find((d) => d.product === pid)?.multiplier ?? 1;
                      const unitPrice = Math.round(spec.basePrice * dem * (hud.marketTrend[pid] ?? 1));
                      return (
                        <div
                          key={pid}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-white">{spec.name}</span>{' '}
                            <span className="text-zinc-400">(Have {have})</span>
                            {dem > 1 && (
                              <span className="ml-1.5 rounded bg-amber-500/25 px-1 text-[10px] font-black text-amber-300">
                                {dem.toFixed(1)}× HOT!
                              </span>
                            )}
                          </div>
                          <span className="tabular-nums font-bold text-emerald-300">{unitPrice}g</span>
                          <div className="flex items-center gap-1">
                            <button onClick={() => adjustCart(pid, -1)} className="h-6 w-6 rounded bg-white/10 font-bold hover:bg-white/20">-</button>
                            <span className="w-6 text-center tabular-nums font-black">{sel}</span>
                            <button onClick={() => adjustCart(pid, 1)} className="h-6 w-6 rounded bg-white/10 font-bold hover:bg-white/20">+</button>
                            <button onClick={() => adjustCart(pid, have)} className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/20">ALL</button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  disabled={hud.truckBusy || cartStats.slots <= 0}
                  onClick={() => {
                    engineRef.current?.sellViaTruck(truckCart, activeCountry.kingdomId, barterMode);
                    setTruckCart({});
                    setModal('none');
                  }}
                  className="mt-3 w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-2.5 text-xs font-black uppercase tracking-wider text-black shadow-lg transition enabled:hover:from-emerald-400 enabled:hover:to-teal-400 disabled:opacity-40"
                >
                  {hud.truckBusy
                    ? 'TRUCK IS ON A ROUTE...'
                    : barterMode
                      ? `DISPATCH BARTER TO ${activeCountry.short} (+${cartStats.barterQty} ${activeCountry.barterResource.toUpperCase()} & +${Math.round(cartStats.gold * 0.45)}g)`
                      : `DISPATCH EXPORT TO ${activeCountry.short} (+${cartStats.gold.toLocaleString()}g)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: AIRSHIP EXPRESS SUPPLIES */}
      {hud && modal === 'airship' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-sky-400/40 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-display text-2xl font-black text-sky-300">GOLDEN AIRSHIP EXPRESS</div>
                <div className="text-xs text-zinc-400">Order specialty cooking ingredients parachuted onto your farm!</div>
              </div>
              <button onClick={() => setModal('none')} className="rounded-lg border border-white/20 px-3 py-1 text-xs font-bold hover:bg-white/15">
                Close
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {(['flour', 'spice'] as const).map((pid) => {
                const spec = PRODUCTS[pid];
                const price = spec.airshipBuyPrice ?? 25;
                return (
                  <div key={pid} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/5 p-3.5">
                    <div>
                      <div className="text-sm font-bold text-white">{spec.name}</div>
                      <div className="text-xs text-zinc-400">{spec.desc}</div>
                      <div className="mt-0.5 text-[11px] font-bold text-amber-300">{price}g each</div>
                    </div>
                    <div className="flex gap-2">
                      {[1, 3, 5].map((qty) => (
                        <button
                          key={qty}
                          disabled={hud.airshipBusy || hud.gold < price * qty}
                          onClick={() => {
                            engineRef.current?.orderAirship(pid, qty);
                            setModal('none');
                          }}
                          className="rounded-lg border border-sky-400/50 bg-sky-600/35 px-3 py-1.5 text-xs font-black text-white enabled:hover:bg-sky-500/60 disabled:opacity-35"
                        >
                          +{qty} ({price * qty}g)
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: INFRASTRUCTURE UPGRADES */}
      {hud && modal === 'upgrades' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-purple-400/40 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-display text-2xl font-black text-purple-300">ESTATE INFRASTRUCTURE UPGRADES</div>
                <div className="text-xs text-zinc-400">
                  Upgrade your Stone Well (Lv.4 unlocks Auto-Sprinkler!), Warehouse, Steam Truck, Cages &amp; Helpers.
                </div>
              </div>
              <button onClick={() => setModal('none')} className="rounded-lg border border-white/20 px-3 py-1 text-xs font-bold hover:bg-white/15">
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {UPGRADE_ORDER.map((uid) => {
                const spec = UPGRADES[uid];
                const lvl = hud.upgrades[uid];
                const maxed = lvl >= spec.maxLevel;
                const cost = spec.costs[lvl - 1] ?? 0;
                return (
                  <div key={uid} className="flex flex-col justify-between rounded-xl border border-white/12 bg-white/5 p-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{spec.name}</span>
                        <span className="text-xs font-black text-amber-300">Lv.{lvl}/{spec.maxLevel}</span>
                      </div>
                      <div className="mt-1 text-xs text-zinc-400">{spec.desc(lvl)}</div>
                    </div>
                    <button
                      disabled={maxed || hud.gold < cost}
                      onClick={() => engineRef.current?.buyUpgrade(uid)}
                      className="mt-3 w-full rounded-lg bg-purple-500/85 py-1.5 text-xs font-black text-white transition enabled:hover:bg-purple-400 disabled:bg-zinc-800 disabled:text-zinc-500"
                    >
                      {maxed ? 'MAX LEVEL' : `UPGRADE FOR ${cost}g`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
