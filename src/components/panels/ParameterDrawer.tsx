import { ChevronLeft, ChevronRight, CloudSun, SlidersHorizontal } from 'lucide-react';
import type { ModelDefinition } from '../../config/models';

interface ParameterDrawerProps {
  open: boolean;
  onToggle: () => void;
  model: ModelDefinition;
  params: Record<string, number | boolean | string>;
  activePreset: string;
  onSelectPreset: (name: string, params: Record<string, number | boolean | string>) => void;
  onChangeParam: (key: string, value: number | boolean | string) => void;
  onSyncWeather: () => void;
  weatherLoading: boolean;
  weatherStatus: string;
}

export function ParameterDrawer({
  open,
  onToggle,
  model,
  params,
  activePreset,
  onSelectPreset,
  onChangeParam,
  onSyncWeather,
  weatherLoading,
  weatherStatus,
}: ParameterDrawerProps) {
  if (!open) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center border-r border-slate-800/80 bg-obsidian-900/95 py-3">
        <button
          type="button"
          onClick={onToggle}
          title="Expand Parameters"
          className="rounded-md border border-slate-700/60 bg-obsidian-800 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="mt-6 flex flex-col items-center gap-2 text-slate-500">
          <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
          <span className="font-mono text-[10px] tracking-widest [writing-mode:vertical-rl]">
            PARAMETERS
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-slate-800/80 bg-obsidian-900/95">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            Model Controls
          </span>
        </div>
        <button
          type="button"
          onClick={onToggle}
          title="Collapse Parameters"
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="sci-scroll flex-1 space-y-5 overflow-y-auto p-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
            MODEL {model.code} · {model.coordinatesLabel}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{model.subtitle}</p>
          <div className="mt-2 rounded-md border border-amber-500/25 bg-amber-500/5 px-2.5 py-1.5 text-[10.5px] leading-snug text-amber-200/90">
            {model.disclaimer}
          </div>
        </div>

        {/* Scenario Presets */}
        <div>
          <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Scenario Presets
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {model.presets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => onSelectPreset(preset.name, preset.params)}
                className={`rounded-md border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                  activePreset === preset.name
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-obsidian-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Parameters */}
        <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Parameters
          </div>

          {model.params.map((p) => {
            const val = params[p.key];
            if (p.type === 'boolean') {
              const checked = Boolean(val);
              return (
                <div key={p.key} className="rounded-lg border border-slate-800 bg-obsidian-800/60 p-2.5">
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">{p.label}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => onChangeParam(p.key, !checked)}
                      className={`relative h-5 w-9 rounded-full border transition ${
                        checked
                          ? 'border-cyan-400/60 bg-cyan-500/30'
                          : 'border-slate-700 bg-slate-800'
                      }`}
                    >
                      <span
                        className={`block h-3.5 w-3.5 rounded-full transition-transform ${
                          checked ? 'translate-x-4 bg-cyan-300' : 'translate-x-0.5 bg-slate-400'
                        }`}
                      />
                    </button>
                  </label>
                  {p.help && <p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">{p.help}</p>}
                </div>
              );
            }

            if (p.type === 'select') {
              return (
                <div key={p.key} className="space-y-1.5">
                  <label className="block text-xs text-slate-300">{p.label}</label>
                  <select
                    value={String(val)}
                    onChange={(e) => onChangeParam(p.key, e.target.value)}
                    className="w-full rounded-md border border-slate-700/80 bg-obsidian-800 px-2.5 py-1.5 text-xs capitalize text-slate-100 focus:border-cyan-400 focus:outline-none"
                  >
                    {p.options?.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            const num = Number(val);
            const min = p.min ?? 0;
            const max = p.max ?? 100;
            const pct = max === min ? 0 : ((num - min) / (max - min)) * 100;

            return (
              <div key={p.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{p.label}</span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-cyan-300">
                    {num}
                    {p.unit ? ` ${p.unit}` : ''}
                  </span>
                </div>
                <input
                  type="range"
                  className="sci-range"
                  min={min}
                  max={max}
                  value={num}
                  style={{ '--pct': `${pct}%` } as React.CSSProperties}
                  onChange={(e) => onChangeParam(p.key, Number(e.target.value))}
                />
              </div>
            );
          })}
        </div>

        {/* Open-Meteo Live Weather Sync */}
        <div className="space-y-2 border-t border-slate-800/80 pt-4">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Atmospheric Telemetry
          </div>
          <button
            type="button"
            disabled={weatherLoading}
            onClick={onSyncWeather}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-obsidian-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300 disabled:opacity-50"
          >
            <CloudSun className="h-3.5 w-3.5 text-cyan-400" />
            {weatherLoading ? 'Syncing Open-Meteo…' : 'Sync Chennai Weather'}
          </button>
          <p className="text-[11px] leading-snug text-slate-400">{weatherStatus}</p>
        </div>
      </div>
    </aside>
  );
}
