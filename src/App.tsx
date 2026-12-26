import { useCallback, useEffect, useState } from 'react';
import { NewEarthView } from './components/NewEarthView';
import { FarmFrenzyView } from './components/FarmFrenzyView';
import type { Settings, Stats, Status } from './game/types';

const DEFAULTS: Settings = { blood: 1, liquid: true, shake: 1, volume: 0.7, darkness: 0.6 };

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('kingdoms-settings');
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function Slider(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm text-zinc-300">
      <span className="w-28 shrink-0 uppercase tracking-widest text-xs text-zinc-400">{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-700 accent-amber-500"
      />
      <span className="w-12 text-right tabular-nums text-zinc-200">{props.fmt ? props.fmt(props.value) : props.value}</span>
    </label>
  );
}

function SettingsPanel({ s, set }: { s: Settings; set: (s: Settings) => void }) {
  const levels: [string, number][] = [
    ['Subtle', 0.55],
    ['Realistic', 1],
    ['Extreme', 2],
  ];
  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-black/45 p-5 backdrop-blur">
      <div>
        <div className="mb-2 text-xs uppercase tracking-widest text-zinc-400">Blood amount</div>
        <div className="grid grid-cols-3 gap-2">
          {levels.map(([name, v]) => (
            <button
              key={name}
              onClick={() => set({ ...s, blood: v })}
              className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
                s.blood === v ? 'border-amber-400 bg-amber-600/35 text-white' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <Slider label="Impact shake" value={s.shake} min={0} max={1.6} step={0.1} onChange={(v) => set({ ...s, shake: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Darkness" value={s.darkness} min={0} max={1} step={0.05} onChange={(v) => set({ ...s, darkness: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Volume" value={s.volume} min={0} max={1} step={0.05} onChange={(v) => set({ ...s, volume: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
    </div>
  );
}

export default function App() {
  const [status, setStatus] = useState<Status>('menu');
  const [farmDirectOpen, setFarmDirectOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem('kingdoms-settings', JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  const begin = useCallback(() => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        const res = document.documentElement.requestFullscreen();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      /* ignore */
    }
    setStats(null);
    setRunId((n) => n + 1);
    setStatus('playing');
  }, []);

  return (
    <div className="relative h-screen w-screen select-none overflow-hidden bg-black text-white" onContextMenu={(e) => e.preventDefault()}>
      {status === 'playing' && (
        <NewEarthView
          key={runId}
          settings={settings}
          onExitToMenu={() => setStatus('menu')}
          onEndStats={(st) => {
            try {
              if (document.pointerLockElement) document.exitPointerLock();
            } catch {
              /* ignore */
            }
            setStats(st);
            setStatus(st.status);
          }}
        />
      )}

      {status === 'menu' && (
        <div className="absolute inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#0f3038_0%,#061318_50%,#020608_100%)]">
          <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-10 px-6 py-14 lg:flex-row lg:items-center">
            <div className="flex-1">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-400/40 bg-blue-950/50 px-3 py-1 text-[11px] uppercase tracking-[0.25em] text-blue-300">
                Terra Nova · 24 Kingdoms · Grand Domination
              </div>
              <h1 className="font-display text-6xl font-bold leading-[0.95] tracking-tight sm:text-8xl">
                <span className="block bg-gradient-to-b from-amber-200 to-amber-600 bg-clip-text text-transparent">KINGDOMS</span>
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-zinc-300">
                Rise from a single small blue castle to world domination against 23 rival empires commanding 1 Lakh+ troops. Farm, fish, mine ore, smelt metal, forge alliances, survive betrayals, rebellions, droughts, plagues, and zombie outbreaks in full 3D.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  onClick={begin}
                  className="group inline-flex items-center gap-3 rounded-lg bg-gradient-to-b from-amber-400 to-amber-600 px-8 py-4 text-lg font-semibold uppercase tracking-[0.2em] text-black shadow-[0_0_40px_rgba(245,158,11,0.35)] transition hover:from-amber-300 hover:to-amber-500 active:scale-[0.98]"
                >
                  Play Kingdoms
                  <span className="transition group-hover:translate-x-1">→</span>
                </button>
                <button
                  onClick={() => setFarmDirectOpen(true)}
                  className="group inline-flex items-center gap-3 rounded-lg border border-emerald-400/60 bg-gradient-to-b from-emerald-500 to-teal-600 px-6 py-4 text-lg font-semibold uppercase tracking-[0.14em] text-black shadow-[0_0_32px_rgba(16,185,129,0.35)] transition hover:from-emerald-400 hover:to-teal-500 active:scale-[0.98]"
                >
                  Farm Frenzy 3D
                  <span className="transition group-hover:translate-x-1">→</span>
                </button>
              </div>
            </div>
            <div className="w-full lg:w-[360px]">
              <div className="mb-3 text-xs uppercase tracking-[0.25em] text-zinc-400">Settings</div>
              <SettingsPanel s={settings} set={setSettings} />
            </div>
          </div>
        </div>
      )}

      {(status === 'dead' || status === 'won') && stats && (
        <div
          className={`absolute inset-0 z-40 flex items-center justify-center backdrop-blur-[2px] ${
            status === 'dead' ? 'bg-[radial-gradient(ellipse_at_center,rgba(40,0,0,0.45),rgba(10,0,0,0.9))]' : 'bg-[radial-gradient(ellipse_at_center,rgba(0,30,10,0.45),rgba(0,10,4,0.9))]'
          }`}
        >
          <div className="w-full max-w-2xl px-6 text-center">
            <h2 className={`font-display text-5xl font-bold tracking-[0.12em] sm:text-7xl ${status === 'dead' ? 'text-red-500' : 'text-emerald-400'}`}>
              {status === 'dead' ? 'DEFEATED' : 'VICTORY'}
            </h2>
            <p className="mt-2 text-zinc-400">
              {status === 'dead' ? 'The kingdoms claim another knight.' : 'Victory! You conquered the realm.'}
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Kills', `${stats.kills}`],
                ['Time', fmt(stats.time)],
                ['Blood spilled', `${stats.litres.toFixed(1)} L`],
                ['Perfect dodges', `${stats.perfect}`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-white/10 bg-black/50 px-3 py-4">
                  <div className="font-display text-3xl text-white">{v}</div>
                  <div className="mt-1 text-[10px] uppercase tracking-widest text-zinc-500">{k}</div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={begin}
              className="mt-8 cursor-pointer rounded-lg bg-gradient-to-b from-amber-400 to-amber-600 px-8 py-3 text-lg font-semibold uppercase tracking-[0.2em] text-black transition hover:from-amber-300 hover:to-amber-500"
            >
              {status === 'dead' ? 'Try again' : 'Play again'}
            </button>
          </div>
        </div>
      )}
      {farmDirectOpen && (
        <FarmFrenzyView
          onClose={() => setFarmDirectOpen(false)}
        />
      )}
    </div>
  );
}
