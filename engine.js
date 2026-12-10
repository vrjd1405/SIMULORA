export const defaults = {
  traffic: { density: 55, speed: 55, lanes: 2, signal: 25, optimized: false },
  fire: { wind: 20, direction: 90, temp: 32, humidity: 35, vegetation: 70 },
  water: { rain: 3, temp: 30, irrigation: 'drip', crop: 'maize' },
};

function terrainHeight(i) {
  const x = (i % 30) / 29;
  const y = Math.floor(i / 30) / 19;
  const ridge = Math.sin(x * Math.PI * 2.1 + 0.4) * Math.cos(y * Math.PI * 1.7 - 0.3);
  const hill = Math.sin((x + y) * Math.PI * 3.1) * 0.35;
  return +((ridge * 0.5 + hill + 0.85) * 0.5).toFixed(4);
}

export function create(type, p) {
  const grid = Array.from({ length: 600 }, (_, i) => {
    if (type === 'fire') return i === 310 ? 2 : 1;
    return 45 + (i % 7);
  });

  return {
    type,
    p: { ...p },
    t: 0,
    seed: 12345,
    nextCarId: 1,
    cars: [],
    passed: 0,
    wait: 0,
    arrived: 0,
    phase: 0,
    grid,
    elevation: type === 'fire' ? Array.from({ length: 600 }, (_, i) => terrainHeight(i)) : [],
    used: 0,
    irrigating: false,
    history: [],
  };
}

function rand(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}

export function activeSignalPhase(s) {
  const p = s.p;
  if (p.optimized) return s.phase ?? 0;
  return Math.floor(s.t / Math.max(1, p.signal)) % 2;
}

export function approachCongestion(s) {
  if (s.type !== 'traffic') return [0, 0, 0, 0];
  const cap = Math.max(1, s.p.lanes * 6);
  const counts = [0, 0, 0, 0];
  for (const c of s.cars) {
    if (c.w > 0 && c.x < 0.5) counts[c.d]++;
  }
  return counts.map((n) => Math.min(1, n / cap));
}

export function step(s) {
  s.t++;
  const p = s.p;

  if (s.type === 'traffic') {
    for (let d = 0; d < 4; d++) {
      if (rand(s) < p.density / 180 && !s.cars.some((c) => c.d === d && c.x < 0.08)) {
        s.cars.push({ id: s.nextCarId++, d, x: 0, l: Math.floor(rand(s) * p.lanes), w: 0 });
        s.arrived++;
      }
    }

    let phase = Math.floor(s.t / Math.max(1, p.signal)) % 2;
    if (p.optimized) {
      const a = s.cars.filter((c) => c.x < 0.5 && c.d % 2 === 0).length;
      const b = s.cars.filter((c) => c.x < 0.5 && c.d % 2 === 1).length;
      if (s.t % Math.max(1, p.signal) === 0) s.phase = a >= b ? 0 : 1;
      phase = s.phase ?? phase;
    } else {
      s.phase = phase;
    }

    for (const c of s.cars) {
      const v = p.speed / 2300;
      const blocked = s.cars.some(
        (o) => o !== c && o.d === c.d && o.l === c.l && o.x > c.x && o.x - c.x < 0.065
      );
      if (blocked || (c.x >= 0.39 && c.x < 0.46 && c.d % 2 !== phase)) {
        c.w++;
        s.wait++;
      } else {
        c.x += v;
      }
    }

    s.cars = s.cars.filter((c) => {
      if (c.x >= 1) {
        s.passed++;
        return false;
      }
      return true;
    });
  } else if (s.type === 'fire') {
    const g = s.grid.slice();
    for (let i = 0; i < 600; i++) {
      if (g[i] === 2) {
        if (rand(s) < 0.24) s.grid[i] = 3;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const x = (i % 30) + dx;
          const y = Math.floor(i / 30) + dy;
          const j = y * 30 + x;
          if (x < 0 || x >= 30 || y < 0 || y >= 20 || g[j] !== 1) continue;
          const a = (p.direction * Math.PI) / 180;
          const factor = 1 + (dx * Math.sin(a) - dy * Math.cos(a)) * (p.wind / 60);
          const chance = 0.13 * (p.vegetation / 100) * (1 - p.humidity / 110) * (p.temp / 25) * factor;
          if (rand(s) < chance) s.grid[j] = 2;
        }
      }
    }
  } else {
    const efficiency = { drip: 0.9, sprinkler: 0.72, flood: 0.45 }[p.irrigation];
    const demand = { maize: 1.1, rice: 1.6, wheat: 0.8 }[p.crop];
    const avg = s.grid.reduce((a, v) => a + v, 0) / 600;
    const applied = avg < 55 ? 2 : 0;
    s.irrigating = applied > 0;
    s.used += (applied * 600) / efficiency;
    s.grid = s.grid.map((v) =>
      Math.max(0, Math.min(100, v + p.rain * 0.12 + applied - (p.temp / 30) * demand - (rand(s) - 0.5) * 0.3))
    );
  }

  if (s.t % 5 === 0) s.history.push({ tick: s.t, ...metrics(s) });
  if (s.history.length > 120) s.history.shift();
  return s;
}

