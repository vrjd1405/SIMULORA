import { Component, type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  Crosshair,
  Download,
  Globe2,
  Box,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Cpu,
} from 'lucide-react';
import { advice, create, defaults, metrics, step, type ModelType, type SimulationState } from '../engine.js';
import { MODELS } from './config/models';
import { DigitalTwinViewport, type CameraView } from './components/three/DigitalTwinViewport';
import { GeoTwinMap } from './components/map/GeoTwinMap';
import { ParameterDrawer } from './components/panels/ParameterDrawer';
import { TelemetryDrawer, type BaselineSnapshot } from './components/panels/TelemetryDrawer';
import type { FireToolMode } from './components/three/FireScene';
import type { WaterLayerMode } from './components/three/WaterScene';

class ViewportErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-obsidian-950 p-6 text-center">
          <p className="font-mono text-sm text-rose-400">Viewport Renderer Error</p>
          <p className="mt-2 max-w-md text-xs text-slate-400">{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

type ViewportMode = '3d' | 'gis';

export function App() {
  const [modelType, setModelType] = useState<ModelType>('traffic');
  const [simState, setSimState] = useState<SimulationState>(() => create('traffic', defaults.traffic));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [baseline, setBaseline] = useState<BaselineSnapshot | null>(null);
  const [activePreset, setActivePreset] = useState('Baseline Mix');

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [viewportMode, setViewportMode] = useState<ViewportMode>('3d');
  const [cameraView, setCameraView] = useState<CameraView>('iso');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [fireTool, setFireTool] = useState<FireToolMode>('break');
  const [waterLayer, setWaterLayer] = useState<WaterLayerMode>('composite');

  const [geminiReady, setGeminiReady] = useState<{ ready: boolean; model: string }>({
    ready: false,
    model: 'gemini-2.5-flash',
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOverride, setAiOverride] = useState<{ text: string; source: string } | null>(null);

  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState('Manual environment parameters active.');

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((j) => setGeminiReady({ ready: Boolean(j.geminiConfigured), model: j.model || 'gemini-2.5-flash' }))
      .catch(() => {});
  }, []);

  const switchModel = useCallback((next: ModelType) => {
    setModelType(next);
    setSimState(create(next, defaults[next]));
    setPlaying(false);
    setBaseline(null);
    setAiOverride(null);
    setCameraView('iso');
    setActivePreset(MODELS[next].presets[0].name);
  }, []);

  // Deterministic simulation tick loop
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setSimState((prev) => {
        for (let i = 0; i < speed; i++) step(prev);
        return { ...prev, cars: [...prev.cars], grid: [...prev.grid], history: [...prev.history] };
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  const handleStep = useCallback(() => {
    setPlaying(false);
    setSimState((prev) => {
      step(prev);
      return { ...prev, cars: [...prev.cars], grid: [...prev.grid], history: [...prev.history] };
    });
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setAiOverride(null);
    setSimState((prev) => create(prev.type, prev.p));
  }, []);

  const handleSetBaseline = useCallback(() => {
    setSimState((prev) => {
      setBaseline({ tick: prev.t, metrics: metrics(prev) });
      return prev;
    });
  }, []);

  const handleParamChange = useCallback((key: string, value: number | boolean | string) => {
    setActivePreset('');
    setSimState((prev) => ({
      ...prev,
      p: { ...prev.p, [key]: value },
    }));
  }, []);

  const handleSelectPreset = useCallback(
    (name: string, params: Record<string, number | boolean | string>) => {
      setActivePreset(name);
      setPlaying(false);
      setAiOverride(null);
      setSimState(create(modelType, params));
    },
    [modelType]
  );

  const handlePaintFireCell = useCallback((x: number, y: number, ignite: boolean) => {
    setSimState((prev) => {
      if (prev.type !== 'fire') return prev;
      const nextGrid = [...prev.grid];
      nextGrid[y * 30 + x] = ignite ? 2 : 0;
      return { ...prev, grid: nextGrid };
    });
  }, []);

  const handleSyncWeather = async () => {
    setWeatherLoading(true);
    setWeatherStatus('Querying Open-Meteo Chennai station…');
    try {
      const r = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=13.08&longitude=80.27&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation'
      );
      const { current: c } = await r.json();
      const incoming: Record<string, number> = {
        temp: Math.round(c.temperature_2m),
        humidity: Math.round(c.relative_humidity_2m),
        wind: Math.round(c.wind_speed_10m),
        direction: Math.round(c.wind_direction_10m),
        rain: Math.round(c.precipitation),
      };

      setActivePreset('');
      setSimState((prev) => {
        const nextParams = { ...prev.p };
        for (const pDef of MODELS[prev.type].params) {
          if (pDef.key in incoming) {
            const raw = incoming[pDef.key];
            const clamped = Math.max(pDef.min ?? raw, Math.min(pDef.max ?? raw, raw));
            nextParams[pDef.key] = clamped;
          }
        }
        return { ...prev, p: nextParams };
      });
      setWeatherStatus(
        `Chennai live: ${c.temperature_2m}°C · ${c.relative_humidity_2m}% RH · ${c.wind_speed_10m} km/h`
      );
    } catch {
      setWeatherStatus('Open-Meteo unavailable; manual parameters remain active.');
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleAnalyzeAi = async () => {
    setAiLoading(true);
    const currentM = metrics(simState);
    const fallback = advice(simState);
    try {
      const r = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: modelType,
          ticks: simState.t,
          params: simState.p,
          metrics: currentM,
          baseline,
          fallback,
        }),
      });
      const j = await r.json();
      setAiOverride({
        text: j.text || fallback,
        source: j.source === 'gemini' ? `Gemini · ${j.model || geminiReady.model}` : 'Rule-based fallback',
      });
    } catch {
      setAiOverride({ text: fallback, source: 'Rule-based fallback' });
    } finally {
      setAiLoading(false);
    }
  };

  const handleExport = () => {
    const payload = {
      platform: 'SIMULORA AI Digital Twin Lab',
      model: modelType,
      seed: simState.seed,
      ticks: simState.t,
      parameters: simState.p,
      metrics: metrics(simState),
      baseline,
      history: simState.history,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    );
    a.download = `simulora-${modelType}-t${simState.t}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'n') {
        handleStep();
      } else if (e.key.toLowerCase() === 'r') {
        handleReset();
      } else if (e.key.toLowerCase() === 'b') {
        handleSetBaseline();
      } else if (e.key === '1') {
        switchModel('traffic');
      } else if (e.key === '2') {
        switchModel('fire');
      } else if (e.key === '3') {
        switchModel('water');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStep, handleReset, handleSetBaseline, switchModel]);

  const currentModel = MODELS[modelType];
  const currentMetrics = metrics(simState);
  const displayAdvice = aiOverride?.text ?? advice(simState);
  const displaySource = aiOverride?.source ?? 'Rule-based engine';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-obsidian-950 text-slate-100">
      {/* Top Mission-Control Command Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-obsidian-900 px-3 lg:px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
              <Cpu className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <span className="font-mono text-sm font-bold tracking-widest text-slate-100">
                SIMULORA <span className="text-cyan-400">AI</span>
              </span>
              <span className="hidden font-mono text-[9px] tracking-[0.2em] text-slate-500 sm:block">
                SCIENTIFIC DIGITAL TWIN
              </span>
            </div>
          </div>

          <div className="h-5 w-px bg-slate-800" />

          {/* Model Switcher */}
          <nav className="flex items-center gap-1" aria-label="Simulation models">
            {(Object.keys(MODELS) as ModelType[]).map((id) => {
              const m = MODELS[id];
              const active = modelType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchModel(id)}
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px] text-cyan-400/80">{m.code}</span>
                  <span className="hidden md:inline">{m.title}</span>
                  <span className="md:hidden capitalize">{id}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* 3D Twin vs Geospatial GIS Mode */}
          <div className="flex items-center rounded-md border border-slate-800 bg-obsidian-950 p-0.5">
            <button
              type="button"
              onClick={() => setViewportMode('3d')}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                viewportMode === '3d' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">3D Twin</span>
            </button>
            <button
              type="button"
              onClick={() => setViewportMode('gis')}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                viewportMode === 'gis' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GIS Map</span>
            </button>
          </div>

          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] lg:inline-flex ${
              geminiReady.ready
                ? 'border-violet-400/35 bg-violet-500/10 text-violet-200'
                : 'border-slate-700 bg-obsidian-800 text-slate-400'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${geminiReady.ready ? 'bg-violet-400' : 'bg-slate-500'}`} />
            {geminiReady.ready ? `Gemini Ready` : 'Rule-Based'}
          </span>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-obsidian-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* Main Mission-Control Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <ParameterDrawer
          open={leftOpen}
          onToggle={() => setLeftOpen((o) => !o)}
          model={currentModel}
          params={simState.p}
          activePreset={activePreset}
          onSelectPreset={handleSelectPreset}
          onChangeParam={handleParamChange}
          onSyncWeather={handleSyncWeather}
          weatherLoading={weatherLoading}
          weatherStatus={weatherStatus}
        />

        {/* Dominant Central Simulation Viewport */}
        <main className="relative flex min-h-[420px] flex-1 flex-col overflow-hidden">
          <ViewportErrorBoundary>
            {viewportMode === '3d' ? (
              <DigitalTwinViewport
                modelType={modelType}
                simState={simState}
                cameraView={cameraView}
                onCameraViewChange={setCameraView}
                showHeatmap={showHeatmap}
                onToggleHeatmap={() => setShowHeatmap((v) => !v)}
                fireTool={fireTool}
                onFireToolChange={setFireTool}
                waterLayer={waterLayer}
                onWaterLayerChange={setWaterLayer}
                onPaintFireCell={handlePaintFireCell}
              />
            ) : (
              <GeoTwinMap
                modelType={modelType}
                simState={simState}
                onPaintFireCell={handlePaintFireCell}
                fireTool={fireTool}
              />
            )}
          </ViewportErrorBoundary>

          {/* Floating Simulation Transport Dock */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/70 bg-obsidian-900/90 px-3 py-2 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  playing
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                }`}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : simState.t > 0 ? 'Resume' : 'Start'}
              </button>

              <button
                type="button"
                onClick={handleStep}
                title="Advance 1 tick (N)"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-obsidian-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-300"
              >
                <StepForward className="h-3.5 w-3.5" />
                +1
              </button>

              <button
                type="button"
                onClick={handleReset}
                title="Reset simulation (R)"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-obsidian-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>

              <div className="h-4 w-px bg-slate-800" />

              <div className="flex items-center rounded-lg border border-slate-800 bg-obsidian-950 p-0.5">
                {[1, 2, 5, 10].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSpeed(spd)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                      speed === spd ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSetBaseline}
                title="Snapshot baseline (B)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Set Baseline
              </button>

              <div className="h-4 w-px bg-slate-800" />

              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="rounded bg-obsidian-950 px-2 py-1 text-cyan-300">
                  T+{String(simState.t).padStart(3, '0')}
                </span>
                <span className="hidden text-slate-500 sm:inline">SEED {simState.seed}</span>
              </div>
            </div>
          </div>
        </main>

        <TelemetryDrawer
          open={rightOpen}
          onToggle={() => setRightOpen((o) => !o)}
          model={currentModel}
          tick={simState.t}
          currentMetrics={currentMetrics}
          history={simState.history}
          baseline={baseline}
          onClearBaseline={() => setBaseline(null)}
          adviceText={displayAdvice}
          analystSource={displaySource}
          aiLoading={aiLoading}
          onAnalyzeAi={handleAnalyzeAi}
        />
      </div>
    </div>
  );
}

export default App;
