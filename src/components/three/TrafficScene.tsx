import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { activeSignalPhase, approachCongestion, type CarEntity, type SimulationState } from '../../../engine.js';

interface TrafficSceneProps {
  simState: SimulationState;
  showHeatmap: boolean;
}

const ROAD_SPAN = 36;
const LANE_W = 1.15;

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  accent: string;
}

function getCarTransform(c: CarEntity, lanes: number) {
  const lane = Math.min(c.l, Math.max(0, lanes - 1));
  const offset = (lane + 0.5) * LANE_W;
  const dist = (c.x - 0.5) * ROAD_SPAN;
  if (c.d === 0) return { x: dist, z: offset, rotY: Math.PI / 2 };
  if (c.d === 2) return { x: -dist, z: -offset, rotY: -Math.PI / 2 };
  if (c.d === 1) return { x: -offset, z: dist, rotY: 0 };
  return { x: offset, z: -dist, rotY: Math.PI };
}

function VehicleMesh({
  car,
  lanes,
}: {
  car: CarEntity;
  lanes: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const target = getCarTransform(car, lanes);
  const initialized = useRef(false);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    if (!initialized.current) {
      g.position.set(target.x, 0.22, target.z);
      g.rotation.y = target.rotY;
      initialized.current = true;
      return;
    }
    const alpha = Math.min(1, delta * 14);
    g.position.x = THREE.MathUtils.lerp(g.position.x, target.x, alpha);
    g.position.z = THREE.MathUtils.lerp(g.position.z, target.z, alpha);
    g.rotation.y = target.rotY;
  });

  const waiting = car.w > 0;
  const hullColor = waiting ? '#d97706' : car.id % 3 === 0 ? '#38bdf8' : car.id % 3 === 1 ? '#e2e8f0' : '#2dd4bf';

  return (
    <group ref={groupRef} position={[target.x, 0.22, target.z]} rotation={[0, target.rotY, 0]}>
      {/* Lower chassis */}
      <mesh castShadow receiveShadow position={[0, 0.14, 0]}>
        <boxGeometry args={[0.78, 0.24, 1.56]} />
        <meshStandardMaterial color={hullColor} metalness={0.55} roughness={0.35} />
      </mesh>
      {/* Cabin glass */}
      <mesh castShadow position={[0, 0.34, -0.06]}>
        <boxGeometry args={[0.64, 0.2, 0.84]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.15} />
      </mesh>
      {/* Wheels */}
      {[
        [-0.39, 0.04, 0.48],
        [0.39, 0.04, 0.48],
        [-0.39, 0.04, -0.48],
        [0.39, 0.04, -0.48],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.13, 0.13, 0.1, 12]} />
          <meshStandardMaterial color="#090d16" roughness={0.85} />
        </mesh>
      ))}
      {/* Headlights */}
      <mesh position={[-0.24, 0.15, 0.79]}>
        <boxGeometry args={[0.16, 0.07, 0.03]} />
        <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={2.2} />
      </mesh>
      <mesh position={[0.24, 0.15, 0.79]}>
        <boxGeometry args={[0.16, 0.07, 0.03]} />
        <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={2.2} />
      </mesh>
      {/* Brake / taillights */}
      <mesh position={[-0.24, 0.16, -0.79]}>
        <boxGeometry args={[0.18, 0.07, 0.03]} />
        <meshStandardMaterial
          color={waiting ? '#fb7185' : '#881337'}
          emissive={waiting ? '#f43f5e' : '#881337'}
          emissiveIntensity={waiting ? 3.2 : 0.7}
        />
      </mesh>
      <mesh position={[0.24, 0.16, -0.79]}>
        <boxGeometry args={[0.18, 0.07, 0.03]} />
        <meshStandardMaterial
          color={waiting ? '#fb7185' : '#881337'}
          emissive={waiting ? '#f43f5e' : '#881337'}
          emissiveIntensity={waiting ? 3.2 : 0.7}
        />
      </mesh>
    </group>
  );
}

function SignalMast({
  x,
  z,
  rotY,
  isGreen,
}: {
  x: number;
  z: number;
  rotY: number;
  isGreen: boolean;
}) {
  const signalColor = isGreen ? '#10b981' : '#f43f5e';
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* Vertical pole */}
      <mesh castShadow position={[0, 1.9, 0]}>
        <cylinderGeometry args={[0.09, 0.12, 3.8, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
      </mesh>
      {/* Cantilever arm */}
      <mesh castShadow position={[1.15, 3.65, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.06, 0.07, 2.4, 10]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
      </mesh>
      {/* Signal housing */}
      <mesh position={[1.8, 3.35, 0]}>
        <boxGeometry args={[0.32, 0.72, 0.28]} />
        <meshStandardMaterial color="#0b1120" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Active lens */}
      <mesh position={[1.8, isGreen ? 3.16 : 3.52, 0]}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial color={signalColor} emissive={signalColor} emissiveIntensity={3.5} />
      </mesh>
      <pointLight position={[1.8, 3.2, 0]} color={signalColor} intensity={1.8} distance={5} />
    </group>
  );
}

