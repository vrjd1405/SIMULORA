import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { affectedBoundaryCells, type SimulationState } from '../../../engine.js';

export type FireToolMode = 'orbit' | 'break' | 'ignite';

interface FireSceneProps {
  simState: SimulationState;
  toolMode: FireToolMode;
  hoverCell: { x: number; y: number } | null;
  onHoverCell: (cell: { x: number; y: number } | null) => void;
  onPaintCell: (x: number, y: number, ignite: boolean) => void;
  onPaintingChange: (painting: boolean) => void;
}

const COLS = 30;
const ROWS = 20;

function cellToWorld(gx: number, gy: number, elev: number) {
  return {
    wx: gx - (COLS - 1) / 2,
    wy: elev * 3.0,
    wz: gy - (ROWS - 1) / 2,
  };
}

function worldToCell(wx: number, wz: number) {
  const gx = Math.max(0, Math.min(COLS - 1, Math.round(wx + (COLS - 1) / 2)));
  const gy = Math.max(0, Math.min(ROWS - 1, Math.round(wz + (ROWS - 1) / 2)));
  return { gx, gy };
}

export function FireScene({
  simState,
  toolMode,
  hoverCell,
  onHoverCell,
  onPaintCell,
  onPaintingChange,
}: FireSceneProps) {
  const terrainGeoRef = useRef<THREE.PlaneGeometry>(null);
  const treeMeshRef = useRef<THREE.InstancedMesh>(null);
  const flameMeshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const paintingRef = useRef(false);

  const elevation = simState.elevation;
  const vegetationPct = Number(simState.p.vegetation) || 70;
  const windSpeed = Number(simState.p.wind) || 0;
  const windDir = Number(simState.p.direction) || 0;

  // Update terrain geometry elevation & vertex colors whenever grid or elevation changes
  useEffect(() => {
    const geo = terrainGeoRef.current;
    if (!geo) return;

    const pos = geo.attributes.position as THREE.BufferAttribute;
    let colors = geo.attributes.color as THREE.BufferAttribute | undefined;
    if (!colors) {
      colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
      geo.setAttribute('color', colors);
    }

    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const gx = i % COLS;
      const gy = Math.floor(i / COLS);
      const idx = gy * COLS + gx;
      const e = elevation[idx] ?? 0.3;
      pos.setZ(i, e * 3.0);

      const state = simState.grid[idx];
      if (state === 0) {
        // Mineral firebreak strip
        c.set('#64748b');
      } else if (state === 1) {
        // Forest floor modulated by elevation
        c.setRGB(0.08 + e * 0.05, 0.24 + (vegetationPct / 100) * 0.14 + e * 0.06, 0.13);
      } else if (state === 2) {
        // Active combustion bed
        c.set('#ea580c');
      } else {
        // Charred ash
        c.set('#181518');
      }
      colors.setXYZ(i, c.r, c.g, c.b);
    }

    pos.needsUpdate = true;
    colors.needsUpdate = true;
    geo.computeVertexNormals();
  }, [simState.grid, simState.t, elevation, vegetationPct]);

  // Update instanced conifer canopy transforms
  useEffect(() => {
    const mesh = treeMeshRef.current;
    if (!mesh) return;
    const densityScale = 0.55 + (vegetationPct / 100) * 0.55;

    for (let i = 0; i < 600; i++) {
      if (simState.grid[i] === 1) {
        const gx = i % COLS;
        const gy = Math.floor(i / COLS);
        const e = elevation[i] ?? 0.3;
        const { wx, wy, wz } = cellToWorld(gx, gy, e);
        const jitterX = ((gx * 37 + gy * 13) % 7 - 3) * 0.04;
        const jitterZ = ((gx * 19 + gy * 29) % 7 - 3) * 0.04;
        const s = densityScale * (0.8 + ((i * 17) % 5) * 0.08);
        dummy.position.set(wx + jitterX, wy + 0.35 * s, wz + jitterZ);
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, ((i * 53) % 360) * 0.017, 0);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [simState.grid, simState.t, elevation, vegetationPct, dummy]);

  // Animate active fire plumes smoothly at 60 FPS
  useFrame(({ clock }) => {
    const mesh = flameMeshRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();

    for (let i = 0; i < 600; i++) {
      if (simState.grid[i] === 2) {
        const gx = i % COLS;
        const gy = Math.floor(i / COLS);
        const e = elevation[i] ?? 0.3;
        const { wx, wy, wz } = cellToWorld(gx, gy, e);
        const flicker = 0.75 + Math.sin(t * 9 + i * 1.7) * 0.25;
        const leanX = Math.sin((windDir * Math.PI) / 180) * (windSpeed / 120);
        const leanZ = -Math.cos((windDir * Math.PI) / 180) * (windSpeed / 120);
        dummy.position.set(wx + leanX * 0.25, wy + 0.45 * flicker, wz + leanZ * 0.25);
        dummy.scale.set(0.95, 1.15 * flicker, 0.95);
        dummy.rotation.set(leanZ * 0.35, t * 2 + i, -leanX * 0.35);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const boundary = useMemo(() => affectedBoundaryCells(simState), [simState.grid, simState.t]);

  const handlePointer = (e: ThreeEvent<PointerEvent>, isDown = false) => {
    if (toolMode === 'orbit' && !e.shiftKey) return;
    e.stopPropagation();
    const { gx, gy } = worldToCell(e.point.x, e.point.z);
    onHoverCell({ x: gx, y: gy });

    if (isDown) {
      paintingRef.current = true;
      onPaintingChange(true);
      onPaintCell(gx, gy, e.shiftKey || toolMode === 'ignite');
    } else if (paintingRef.current) {
      onPaintCell(gx, gy, e.shiftKey || toolMode === 'ignite');
    }
  };

  const windRad = (windDir * Math.PI) / 180;
  const arrowScale = 0.6 + (windSpeed / 60) * 0.9;

  return (
    <group
      onPointerUp={() => {
        paintingRef.current = false;
        onPaintingChange(false);
      }}
    >
      {/* Terrain Base Slab */}
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <boxGeometry args={[30.4, 0.7, 20.4]} />
        <meshStandardMaterial color="#0b111c" roughness={0.95} />
      </mesh>

      {/* Displaced Scientific Terrain Mesh */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        castShadow
        onPointerMove={(e) => {
          const { gx, gy } = worldToCell(e.point.x, e.point.z);
          onHoverCell({ x: gx, y: gy });
          if (paintingRef.current) handlePointer(e, false);
        }}
        onPointerDown={(e) => handlePointer(e, true)}
        onPointerLeave={() => {
          onHoverCell(null);
          paintingRef.current = false;
          onPaintingChange(false);
        }}
      >
        <planeGeometry ref={terrainGeoRef} args={[29, 19, COLS - 1, ROWS - 1]} />
        <meshStandardMaterial vertexColors roughness={0.86} metalness={0.05} />
      </mesh>

      {/* Instanced Conifer Vegetation */}
      <instancedMesh ref={treeMeshRef} args={[undefined, undefined, 600]} castShadow receiveShadow>
        <coneGeometry args={[0.32, 0.88, 6]} />
        <meshStandardMaterial color="#1f6f4a" roughness={0.8} />
      </instancedMesh>

      {/* Instanced Animated Fire Plumes */}
      <instancedMesh ref={flameMeshRef} args={[undefined, undefined, 600]}>
        <coneGeometry args={[0.38, 1.15, 7]} />
        <meshStandardMaterial
          color="#fb923c"
          emissive="#ff5a1f"
          emissiveIntensity={2.8}
          transparent
          opacity={0.9}
        />
      </instancedMesh>

      {/* Affected-Area Boundary Contour Nodes */}
      {boundary.map(([bx, by]) => {
        const idx = by * COLS + bx;
        const { wx, wy, wz } = cellToWorld(bx, by, elevation[idx] ?? 0.3);
        return (
          <mesh key={`${bx}-${by}`} position={[wx, wy + 0.08, wz]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.34, 0.45, 4]} />
            <meshBasicMaterial color="#fb7185" transparent opacity={0.7} />
          </mesh>
        );
      })}

      {/* Hover Cell Cursor */}
      {hoverCell && (
        <mesh
          position={[
            hoverCell.x - (COLS - 1) / 2,
            (elevation[hoverCell.y * COLS + hoverCell.x] ?? 0.3) * 3.0 + 0.14,
            hoverCell.y - (ROWS - 1) / 2,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.38, 0.5, 4]} />
          <meshBasicMaterial color={toolMode === 'ignite' ? '#fb7185' : '#22d3ee'} />
        </mesh>
      )}

      {/* 3D Wind Vector Compass Overlay */}
      <group position={[11.8, 5.2, -7.2]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.45, 1.6, 36]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
        <group rotation={[0, -windRad, 0]} scale={[1, 1, arrowScale]}>
          <mesh position={[0, 0, -0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 1.5, 10]} />
            <meshStandardMaterial color="#38bdf8" emissive="#22d3ee" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[0, 0, -1.35]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.24, 0.48, 12]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.0} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
