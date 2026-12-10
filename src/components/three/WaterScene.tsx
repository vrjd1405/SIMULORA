import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationState } from '../../../engine.js';

export type WaterLayerMode = 'composite' | 'heatmap';

interface WaterSceneProps {
  simState: SimulationState;
  layerMode: WaterLayerMode;
  hoverCell: { x: number; y: number } | null;
  onHoverCell: (cell: { x: number; y: number } | null) => void;
}

const COLS = 30;
const ROWS = 20;

function moistureToColor(m: number, out: THREE.Color) {
  if (m < 35) {
    const t = m / 35;
    out.setRGB(0.58 - t * 0.22, 0.30 + t * 0.14, 0.12 + t * 0.06);
  } else if (m < 65) {
    const t = (m - 35) / 30;
    out.setRGB(0.36 - t * 0.26, 0.44 + t * 0.08, 0.18 + t * 0.18);
  } else {
    const t = Math.min(1, (m - 65) / 35);
    out.setRGB(0.10 - t * 0.04, 0.52 - t * 0.18, 0.36 + t * 0.30);
  }
}

export function WaterScene({ simState, layerMode, hoverCell, onHoverCell }: WaterSceneProps) {
  const soilGeoRef = useRef<THREE.PlaneGeometry>(null);
  const cropMeshRef = useRef<THREE.InstancedMesh>(null);
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const sprinklerGroupRef = useRef<THREE.Group>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const crop = String(simState.p.crop || 'maize');
  const irrigation = String(simState.p.irrigation || 'drip');
  const rain = Number(simState.p.rain) || 0;
  const irrigating = Boolean(simState.irrigating);

  // Update soil moisture vertex colors
  useEffect(() => {
    const geo = soilGeoRef.current;
    if (!geo) return;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    let colors = geo.attributes.color as THREE.BufferAttribute | undefined;
    if (!colors) {
      colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
      geo.setAttribute('color', colors);
    }

    for (let i = 0; i < pos.count; i++) {
      const m = simState.grid[i] ?? 50;
      moistureToColor(m, tmpColor);
      colors.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    }
    colors.needsUpdate = true;
    geo.computeVertexNormals();
  }, [simState.grid, simState.t, tmpColor]);

  // Update instanced 3D crop rows
  useEffect(() => {
    const mesh = cropMeshRef.current;
    if (!mesh) return;

    const baseHeight = crop === 'maize' ? 1.05 : crop === 'wheat' ? 0.72 : 0.56;
    const baseRadius = crop === 'rice' ? 0.22 : crop === 'wheat' ? 0.16 : 0.18;

    for (let i = 0; i < 600; i++) {
      const m = simState.grid[i] ?? 50;
      const health = Math.max(0.15, Math.min(1, (100 - Math.abs(m - 65) * 1.6) / 100));
      const gx = i % COLS;
      const gy = Math.floor(i / COLS);
      const wx = gx - (COLS - 1) / 2;
      const wz = gy - (ROWS - 1) / 2;

      for (let sub = 0; sub < 2; sub++) {
        const instIdx = i * 2 + sub;
        if (layerMode === 'heatmap') {
          dummy.position.set(0, -100, 0);
          dummy.scale.set(0, 0, 0);
        } else {
          const offsetX = sub === 0 ? -0.2 : 0.2;
          const h = baseHeight * (0.4 + health * 0.75);
          dummy.position.set(wx + offsetX, h * 0.5, wz);
          dummy.scale.set(baseRadius, h, baseRadius);
          dummy.rotation.set(0, (i + sub) * 0.7, 0);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(instIdx, dummy.matrix);

        if (crop === 'wheat' && health > 0.65) {
          tmpColor.setRGB(0.68, 0.74, 0.22);
        } else if (health > 0.7) {
          tmpColor.setRGB(0.14, 0.72, 0.42);
        } else if (health > 0.4) {
          tmpColor.setRGB(0.55, 0.68, 0.22);
        } else {
          tmpColor.setRGB(0.76, 0.44, 0.18);
        }
        mesh.setColorAt(instIdx, tmpColor);
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [simState.grid, simState.t, crop, layerMode, dummy, tmpColor]);

  // Animate rainfall & sprinkler rotation
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    if (sprinklerGroupRef.current && irrigating && irrigation === 'sprinkler') {
      sprinklerGroupRef.current.children.forEach((child, idx) => {
        child.rotation.y += delta * (2.5 + (idx % 2) * 0.5);
      });
    }

    const rMesh = rainMeshRef.current;
    if (!rMesh) return;
    const activeDrops = Math.min(180, Math.round(rain * 9));
    for (let i = 0; i < 180; i++) {
      if (i < activeDrops) {
        const rx = ((i * 37) % 29) - 14.5 + Math.sin(i) * 0.3;
        const rz = ((i * 53) % 19) - 9.5 + Math.cos(i) * 0.3;
        const fall = 7 - ((t * (7 + (i % 4)) + i * 1.3) % 7);
        dummy.position.set(rx, fall, rz);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      rMesh.setMatrixAt(i, dummy.matrix);
    }
    rMesh.instanceMatrix.needsUpdate = true;
  });

  const sprinklerCoords = [
    [-8, -5],
    [0, -5],
    [8, -5],
    [-8, 5],
    [0, 5],
    [8, 5],
  ];

  return (
    <group>
      {/* Basin containment frame */}
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <boxGeometry args={[30.6, 0.7, 20.6]} />
        <meshStandardMaterial color="#0b111c" roughness={0.95} />
      </mesh>

      {/* Perimeter bunds / containment walls */}
      {[
        [0, 0.14, -10.15, 30.6, 0.32, 0.3],
        [0, 0.14, 10.15, 30.6, 0.32, 0.3],
        [-15.15, 0.14, 0, 0.3, 0.32, 20.6],
        [15.15, 0.14, 0, 0.3, 0.32, 20.6],
      ].map(([x, y, z, w, h, d], idx) => (
        <mesh key={idx} position={[x, y, z]} receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={irrigation === 'flood' ? '#334155' : '#1e293b'} roughness={0.9} />
        </mesh>
      ))}

      {/* Soil Moisture Bed */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.01, 0]}
        receiveShadow
        onPointerMove={(e) => {
          const gx = Math.max(0, Math.min(COLS - 1, Math.round(e.point.x + (COLS - 1) / 2)));
          const gy = Math.max(0, Math.min(ROWS - 1, Math.round(e.point.z + (ROWS - 1) / 2)));
          onHoverCell({ x: gx, y: gy });
        }}
        onPointerLeave={() => onHoverCell(null)}
      >
        <planeGeometry ref={soilGeoRef} args={[29, 19, COLS - 1, ROWS - 1]} />
        <meshStandardMaterial vertexColors roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Instanced Crop Rows */}
      <instancedMesh ref={cropMeshRef} args={[undefined, undefined, 1200]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.42, 1, 6]} />
        <meshStandardMaterial roughness={0.72} />
      </instancedMesh>

      {/* Drip Irrigation Lateral Lines */}
      {irrigation === 'drip' &&
        Array.from({ length: ROWS }, (_, r) => {
          const z = r - (ROWS - 1) / 2;
          return (
            <mesh key={r} position={[0, 0.06, z]}>
              <boxGeometry args={[29.2, 0.04, 0.05]} />
              <meshStandardMaterial
                color={irrigating ? '#22d3ee' : '#334155'}
                emissive={irrigating ? '#0891b2' : '#000000'}
                emissiveIntensity={irrigating ? 1.2 : 0}
              />
            </mesh>
          );
        })}

      {/* Overhead Sprinkler Risers & Mist Cones */}
      {irrigation === 'sprinkler' && (
        <group ref={sprinklerGroupRef}>
          {sprinklerCoords.map(([sx, sz], idx) => (
            <group key={idx} position={[sx, 0, sz]}>
              <mesh position={[0, 0.9, 0]}>
                <cylinderGeometry args={[0.06, 0.08, 1.8, 8]} />
                <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[0, 1.82, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.03, 0.03, 1.1, 8]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} />
              </mesh>
              {irrigating && (
                <mesh position={[0, 1.0, 0]}>
                  <coneGeometry args={[3.4, 1.65, 24, 1, true]} />
                  <meshBasicMaterial
                    color="#38bdf8"
                    transparent
                    opacity={0.14}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          ))}
        </group>
      )}

      {/* Flood Irrigation Standing Water Sheet */}
      {irrigation === 'flood' && irrigating && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
          <planeGeometry args={[29.8, 19.8]} />
          <meshStandardMaterial
            color="#0284c7"
            transparent
            opacity={0.36}
            roughness={0.12}
            metalness={0.45}
          />
        </mesh>
      )}

      {/* Rain Curtain */}
      <instancedMesh ref={rainMeshRef} args={[undefined, undefined, 180]}>
        <cylinderGeometry args={[0.018, 0.018, 0.55, 4]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.55} />
      </instancedMesh>

      {/* Hover Plot Cursor */}
      {hoverCell && (
        <mesh
          position={[hoverCell.x - (COLS - 1) / 2, 0.08, hoverCell.y - (ROWS - 1) / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.4, 0.52, 4]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
      )}
    </group>
  );
}