export function TrafficScene({ simState, showHeatmap }: TrafficSceneProps) {
  const lanes = Number(simState.p.lanes) || 2;
  const halfRoad = lanes * LANE_W;
  const phase = activeSignalPhase(simState);
  const congestion = approachCongestion(simState);

  const buildings = useMemo<BuildingSpec[]>(() => {
    const start = halfRoad + 2.6;
    const specs: BuildingSpec[] = [];
    const quadrants = [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    const heights = [5.4, 8.8, 4.2, 7.1];
    const accents = ['#22d3ee', '#38bdf8', '#14b8a6', '#818cf8'];

    quadrants.forEach(([sx, sz], qi) => {
      const offsets = [
        [start + 2.4, start + 2.4, 4.2, 4.2],
        [start + 7.8, start + 2.6, 4.8, 4.0],
        [start + 2.6, start + 7.8, 4.0, 4.8],
        [start + 8.0, start + 8.0, 5.2, 5.2],
      ];
      offsets.forEach(([ox, oz, w, d], bi) => {
        const idx = (qi * 4 + bi) % heights.length;
        specs.push({
          x: sx * ox,
          z: sz * oz,
          w,
          d,
          h: heights[(qi + bi) % heights.length] + ((qi * 3 + bi) % 3) * 1.1,
          accent: accents[idx],
        });
      });
    });
    return specs;
  }, [halfRoad]);

  const heatmapColor = (val: number) => {
    if (val < 0.25) return '#14b8a6';
    if (val < 0.55) return '#f59e0b';
    return '#f43f5e';
  };

  const stopLineOffset = halfRoad + 1.45;
  const crosswalkPos = halfRoad + 0.72;
  const stripeCount = Math.max(4, lanes * 3);

  return (
    <group>
      {/* Base city ground plane */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[72, 72]} />
        <meshStandardMaterial color="#070c16" roughness={0.95} />
      </mesh>

      {/* Sidewalk / urban block pads */}
      {[
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ].map(([sx, sz], idx) => {
        const blockCenter = halfRoad + 11.5;
        return (
          <mesh key={idx} receiveShadow position={[sx * blockCenter, 0.04, sz * blockCenter]}>
            <boxGeometry args={[22.4, 0.14, 22.4]} />
            <meshStandardMaterial color="#131c2e" roughness={0.88} metalness={0.1} />
          </mesh>
        );
      })}

      {/* Asphalt roads */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <planeGeometry args={[ROAD_SPAN + 10, halfRoad * 2]} />
        <meshStandardMaterial color="#161f2e" roughness={0.82} metalness={0.08} />
      </mesh>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <planeGeometry args={[halfRoad * 2, ROAD_SPAN + 10]} />
        <meshStandardMaterial color="#161f2e" roughness={0.82} metalness={0.08} />
      </mesh>

      {/* Center double-yellow median lines */}
      {[-0.08, 0.08].map((offset, idx) => (
        <group key={idx}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-halfRoad - 9.5, 0.014, offset]}>
            <planeGeometry args={[18, 0.06]} />
            <meshBasicMaterial color="#eab308" transparent opacity={0.75} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[halfRoad + 9.5, 0.014, offset]}>
            <planeGeometry args={[18, 0.06]} />
            <meshBasicMaterial color="#eab308" transparent opacity={0.75} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[offset, 0.014, -halfRoad - 9.5]}>
            <planeGeometry args={[0.06, 18]} />
            <meshBasicMaterial color="#eab308" transparent opacity={0.75} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[offset, 0.014, halfRoad + 9.5]}>
            <planeGeometry args={[0.06, 18]} />
            <meshBasicMaterial color="#eab308" transparent opacity={0.75} />
          </mesh>
        </group>
      ))}

      {/* Dashed lane dividers */}
      {Array.from({ length: lanes - 1 }, (_, li) => (li + 1) * LANE_W).map((lOff) =>
        [-1, 1].map((sign) =>
          Array.from({ length: 8 }, (__, si) => {
            const d = halfRoad + 2.4 + si * 2.1;
            return (
              <group key={`${lOff}-${sign}-${si}`}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[d, 0.014, sign * lOff]}>
                  <planeGeometry args={[0.95, 0.06]} />
                  <meshBasicMaterial color="#94a3b8" transparent opacity={0.45} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-d, 0.014, sign * lOff]}>
                  <planeGeometry args={[0.95, 0.06]} />
                  <meshBasicMaterial color="#94a3b8" transparent opacity={0.45} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[sign * lOff, 0.014, d]}>
                  <planeGeometry args={[0.06, 0.95]} />
                  <meshBasicMaterial color="#94a3b8" transparent opacity={0.45} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[sign * lOff, 0.014, -d]}>
                  <planeGeometry args={[0.06, 0.95]} />
                  <meshBasicMaterial color="#94a3b8" transparent opacity={0.45} />
                </mesh>
              </group>
            );
          })
        )
      )}

      {/* Zebra crosswalks & stop bars */}
      {Array.from({ length: stripeCount }, (_, i) => {
        const span = halfRoad * 1.8;
        const pos = -span / 2 + ((i + 0.5) * span) / stripeCount;
        return (
          <group key={i}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[crosswalkPos, 0.016, pos]}>
              <planeGeometry args={[0.9, 0.34]} />
              <meshBasicMaterial color="#cbd5e1" transparent opacity={0.35} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-crosswalkPos, 0.016, pos]}>
              <planeGeometry args={[0.9, 0.34]} />
              <meshBasicMaterial color="#cbd5e1" transparent opacity={0.35} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos, 0.016, crosswalkPos]}>
              <planeGeometry args={[0.34, 0.9]} />
              <meshBasicMaterial color="#cbd5e1" transparent opacity={0.35} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos, 0.016, -crosswalkPos]}>
              <planeGeometry args={[0.34, 0.9]} />
              <meshBasicMaterial color="#cbd5e1" transparent opacity={0.35} />
            </mesh>
          </group>
        );
      })}

      {/* Stop lines */}
      {[
        [-stopLineOffset, halfRoad / 2, 0.14, halfRoad],
        [stopLineOffset, -halfRoad / 2, 0.14, halfRoad],
        [-halfRoad / 2, -stopLineOffset, halfRoad, 0.14],
        [halfRoad / 2, stopLineOffset, halfRoad, 0.14],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.017, z]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color="#e2e8f0" transparent opacity={0.75} />
        </mesh>
      ))}

      {/* Congestion heatmap ribbons on incoming approach lanes */}
      {showHeatmap && (
        <group>
          {[
            { pos: [-halfRoad - 7.2, 0.02, halfRoad / 2] as [number, number, number], args: [11.5, halfRoad * 0.92] as [number, number], v: congestion[0] },
            { pos: [-halfRoad / 2, 0.02, -halfRoad - 7.2] as [number, number, number], args: [halfRoad * 0.92, 11.5] as [number, number], v: congestion[1] },
            { pos: [halfRoad + 7.2, 0.02, -halfRoad / 2] as [number, number, number], args: [11.5, halfRoad * 0.92] as [number, number], v: congestion[2] },
            { pos: [halfRoad / 2, 0.02, halfRoad + 7.2] as [number, number, number], args: [halfRoad * 0.92, 11.5] as [number, number], v: congestion[3] },
          ].map((item, idx) => (
            <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={item.pos}>
              <planeGeometry args={item.args} />
              <meshBasicMaterial
                color={heatmapColor(item.v)}
                transparent
                opacity={0.14 + item.v * 0.42}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Cantilever Traffic Signals */}
      <SignalMast x={-halfRoad - 0.8} z={halfRoad + 0.8} rotY={Math.PI / 2} isGreen={phase === 0} />
      <SignalMast x={halfRoad + 0.8} z={-halfRoad - 0.8} rotY={-Math.PI / 2} isGreen={phase === 0} />
      <SignalMast x={-halfRoad - 0.8} z={-halfRoad - 0.8} rotY={0} isGreen={phase === 1} />
      <SignalMast x={halfRoad + 0.8} z={halfRoad + 0.8} rotY={Math.PI} isGreen={phase === 1} />

      {/* Architectural City Buildings */}
      {buildings.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          {/* Podium */}
          <mesh castShadow receiveShadow position={[0, 0.45, 0]}>
            <boxGeometry args={[b.w + 0.35, 0.9, b.d + 0.35]} />
            <meshStandardMaterial color="#182338" roughness={0.75} metalness={0.25} />
          </mesh>
          {/* Tower */}
          <mesh castShadow receiveShadow position={[0, b.h / 2 + 0.9, 0]}>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color="#0f172a" roughness={0.42} metalness={0.55} />
          </mesh>
          {/* Subtle architectural light crown */}
          <mesh position={[0, b.h + 0.95, 0]}>
            <boxGeometry args={[b.w * 0.88, 0.08, b.d * 0.88]} />
            <meshStandardMaterial color={b.accent} emissive={b.accent} emissiveIntensity={1.2} />
          </mesh>
          {/* Rooftop HVAC unit */}
          <mesh position={[b.w * 0.16, b.h + 1.22, -b.d * 0.14]}>
            <boxGeometry args={[b.w * 0.32, 0.45, b.d * 0.32]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Vehicles */}
      {simState.cars.map((car) => (
        <VehicleMesh key={car.id} car={car} lanes={lanes} />
      ))}
    </group>
  );
}
