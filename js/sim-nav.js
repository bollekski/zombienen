// Wegfindung um Hindernisse herum.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, clamp } = parts.core;
  const { lineClear } = parts.terrain;

  function navGrid(world, clearance) {
    const size = C.navCell;
    const cols = Math.ceil(world.width / size);
    const rows = Math.ceil(world.height / size);
    const blocked = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const x = (cx + 0.5) * size;
        const y = (cy + 0.5) * size;
        const free = x < world.width && y < world.height && world.obstacles.every(
          (o) => !o.solid || Math.hypot(o.x - x, o.y - y) >= o.r + clearance);
        blocked[cy * cols + cx] = free ? 0 : 1;
      }
    }
    return { size, cols, rows, blocked, fields: new Map() };
  }

  function buildNav(world) {
    world.nav = navGrid(world, C.navClearance);
    world.wideNav = null;
  }

  // Endgegner passen nicht durch jede Lücke und suchen ihren Weg auf einem eigenen Raster.
  function navFor(world, e) {
    if (e.r < C.wideClearance * 0.75) return world.nav;
    world.wideNav ??= navGrid(world, C.wideClearance);
    return world.wideNav;
  }

  function freeCell(nav, x, y) {
    const cx = clamp(Math.floor(x / nav.size), 0, nav.cols - 1);
    const cy = clamp(Math.floor(y / nav.size), 0, nav.rows - 1);
    for (let ring = 0; ring < 6; ring++) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= nav.cols || ny >= nav.rows || nav.blocked[ny * nav.cols + nx]) continue;
          const d = Math.hypot((nx + 0.5) * nav.size - x, (ny + 0.5) * nav.size - y);
          if (d < bestD) {
            bestD = d;
            best = ny * nav.cols + nx;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  function neighbors(nav, cell, visit) {
    const cx = cell % nav.cols;
    const cy = (cell - cx) / nav.cols;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= nav.cols || ny >= nav.rows) continue;
        if (nav.blocked[ny * nav.cols + nx]) continue;
        // Keine Diagonale durch eine Ecke.
        if (dx && dy && (nav.blocked[cy * nav.cols + nx] || nav.blocked[ny * nav.cols + cx])) continue;
        visit(ny * nav.cols + nx);
      }
    }
  }

  // Entfernung jeder Zelle zum Ziel (Flutfüllung); -1 heißt unerreichbar.
  function distanceField(world, x, y, nav = world.nav) {
    const goal = freeCell(nav, x, y);
    let field = nav.fields.get(goal);
    if (field) return field;
    field = new Int32Array(nav.cols * nav.rows).fill(-1);
    if (goal >= 0) {
      field[goal] = 0;
      const queue = [goal];
      for (let i = 0; i < queue.length; i++) {
        neighbors(nav, queue[i], (next) => {
          if (field[next] >= 0) return;
          field[next] = field[queue[i]] + 1;
          queue.push(next);
        });
      }
    }
    if (nav.fields.size > 48) nav.fields.delete(nav.fields.keys().next().value);
    nav.fields.set(goal, field);
    return field;
  }

  // Einheitsvektor, mit dem ein Wesen von `from` um Hindernisse herum zu `to` gelangt.
  function steer(world, from, to) {
    let target = to;
    if (!lineClear(world, from, to, from.r)) {
      const nav = navFor(world, from);
      const field = distanceField(world, to.x, to.y, nav);
      let cell = freeCell(nav, from.x, from.y);
      for (let hop = 0; hop < 5 && cell >= 0 && field[cell] > 0; hop++) {
        let next = cell;
        neighbors(nav, cell, (n) => {
          if (field[n] >= 0 && field[n] < field[next]) next = n;
        });
        const point = { x: (next % nav.cols + 0.5) * nav.size, y: (Math.floor(next / nav.cols) + 0.5) * nav.size };
        if (hop > 0 && !lineClear(world, from, point, from.r)) break;
        target = point;
        cell = next;
      }
    }
    const d = dist(from, target);
    return d > 0.001 ? { x: (target.x - from.x) / d, y: (target.y - from.y) / d } : { x: 0, y: 0 };
  }

  parts.nav = { steer, buildNav, distanceField };
})();
