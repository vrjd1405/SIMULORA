import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Eye, Flame, Layers, Navigation, ShieldAlert } from 'lucide-react';
import { activeSignalPhase, type ModelType, type SimulationState } from '../../../engine.js';
import { TrafficScene } from './TrafficScene';
import { FireScene, type FireToolMode } from './FireScene';
import { WaterScene, type WaterLayerMode } from './WaterScene';

export type CameraView = 'iso' | 'top' | 'low';

interface DigitalTwinViewportProps {
  modelType: ModelType;
  simState: SimulationState;
  cameraView: CameraView;
  onCameraViewChange: (v: CameraView) => void;
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  fireTool: FireToolMode;
  onFireToolChange: (t: FireToolMode) => void;
  waterLayer: WaterLayerMode;
  onWaterLayerChange: (l: WaterLayerMode) => void;
  onPaintFireCell: (x: number, y: number, ignite: boolean) => void;
}

const CAMERA_PRESETS: Record<ModelType, Record<CameraView, [number, number, number]>> = {
  traffic: {
    iso: [20, 17, 20],
    top: [0.01, 31, 0.01],
    low: [14, 5.2, 14],
  },
  fire: {
    iso: [0, 19, 20],
    top: [0.01, 29, 0.01],
    low: [14, 6.5, 15],
  },
  water: {
    iso: [17, 16, 19],
    top: [0.01, 28, 0.01],
    low: [13, 5.8, 15],
  },
};

function CameraRig({
  modelType,
  cameraView,
  controlsEnabled,
}: {
  modelType: ModelType;
  cameraView: CameraView;
  controlsEnabled: boolean;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    const [x, y, z] = CAMERA_PRESETS[modelType][cameraView];
    camera.position.set(x, y, z);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [modelType, cameraView, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={controlsEnabled}
      enableDamping
      dampingFactor={0.07}
      minDistance={8}
      maxDistance={52}
      maxPolarAngle={Math.PI / 2 - 0.05}
    />
  );
}

export function DigitalTwinViewport({
  modelType,
  simState,
  cameraView,
  onCameraViewChange,
  showHeatmap,
  onToggleHeatmap,
  fireTool,
  onFireToolChange,
  waterLayer,
  onWaterLayerChange,
  onPaintFireCell,
}: DigitalTwinViewportProps) {
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [isPainting, setIsPainting] = useState(false);

  useEffect(() => {
    setHoverCell(null);
    setIsPainting(false);
  }, [modelType]);

  const phase = modelType === 'traffic' ? activeSignalPhase(simState) : 0;
  const hoverIdx = hoverCell ? hoverCell.y * 30 + hoverCell.x : -1;
  const fireStateLabels = ['Firebreak', 'Vegetation', 'Active Fire', 'Burned'];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#050911]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: CAMERA_PRESETS[modelType][cameraView], fov: 44, near: 0.2, far: 160 }}
      >
        <color attach="background" args={['#050911']} />
        <fog attach="fog" args={['#050911', 36, 90]} />

        <hemisphereLight args={['#94a3b8', '#090d16', 0.65]} />
        <directionalLight
          position={[18, 28, 16]}
          intensity={1.5}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-22}
          shadow-camera-right={22}
          shadow-camera-top={22}
          shadow-camera-bottom={-22}
        />
        <directionalLight position={[-15, 12, -16]} intensity={0.45} color="#38bdf8" />

        <Grid
          position={[0, -0.06, 0]}
          args={[80, 80]}
          cellSize={2}
          cellThickness={0.4}
          cellColor="#111c30"
          sectionSize={10}
          sectionThickness={0.8}
          sectionColor="#1b2b47"
          fadeDistance={55}
        />

        {modelType === 'traffic' && <TrafficScene simState={simState} showHeatmap={showHeatmap} />}
        {modelType === 'fire' && (
          <FireScene
            simState={simState}
            toolMode={fireTool}
            hoverCell={hoverCell}
            onHoverCell={setHoverCell}
            onPaintCell={onPaintFireCell}
            onPaintingChange={setIsPainting}
          />
        )}
        {modelType === 'water' && (
          <WaterScene
            simState={simState}
            layerMode={waterLayer}
            hoverCell={hoverCell}
            onHoverCell={setHoverCell}
          />
        )}

        <CameraRig
          modelType={modelType}
          cameraView={cameraView}
          controlsEnabled={!(modelType === 'fire' && isPainting)}
        />
      </Canvas>

      {/* Top-Left Floating Scientific HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        {modelType === 'traffic' && (
          <>
            <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-700/60 bg-obsidian-900/85 px-3 py-1.5 backdrop-blur-md">
              <span
                className={`h-2 w-2 rounded-full ${
                  phase === 0 ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                }`}
              />
              <span className="font-mono text-[11px] font-semibold text-slate-200">
                {phase === 0 ? 'E-W GREEN' : 'N-S GREEN'} · {simState.p.optimized ? 'ADAPTIVE' : 'FIXED'}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleHeatmap}
              className={`pointer-events-auto flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md transition ${
                showHeatmap
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-700/60 bg-obsidian-900/85 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Congestion Heatmap
            </button>
          </>
        )}

        {modelType === 'fire' && (
          <>
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-700/60 bg-obsidian-900/85 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => onFireToolChange('orbit')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  fireTool === 'orbit'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Orbit
              </button>
              <button
                type="button"
                onClick={() => onFireToolChange('break')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  fireTool === 'break'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShieldAlert className="h-3 w-3" /> Firebreak
              </button>
              <button
                type="button"
                onClick={() => onFireToolChange('ignite')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  fireTool === 'ignite'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="h-3 w-3" /> Ignite
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[11px] text-amber-200 backdrop-blur-md">
              <Navigation className="h-3.5 w-3.5 text-cyan-300" style={{ transform: `rotate(${simState.p.direction}deg)` }} />
              WIND {String(simState.p.wind)} km/h @ {String(simState.p.direction)}°
            </div>
          </>
        )}

        {modelType === 'water' && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-700/60 bg-obsidian-900/85 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => onWaterLayerChange('composite')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                waterLayer === 'composite'
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="h-3 w-3" /> Crop + Irrigation
            </button>
            <button
              type="button"
              onClick={() => onWaterLayerChange('heatmap')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                waterLayer === 'heatmap'
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="h-3 w-3" /> Soil Moisture Heatmap
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Camera Angle Presets */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-lg border border-slate-700/60 bg-obsidian-900/85 p-1 backdrop-blur-md">
        {(['iso', 'top', 'low'] as CameraView[]).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onCameraViewChange(v)}
            className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition ${
              cameraView === v ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {v === 'iso' ? '3D Orbit' : v === 'top' ? 'Planar' : 'Low Angle'}
          </button>
        ))}
      </div>

      {/* Hover Probe Readout */}
      {hoverCell && hoverIdx >= 0 && (
        <div className="pointer-events-none absolute bottom-20 left-3 rounded-lg border border-cyan-500/35 bg-obsidian-900/90 px-3 py-1.5 font-mono text-[11px] text-slate-200 backdrop-blur-md">
          {modelType === 'fire'
            ? `CELL (${hoverCell.x}, ${hoverCell.y}) · ${fireStateLabels[simState.grid[hoverIdx]]} · ELEV ${((simState.elevation[hoverIdx] ?? 0) * 100).toFixed(0)}m`
            : `PLOT (${hoverCell.x}, ${hoverCell.y}) · MOISTURE ${simState.grid[hoverIdx].toFixed(1)}%`}
        </div>
      )}
    </div>
  );
}
