import { useState } from 'react';
import type { WarsEarthHudSnap } from '../game/wars/WarsEarthEngine';
import { BUILDINGS, buildCost, GOODS, MAX_BUILDING, TRADE_LOT, type BuildingId, type Good } from '../game/wars/realm';
import { BUSINESSES, TECHS, type BusinessId, type TechId } from '../game/wars/empireSystems';
import { formatTroops } from '../game/wars/earthKingdoms';
import { UNIT_SPECS } from '../game/wars/units';

type TabId = 'village' | 'defenses' | 'jobs' | 'tech' | 'navy';

const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.abs(n) < 10 ? n.toFixed(1) : Math.round(n)}`;
const BTN =
  'rounded-md border border-white/20 bg-white/5 px-2.5 py-1 text-xs font-semibold transition enabled:hover:border-blue-300 enabled:hover:bg-blue-500/20 disabled:opacity-40';

export function KingdomPanel({
  hud,
  onOpenFarmFrenzy,
  onBuild,
  onRepair,
  onTriggerThreat,
  onTrade,
  onGarrison,
  onRaiseRegiment,
  onPacify,
  onTreatCrisis,
  onJob,
  onSellFeasts,
  onUpgradeBusiness,
  onUnlockTech,
  onBuildShip,
  onAppointGeneral,
  onRewardGeneral,
  onNew,
  onClose,
}: {
  hud: WarsEarthHudSnap;
  onOpenFarmFrenzy?: () => void;
  onBuild: (id: BuildingId) => void;
  onRepair: () => void;
  onTriggerThreat: (kind: 'raid' | 'siege') => void;
  onTrade: (g: Good, buying: boolean) => void;
  onGarrison: () => void;
  onRaiseRegiment: () => void;
  onPacify: () => void;
  onTreatCrisis: () => void;
  onJob: (job: 'plant' | 'harvest' | 'animals' | 'fish' | 'mine' | 'smelt' | 'cook') => void;
  onSellFeasts: () => void;
  onUpgradeBusiness: (id: BusinessId) => void;
  onUnlockTech: (id: TechId) => void;
  onBuildShip: (kind: 'galley' | 'frigate' | 'carrack') => void;
  onAppointGeneral: () => void;
  onRewardGeneral: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<TabId>('village');
  const [sure, setSure] = useState(false);
  const f = hud.forts.find((e) => e.id === hud.hereId)!;
  const ex = hud.extras;
  const unlocked = new Set(ex.unlockedTechs);
  const afford = (c: { gold: number; wood: number; stone: number; metal: number }) =>
    hud.money >= c.gold && hud.goods.wood >= c.wood && hud.goods.stone >= c.stone && hud.goods.metal >= c.metal;

  const stores = [
    ['Gold', hud.money, hud.income.gold, 'text-emerald-300'],
    ['Food', hud.goods.food, hud.income.food, 'text-lime-300'],
    ['Fish', hud.goods.fish, hud.income.fish, 'text-cyan-300'],
    ['Wood', hud.goods.wood, hud.income.wood, 'text-orange-200'],
    ['Stone', hud.goods.stone, hud.income.stone, 'text-stone-300'],
    ['Ore', hud.goods.ore, hud.income.ore, 'text-amber-300'],
    ['Metal', hud.goods.metal, hud.income.metal, 'text-slate-200'],
    ['Manpower', hud.men, hud.income.men, 'text-blue-200'],
  ] as const;

  const tabs: Array<[TabId, string]> = [
    ['village', 'Village & Market'],
    ['defenses', `Walls & Defenses (${hud.defenseStats.villageProtection}%)`],
    ['jobs', 'Jobs, Cooking & Business'],
    ['tech', `Tech Tree (${ex.era.toUpperCase()})`],
    ['navy', 'Navy & Dynasty'],
  ];

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-blue-400/35 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-2xl font-bold text-blue-300">{f.name}</span>
              <span className="rounded border border-blue-400/40 bg-blue-950/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-200">
                {ex.season} {ex.year} · {ex.weather}
              </span>
            </div>
            <div className="text-sm text-zinc-300">
              {hud.hereOurs
                ? `Garrison ${formatTroops(f.garrison)} · Population ${formatTroops(f.population)}`
                : 'Enemy land: you can only build in your own castles'}
              {hud.hereOurs && f.unrest > 0.05 && (
                <span className="text-red-300"> · Unrest {Math.round(f.unrest * 100)}% (rebellion risk!)</span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md border border-white/25 px-3 py-1.5 text-sm font-semibold hover:bg-white/15"
          >
            Close (K)
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-b border-white/10 pb-2.5">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                tab === id
                  ? 'border-blue-400 bg-blue-600/35 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Crisis & Unrest Emergency Banner */}
        {hud.hereOurs && (f.crisis !== 'none' || f.unrest > 0.2) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2.5 text-xs">
            <div className="font-bold text-red-200">
              {f.crisis === 'drought' && `DROUGHT ACTIVE (${Math.ceil(f.crisisTimer)}s): Farms produce 25% food. Build Fishing Docks or Granaries!`}
              {f.crisis === 'plague' && `PLAGUE OUTBREAK (${Math.ceil(f.crisisTimer)}s): Population & garrison dying. Build Apothecary Guild!`}
              {f.crisis === 'zombie' && `ZOMBIE OUTBREAK (${Math.ceil(f.crisisTimer)}s): Undead devouring the province! Purge immediately!`}
              {f.crisis === 'none' && f.unrest > 0.2 && `HIGH UNREST (${Math.round(f.unrest * 100)}%): Risk of armed rebellion!`}
            </div>
            <div className="flex gap-2">
              {f.crisis !== 'none' && (
                <button
                  onClick={onTreatCrisis}
                  className="rounded bg-emerald-500 px-2.5 py-1 text-xs font-bold text-black hover:bg-emerald-400"
                >
                  {f.crisis === 'drought' ? 'Send Fish/Water Relief (60 Fish or 260g)' : 'Dispatch Purge / Cure (320g, 20 Metal)'}
                </button>
              )}
              {f.unrest > 0.05 && (
                <button
                  onClick={onPacify}
                  disabled={hud.money < 180 || hud.goods.food < 60}
                  className="rounded bg-amber-400 px-2.5 py-1 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-40"
                >
                  Pacify Unrest (180g, 60 Food)
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-b border-white/10 pb-3 text-xs sm:grid-cols-4 lg:grid-cols-8">
          {stores.map(([name, have, rate, col]) => (
            <div key={name}>
              <div className="text-zinc-400">{name}</div>
              <div className={`text-base font-bold tabular-nums ${col}`}>
                {have >= 10_000 ? formatTroops(have) : have}
              </div>
              <div className={`text-[11px] font-semibold ${rate < 0 ? 'text-red-300' : 'text-emerald-300'}`}>
                {signed(rate)}/m
              </div>
            </div>
          ))}
        </div>

        {/* Devastation / Looted Village Repair Banner */}
        {hud.hereOurs && hud.hereDevastation > 0.02 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-400/50 bg-orange-950/45 px-3.5 py-2.5 text-xs">
            <div className="font-bold text-orange-200">
              VILLAGE LOOTED & BURNED ({Math.round(hud.hereDevastation * 100)}% Devastation): Resource output is reduced until rebuilt.
            </div>
            <button
              onClick={onRepair}
              className="rounded bg-amber-400 px-3 py-1 text-xs font-black text-black hover:bg-amber-300"
            >
              Rebuild & Repair Village
            </button>
          </div>
        )}

        {/* TAB 1: VILLAGE, BUILDINGS & MARKET */}
        {tab === 'village' && (
          <div className="mt-4 grid gap-6 md:grid-cols-[3fr_2fr]">
            <section>
              <h3 className="mb-1 text-base font-bold text-white">Village & Economy</h3>
              <div className="divide-y divide-white/10">
                {BUILDINGS.filter((b) => b.category === 'economy').map((b) => {
                  const lvl = f.town[b.id];
                  const c = buildCost(b.id, lvl);
                  const max = lvl >= MAX_BUILDING;
                  const cost = [
                    `${c.gold}g`,
                    c.wood > 0 && `${c.wood} wood`,
                    c.stone > 0 && `${c.stone} stone`,
                    c.metal > 0 && `${c.metal} metal`,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <div key={b.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold">
                          {b.name} <span className="font-semibold text-blue-300">{lvl}/{MAX_BUILDING}</span>
                        </div>
                        <div className="text-xs text-zinc-400">{b.effect}</div>
                      </div>
                      <div className="text-right text-xs tabular-nums text-zinc-300">{max ? '' : cost}</div>
                      <button
                        className={BTN}
                        disabled={max || !hud.hereOurs || hud.warPhase === 'battle' || !afford(c)}
                        onClick={() => onBuild(b.id)}
                      >
                        {max ? 'Max' : lvl ? 'Upgrade' : 'Build'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="mb-1 text-base font-bold text-white">Grand Market ({TRADE_LOT} units)</h3>
              {f.town.market > 0 && hud.hereOurs ? (
                <div className="divide-y divide-white/10">
                  {GOODS.map((g) => (
                    <div key={g} className="flex items-center gap-2 py-1.5">
                      <div className="flex-1 text-xs font-semibold uppercase tracking-wider text-zinc-200">{g}</div>
                      <button className={BTN} disabled={hud.money < hud.quotes[g].buy} onClick={() => onTrade(g, true)}>
                        Buy {hud.quotes[g].buy}g
                      </button>
                      <button className={BTN} disabled={hud.goods[g] < TRADE_LOT} onClick={() => onTrade(g, false)}>
                        Sell {hud.quotes[g].sell}g
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400">Build a Grand Market here to trade food, fish, wood, stone, ore, and metal.</p>
              )}

              <h3 className="mb-1 mt-5 text-base font-bold text-white">
                Imperial Army: <span className="text-blue-300">{formatTroops(hud.ourTotalTroops)}</span>{' '}
                <span className="text-xs font-normal text-zinc-400">/ {formatTroops(hud.armyCap)} cap</span>
              </h3>
              <p className="text-xs text-zinc-300">
                Field Host: {formatTroops(hud.strategicTroops)} · Vanguard:{' '}
                {hud.roster.map((r) => `${r.count} ${UNIT_SPECS[r.unit].name}`).join(', ') || 'None'}
              </p>
              <div className="mt-3 space-y-2">
                <button
                  className="w-full rounded-md border border-blue-400/50 bg-blue-600/30 px-3 py-2 text-xs font-bold text-blue-100 transition enabled:hover:bg-blue-500/45 disabled:opacity-40"
                  disabled={hud.strategicTroops >= hud.armyCap || hud.money < 450 || hud.men < 500 || hud.goods.metal < 25}
                  onClick={onRaiseRegiment}
                >
                  Mobilize +2,500 Regiment (450g, 500 Men, 25 Metal)
                </button>
                <button
                  className={`${BTN} w-full py-1.5`}
                  disabled={!hud.hereOurs || hud.money < 240 || hud.men < 250}
                  onClick={onGarrison}
                >
                  Post +500 Garrison to {f.name} (240g, 250 Men)
                </button>
              </div>

              <button
                className={`mt-6 text-xs underline ${sure ? 'font-bold text-red-300' : 'text-zinc-400 hover:text-zinc-200'}`}
                onClick={() => (sure ? onNew() : setSure(true))}
              >
                {sure ? 'Erase this campaign and start over' : 'New campaign'}
              </button>
            </section>
          </div>
        )}

        {/* TAB 2: WALLS, WATCHTOWERS, SPIKES, BOILING OIL & VILLAGE DEFENSES */}
        {tab === 'defenses' && (
          <div className="mt-4 grid gap-6 md:grid-cols-[3fr_2fr]">
            <section>
              <h3 className="mb-1 text-base font-bold text-white">3D Walls, Towers & Fortifications</h3>
              <p className="mb-2 text-xs text-zinc-400">
                Every upgrade is physically constructed around {f.name} in 3D and automatically shoots, impales, or scorches enemy invaders and village raiders.
              </p>
              <div className="divide-y divide-white/10">
                {BUILDINGS.filter((b) => b.category === 'defense').map((b) => {
                  const lvl = f.town[b.id];
                  const c = buildCost(b.id, lvl);
                  const max = lvl >= MAX_BUILDING;
                  const cost = [
                    `${c.gold}g`,
                    c.wood > 0 && `${c.wood} wood`,
                    c.stone > 0 && `${c.stone} stone`,
                    c.metal > 0 && `${c.metal} metal`,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <div key={b.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white">
                          {b.name} <span className="font-semibold text-sky-300">{lvl}/{MAX_BUILDING}</span>
                        </div>
                        <div className="text-xs text-zinc-400">{b.effect}</div>
                      </div>
                      <div className="text-right text-xs tabular-nums text-zinc-300">{max ? '' : cost}</div>
                      <button
                        className={BTN}
                        disabled={max || !hud.hereOurs || hud.warPhase === 'battle' || !afford(c)}
                        onClick={() => onBuild(b.id)}
                      >
                        {max ? 'Max' : lvl ? 'Upgrade' : 'Build'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-4">
              <div className="rounded-xl border border-sky-400/30 bg-sky-950/25 p-4">
                <div className="text-xs font-bold uppercase tracking-widest text-sky-300">Fortress Defense Report</div>
                <dl className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
                  <dt className="text-zinc-400">Defense Rating</dt>
                  <dd className="text-right font-bold tabular-nums text-white">{formatTroops(hud.defenseStats.rating)}</dd>
                  <dt className="text-zinc-400">Gate Max HP</dt>
                  <dd className="text-right font-bold tabular-nums text-sky-300">{hud.defenseStats.gateMaxHp.toLocaleString()}</dd>
                  <dt className="text-zinc-400">Outer Wall Tier</dt>
                  <dd className="text-right font-bold uppercase text-amber-300">{hud.defenseStats.wallStyle}</dd>
                  <dt className="text-zinc-400">Active Watchtowers</dt>
                  <dd className="text-right font-bold tabular-nums text-emerald-300">{hud.defenseStats.towerCount}</dd>
                  <dt className="text-zinc-400">Village Raid Shield</dt>
                  <dd className="text-right font-bold tabular-nums text-emerald-300">{hud.defenseStats.villageProtection}%</dd>
                  <dt className="text-zinc-400">Village Condition</dt>
                  <dd className={`text-right font-bold ${hud.hereDevastation > 0.05 ? 'text-orange-400' : 'text-emerald-300'}`}>
                    {hud.hereDevastation > 0.05 ? `${Math.round(hud.hereDevastation * 100)}% Looted` : 'Intact'}
                  </dd>
                </dl>
                {hud.hereOurs && hud.hereDevastation > 0.02 && (
                  <button
                    onClick={onRepair}
                    className="mt-3 w-full rounded-lg bg-amber-400 px-3 py-2 text-xs font-black uppercase tracking-wider text-black hover:bg-amber-300"
                  >
                    Rebuild & Repair Village
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-red-400/30 bg-red-950/25 p-4">
                <div className="text-xs font-bold uppercase tracking-widest text-red-300">Test Your Defenses</div>
                <p className="mt-1 text-xs text-zinc-300">
                  Rival kings automatically raid and besiege your forts over time. You can also provoke an immediate attack to test your walls, watchtowers, spikes, and boiling oil right now.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    disabled={!!hud.invasion}
                    onClick={() => { onTriggerThreat('raid'); onClose(); }}
                    className="rounded-lg border border-orange-400/60 bg-orange-950/70 px-3 py-2 text-xs font-bold text-orange-200 hover:bg-orange-800/70 disabled:opacity-40"
                  >
                    Provoke Village Raid
                  </button>
                  <button
                    disabled={!!hud.invasion}
                    onClick={() => { onTriggerThreat('siege'); onClose(); }}
                    className="rounded-lg border border-red-400/60 bg-red-950/70 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-800/70 disabled:opacity-40"
                  >
                    Provoke Full Siege
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: HANDS-ON JOBS, FARMING, PLANTING, FISHING, COOKING & BUSINESSES */}
        {tab === 'jobs' && (
          <div className="mt-4 space-y-4">
            {onOpenFarmFrenzy && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-950/60 to-emerald-950/50 p-3.5">
                <div>
                  <div className="text-sm font-black uppercase tracking-wider text-amber-300">
                    Farm Frenzy 3D · Imperial Harvest &amp; Global Export
                  </div>
                  <div className="text-xs text-zinc-200">
                    Walk up to your 3D Animal Pasture (press F) or open here! Raise 12 articulated 3D animals, hire villagers, run 6 factories &amp; export to 8 empires. Gold, Food, Citizen Happiness, Population &amp; Passive Estate Income sync live to Valerion.
                  </div>
                  {ex.farmEstate && (
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] font-bold">
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                        Tier {ex.farmEstate.tier} · {ex.farmEstate.tierName}
                      </span>
                      <span className="text-amber-300">+{ex.farmEstate.revenuePerMin}g/m</span>
                      <span className="text-lime-300">+{ex.farmEstate.foodPerMin} Food/m</span>
                      <span className="text-sky-200">{ex.farmEstate.livestockCount} Animals · {ex.farmEstate.villagerCount} Villagers</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={onOpenFarmFrenzy}
                  className="rounded-lg bg-gradient-to-b from-amber-400 to-amber-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-black shadow-lg hover:from-amber-300 hover:to-amber-400"
                >
                  Open Farm Frenzy 3D →
                </button>
              </div>
            )}
          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <h3 className="mb-2 text-base font-bold text-white">
                Hands-On Royal Jobs <span className="text-xs font-normal text-zinc-400">(or press F at plots in 3D!)</span>
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['plant', 'Plant Wheat Seeds', 'Grows crop +35% & +Food'],
                  ['harvest', 'Harvest Crops', 'Reaps ripe grain & +35g'],
                  ['animals', 'Animal Farming', 'Milk cows, shear sheep, meat & gold'],
                  ['fish', 'Go Fishing', 'Catch Fish + chance for Pearls'],
                  ['mine', 'Mine Ore & Stone', 'Dig raw Iron Ore, Stone & Gold'],
                  ['smelt', 'Smelt Metal', 'Turns 10+ Ore into Steel Metal'],
                  ['cook', 'Cook Royal Feasts', 'Turns Food/Fish into +45 Rations & 2 Feasts'],
                ].map(([id, title, desc]) => (
                  <button
                    key={id}
                    onClick={() => onJob(id as 'plant' | 'harvest' | 'animals' | 'fish' | 'mine' | 'smelt' | 'cook')}
                    className="rounded-lg border border-white/15 bg-white/5 p-2.5 text-left transition hover:border-blue-400 hover:bg-blue-500/15"
                  >
                    <div className="text-xs font-bold text-white">{title}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">{desc}</div>
                  </button>
                ))}
                <button
                  disabled={ex.work.feasts <= 0}
                  onClick={onSellFeasts}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-950/50 p-2.5 text-left transition enabled:hover:bg-emerald-800/60 disabled:opacity-40"
                >
                  <div className="text-xs font-bold text-emerald-200">Sell Feasts ({ex.work.feasts} ready)</div>
                  <div className="mt-0.5 text-[11px] text-emerald-300/80">
                    Sell all cooked feasts for +{ex.work.feasts * (unlocked.has('guildBanking') ? 135 : 95)} gold
                  </div>
                </button>
              </div>
              <div className="mt-3 text-xs text-zinc-400">
                Jobs completed: {ex.work.jobsCompleted} · Seeds planted: {ex.work.seedsPlanted} · Business & feast sales: {ex.work.totalSalesGold.toLocaleString()}g
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-base font-bold text-white">Your Kingdom Businesses</h3>
              <div className="divide-y divide-white/10">
                {BUSINESSES.map((b) => {
                  const lvl = ex.work.businesses[b.id];
                  const mul = 1 + lvl * 0.7;
                  const cost = [
                    `${Math.round(b.gold * mul)}g`,
                    b.wood > 0 && `${Math.round(b.wood * mul)}w`,
                    b.stone > 0 && `${Math.round(b.stone * mul)}s`,
                    b.metal > 0 && `${Math.round(b.metal * mul)}m`,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <div key={b.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white">
                          {b.name} <span className="text-blue-300">Lv.{lvl}/5</span>
                        </div>
                        <div className="text-xs text-zinc-400">{b.effect}</div>
                      </div>
                      <div className="text-right text-xs text-zinc-300">{lvl >= 5 ? '' : cost}</div>
                      <button className={BTN} disabled={lvl >= 5} onClick={() => onUpgradeBusiness(b.id)}>
                        {lvl >= 5 ? 'Max' : lvl ? 'Expand' : 'Open'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
          </div>
        )}

        {/* TAB 3: TECH TREE & ERAS */}
        {tab === 'tech' && (
          <div className="mt-4">
            <div className="mb-3 text-xs text-zinc-300">
              Current Era: <strong className="uppercase text-amber-300">{ex.era} Era</strong> · Researched {ex.unlockedTechs.length}/{TECHS.length} technologies
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {(['medieval', 'gunpowder', 'imperial'] as const).map((era) => (
                <div key={era} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="mb-2 text-xs font-bold uppercase tracking-widest text-amber-300">{era} Era</div>
                  <div className="space-y-2.5">
                    {TECHS.filter((t) => t.era === era).map((t) => {
                      const done = unlocked.has(t.id);
                      const can = afford(t);
                      return (
                        <div key={t.id} className={`rounded-md border p-2.5 ${done ? 'border-emerald-400/50 bg-emerald-950/35' : 'border-white/10 bg-black/40'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">{t.name}</span>
                            {done ? (
                              <span className="text-[10px] font-bold text-emerald-300">UNLOCKED</span>
                            ) : (
                              <button className={BTN} disabled={!can} onClick={() => onUnlockTech(t.id)}>
                                Research
                              </button>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-zinc-400">{t.effect}</div>
                          {!done && (
                            <div className="mt-1 text-[10px] text-zinc-300">
                              {[t.gold && `${t.gold}g`, t.metal && `${t.metal} metal`, t.wood && `${t.wood} wood`, t.stone && `${t.stone} stone`]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: ROYAL NAVY & DYNASTY */}
        {tab === 'navy' && (
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <section>
              <h3 className="mb-2 text-base font-bold text-white">Royal Navy & Sea Trade</h3>
              <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                  <div className="text-lg font-bold text-blue-300">{ex.fleet.galleys}</div>
                  <div className="text-[11px] text-zinc-400">War Galleys</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                  <div className="text-lg font-bold text-amber-300">{ex.fleet.frigates}</div>
                  <div className="text-[11px] text-zinc-400">Heavy Frigates</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                  <div className="text-lg font-bold text-emerald-300">{ex.fleet.carracks}</div>
                  <div className="text-[11px] text-zinc-400">Trade Carracks</div>
                </div>
              </div>
              <div className="space-y-2">
                <button className={`${BTN} w-full py-2`} onClick={() => onBuildShip('galley')}>
                  Build War Galley (320g, 80 Wood, 15 Metal) — Coastal Raids & Blockade
                </button>
                <button className={`${BTN} w-full py-2`} onClick={() => onBuildShip('frigate')}>
                  Build Heavy War Frigate (780g, 140 Wood, 65 Metal) — 3× Bombardment Power
                </button>
                <button className={`${BTN} w-full py-2`} onClick={() => onBuildShip('carrack')}>
                  Build Trade Carrack (480g, 110 Wood, 20 Metal) — +45 Gold & +14 Fish/min
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-400">
                Use your fleet from the Politics panel (P) to bombard rival coastal forts and blockade enemy kingdoms.
              </p>
            </section>

            <section>
              <h3 className="mb-2 text-base font-bold text-white">Royal Dynasty & Generals</h3>
              <div className="mb-3 rounded-lg border border-blue-400/30 bg-blue-950/30 p-3 text-xs">
                <div className="font-bold text-blue-200">{ex.dynasty.kingName}</div>
                <div className="text-zinc-300">Heir: {ex.dynasty.heirName} · Legitimacy: {Math.round(ex.dynasty.legitimacy)}%</div>
              </div>
              <div className="space-y-2">
                {ex.dynasty.generals.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
                    <div>
                      <div className="font-bold text-white">
                        {g.name} <span className="text-amber-300">({g.trait})</span>
                      </div>
                      <div className="text-[11px] text-zinc-400">{g.bonus} · Loyalty {Math.round(g.loyalty)}%</div>
                    </div>
                    <button className={BTN} disabled={hud.money < 200} onClick={() => onRewardGeneral(g.id)}>
                      Reward (200g)
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="mt-3 w-full rounded-md border border-amber-400/50 bg-amber-600/25 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
                disabled={ex.dynasty.generals.length >= 4 || hud.money < 450}
                onClick={onAppointGeneral}
              >
                Appoint New General ({ex.dynasty.generals.length}/4 · 450 Gold)
              </button>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
