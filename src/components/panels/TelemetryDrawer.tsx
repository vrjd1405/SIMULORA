import { Activity, ChevronLeft, ChevronRight, Copy, Check, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { HistoryPoint } from '../../../engine.js';
import type { ModelDefinition } from '../../config/models';
import { TelemetryChart } from '../charts/TelemetryChart';

export interface BaselineSnapshot {
  tick: number;
  metrics: Record<string, number>;
}

interface TelemetryDrawerProps {
  open: boolean;
  onToggle: () => void;
  model: ModelDefinition;
  tick: number;
  currentMetrics: Record<string, number>;
  history: HistoryPoint[];
  baseline: BaselineSnapshot | null;
  onClearBaseline: () => void;
  adviceText: string;
  analystSource: string;
  aiLoading: boolean;
  onAnalyzeAi: () => void;
}

export function TelemetryDrawer({
  open,
  onToggle,
  model,
  tick,
  currentMetrics,
  history,
  baseline,
  onClearBaseline,
  adviceText,
  analystSource,
  aiLoading,
  onAnalyzeAi,
}: TelemetryDrawerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(adviceText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  if (!open) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center border-l border-slate-800/80 bg-obsidian-900/95 py-3">
        <button
          type="button"
          onClick={onToggle}
          title="Expand Telemetry"
          className="rounded-md border border-slate-700/60 bg-obsidian-800 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="mt-6 flex flex-col items-center gap-2 text-slate-500">
          <Activity className="h-4 w-4 text-cyan-400" />
          <span className="font-mono text-[10px] tracking-widest [writing-mode:vertical-rl]">
            TELEMETRY
          </span>
        </div>
      </aside>
    );
  }

  const metricKeys = Object.keys(currentMetrics);

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800/80 bg-obsidian-900/95">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            Telemetry &amp; Analyst
          </span>
        </div>
        <button
          type="button"
          onClick={onToggle}
          title="Collapse Telemetry"
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="sci-scroll flex-1 space-y-5 overflow-y-auto p-4">
        {/* Live Metrics */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Measured Output
            </span>
            <span className="font-mono text-[10px] text-cyan-400">T+{String(tick).padStart(3, '0')}</span>
          </div>

          <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-obsidian-950/60">
            {Object.entries(currentMetrics).map(([k, v]) => {
              let deltaBadge = null;
              if (baseline && k in baseline.metrics) {
                const diff = +(v - baseline.metrics[k]).toFixed(1);
                if (diff !== 0) {
                  const good = model.lowerIsBetter.has(k) ? diff < 0 : diff > 0;
                  deltaBadge = (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        good ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </span>
                  );
                }
              }

              return (
                <div key={k} className="flex items-center justify-between px-3 py-2.5">
                  <span className="text-xs text-slate-400">{k}</span>
                  <div className="flex items-center gap-2">
                    {deltaBadge}
                    <span className="font-mono text-base font-bold tabular-nums text-cyan-300">{v}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Baseline Comparison */}
        <div className="border-t border-slate-800/80 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Scenario Comparison
            </span>
            {baseline && (
              <button
                type="button"
                onClick={onClearBaseline}
                className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" /> Clear
              </button>
            )}
          </div>

          {!baseline ? (
            <p className="rounded-lg border border-dashed border-slate-800 bg-obsidian-950/40 p-3 text-xs leading-relaxed text-slate-500">
              Run to a reference tick and click <strong className="text-slate-300">Set Baseline</strong> to
              measure controlled parameter deltas.
            </p>
          ) : (
            <div className="space-y-1.5">
              <div className="font-mono text-[10.5px] text-violet-300">
                Baseline T+{String(baseline.tick).padStart(3, '0')} vs Current T+{String(tick).padStart(3, '0')}
              </div>
              <div className="space-y-1">
                {Object.entries(currentMetrics).map(([k, v]) => {
                  const bv = baseline.metrics[k];
                  const diff = +(v - bv).toFixed(1);
                  return (
                    <div
                      key={k}
                      className="flex items-center justify-between rounded border border-slate-800/90 bg-obsidian-950/50 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate text-slate-400">{k}</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {bv} → {v} ({diff > 0 ? `+${diff}` : diff})
                      </span>
                    </div>
                  );
                })}
              </div>
              {baseline.tick !== tick && (
                <p className="text-[10.5px] text-amber-300/90">
                  Compare at equal elapsed ticks for controlled accuracy.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Recharts Telemetry Series */}
        <div className="border-t border-slate-800/80 pt-4">
          <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Time-Series Telemetry
          </div>
          <TelemetryChart history={history} metricKeys={metricKeys} />
        </div>

        {/* Gemini / Rule-Based Analyst */}
        <div className="border-t border-slate-800/80 pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              AI Scientific Analyst
            </span>
            <span className="rounded-full border border-slate-700 bg-obsidian-800 px-2 py-0.5 font-mono text-[9.5px] text-slate-300">
              {analystSource}
            </span>
          </div>

          <div className="rounded-lg border border-slate-800 bg-obsidian-950/70 p-3 text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
            {adviceText}
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={aiLoading}
              onClick={onAnalyzeAi}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiLoading ? 'Analyzing…' : 'Analyze with AI'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy interpretation"
              className="rounded-md border border-slate-700 bg-obsidian-800 p-2 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
