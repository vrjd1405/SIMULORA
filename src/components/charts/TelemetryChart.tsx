import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HistoryPoint } from '../../../engine.js';

interface TelemetryChartProps {
  history: HistoryPoint[];
  metricKeys: string[];
}

const SERIES_COLORS = ['#22d3ee', '#a78bfa', '#f59e0b'];

export function TelemetryChart({ history, metricKeys }: TelemetryChartProps) {
  if (history.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-slate-800/80 bg-obsidian-950/70 px-4 text-center font-mono text-[11px] text-slate-500">
        Start simulation to stream deterministic telemetry series…
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="h-44 w-full rounded-lg border border-slate-800/80 bg-obsidian-950/70 p-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(148, 163, 184, 0.1)" strokeDasharray="3 3" />
            <XAxis
              dataKey="tick"
              tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              stroke="rgba(148, 163, 184, 0.16)"
            />
            <YAxis
              tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              stroke="rgba(148, 163, 184, 0.16)"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#070b14',
                borderColor: 'rgba(34, 211, 238, 0.35)',
                borderRadius: '8px',
                fontSize: '11px',
                fontFamily: 'JetBrains Mono, monospace',
              }}
              labelFormatter={(l) => `Tick T+${l}`}
            />
            {metricKeys.map((key, idx) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                strokeWidth={idx === 0 ? 2 : 1.5}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {metricKeys.map((key, idx) => (
          <span key={key} className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
            />
            {key}
          </span>
        ))}
      </div>
    </div>
  );
}