export function metrics(s) {
  const p = s.p;
  if (s.type === 'traffic') {
    return {
      Throughput: s.passed,
      'Mean wait (ticks)': +(s.wait / Math.max(1, s.arrived)).toFixed(1),
      'Congestion (%)': Math.min(
        100,
        Math.round((s.cars.filter((c) => c.w > 0 && c.x < 0.5).length / Math.max(1, p.lanes * 24)) * 100)
      ),
    };
  }
  if (s.type === 'fire') {
    return {
      'Burned area (cells)': s.grid.filter((x) => x === 3).length,
      'Active fire (cells)': s.grid.filter((x) => x === 2).length,
      'Affected (%)': +(s.grid.filter((x) => x >= 2).length / 6).toFixed(1),
    };
  }
  const m = s.grid.reduce((a, v) => a + v, 0) / 600;
  return {
    'Soil moisture (%)': +m.toFixed(1),
    'Water used (units)': Math.round(s.used),
    'Crop health (%)': Math.round(Math.max(0, 100 - Math.abs(m - 65) * 2)),
  };
}

export function affectedBoundaryCells(s) {
  if (s.type !== 'fire') return [];
  const boundary = [];
  for (let i = 0; i < 600; i++) {
    if (s.grid[i] < 2) continue;
    const x = i % 30;
    const y = Math.floor(i / 30);
    const isEdge =
      x === 0 ||
      x === 29 ||
      y === 0 ||
      y === 19 ||
      s.grid[i - 1] < 2 ||
      s.grid[i + 1] < 2 ||
      s.grid[i - 30] < 2 ||
      s.grid[i + 30] < 2;
    if (isEdge) boundary.push([x, y]);
  }
  return boundary;
}

export function advice(s) {
  const m = metrics(s);
  if (s.type === 'traffic') {
    return `Observed throughput: ${m.Throughput} vehicles; mean waiting: ${m['Mean wait (ticks)']} ticks; network congestion: ${m['Congestion (%)']}%. Compare adaptive signal phasing against fixed timing under identical density and lane counts.`;
  }
  if (s.type === 'fire') {
    return `Educational cellular propagation: ${m['Affected (%)']}% terrain affected (${m['Active fire (cells)']} active, ${m['Burned area (cells)']} burned). Place firebreaks perpendicular to the ${s.p.direction}° wind vector and compare at equal elapsed ticks.`;
  }
  return `Mean soil moisture: ${m['Soil moisture (%)']}%; cumulative water applied: ${m['Water used (units)']} units; crop health: ${m['Crop health (%)']}%. Compare drip (90% efficiency) vs. flood (45%) under matching rainfall and crop demand.`;
}
