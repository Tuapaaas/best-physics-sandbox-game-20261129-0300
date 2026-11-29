// Toppleworks — custom 2D physics engine (no libraries).
// Bodies are circles and boxes. Semi-implicit Euler integration, impulse
// solver with positional correction, SAT for box-box, closest-point for
// circle-box, and breakable distance joints.
'use strict';

(function (global) {
  const TAU = Math.PI * 2;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // ---------------------------------------------------------------- bodies

  let nextId = 1;

  function makeBody(opts) {
    const b = {
      id: nextId++,
      shape: opts.shape,            // 'circle' | 'box'
      x: opts.x || 0, y: opts.y || 0,
      vx: opts.vx || 0, vy: opts.vy || 0,
      angle: opts.angle || 0, angVel: opts.angVel || 0,
      r: opts.r || 0,               // circle radius
      w: opts.w || 0, h: opts.h || 0, // box half extents stored as full w/h
      hw: (opts.w || 0) / 2, hh: (opts.h || 0) / 2,
      density: opts.density || 1,
      restitution: opts.restitution != null ? opts.restitution : 0.15,
      friction: opts.friction != null ? opts.friction : 0.45,
      isStatic: !!opts.isStatic,
      material: opts.material || 'wood',
      color: opts.color || '#b07a3a',
      // gameplay tags
      isTarget: !!opts.isTarget,    // a red target block to knock off
      isEgg: !!opts.isEgg,          // fragile golden egg
      isBomb: !!opts.isBomb,        // explodes on hard impact / after fuse
      isWheel: !!opts.isWheel,
      health: opts.health != null ? opts.health : Infinity,
      maxHealth: opts.health != null ? opts.health : Infinity,
      broken: false,
      dead: false,
      fuse: opts.fuse != null ? opts.fuse : -1, // bomb countdown seconds, -1 = none
      onGround: false,
      sleep: 0,
    };
    if (b.shape === 'circle') {
      b.mass = b.density * Math.PI * b.r * b.r / 1000;
      b.inertia = 0.5 * b.mass * b.r * b.r;
    } else {
      b.mass = b.density * b.w * b.h / 1000;
      b.inertia = b.mass * (b.w * b.w + b.h * b.h) / 12;
    }
    if (b.isStatic) { b.mass = Infinity; b.inertia = Infinity; }
    b.invMass = b.mass === Infinity ? 0 : 1 / b.mass;
    b.invInertia = b.inertia === Infinity ? 0 : 1 / b.inertia;
    return b;
  }

  function boxVerts(b) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const hw = b.hw, hh = b.hh;
    const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    return pts.map(function (p) {
      return { x: b.x + p[0] * c - p[1] * s, y: b.y + p[0] * s + p[1] * c };
    });
  }

  function boxAxes(b) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    return [{ x: c, y: s }, { x: -s, y: c }];
  }

  // ---------------------------------------------------------------- joints

  function makeJoint(a, b, ax, ay, bx, by, breakForce) {
    return {
      a: a, b: b,
      ax: ax, ay: ay,   // local anchor on a
      bx: bx, by: by,   // local anchor on b
      rest: 0,
      breakForce: breakForce || 900,
      broken: false,
    };
  }

  function jointWorld(j, which) {
    const body = which === 'a' ? j.a : j.b;
    const lx = which === 'a' ? j.ax : j.bx;
    const ly = which === 'a' ? j.ay : j.by;
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
  }

  // ---------------------------------------------------------------- world

  function createWorld(opts) {
    const w = {
      gravity: opts && opts.gravity != null ? opts.gravity : 980,
      gravityOn: true,
      bodies: [],
      joints: [],
      contacts: [],   // filled each step for rendering / sound
      time: 0,
    };
    return w;
  }

  function addBody(world, body) { world.bodies.push(body); return body; }
  function removeBody(world, body) {
    const i = world.bodies.indexOf(body);
    if (i >= 0) world.bodies.splice(i, 1);
    world.joints = world.joints.filter(function (j) { return j.a !== body && j.b !== body; });
  }
  function addJoint(world, joint) {
    const pa = jointWorld(joint, 'a'), pb = jointWorld(joint, 'b');
    joint.rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    world.joints.push(joint);
    return joint;
  }

  // ------------------------------------------------------------ collisions

  function collideCircleCircle(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy;
    const rSum = a.r + b.r;
    if (d2 >= rSum * rSum || d2 === 0) return null;
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    return { nx: nx, ny: ny, depth: rSum - d, px: a.x + nx * a.r, py: a.y + ny * a.r };
  }

  function closestOnBox(b, px, py) {
    const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
    const dx = px - b.x, dy = py - b.y;
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    const cx = clamp(lx, -b.hw, b.hw), cy = clamp(ly, -b.hh, b.hh);
    const cc = Math.cos(b.angle), ss = Math.sin(b.angle);
    return { x: b.x + cx * cc - cy * ss, y: b.y + cx * ss + cy * cc, lx: lx, ly: ly, inside: lx >= -b.hw && lx <= b.hw && ly >= -b.hh && ly <= b.hh };
  }

  function collideCircleBox(circle, box) {
    const q = closestOnBox(box, circle.x, circle.y);
    let dx = circle.x - q.x, dy = circle.y - q.y;
    let d2 = dx * dx + dy * dy;
    if (q.inside) {
      // Circle centre inside the box: push out along the smallest penetration axis.
      const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
      const lx = (circle.x - box.x) * c - (circle.y - box.y) * s;
      const ly = (circle.x - box.x) * s + (circle.y - box.y) * c;
      const px = box.hw - Math.abs(lx), py = box.hh - Math.abs(ly);
      let nx, ny;
      if (px < py) { nx = lx >= 0 ? Math.cos(box.angle) : -Math.cos(box.angle); ny = lx >= 0 ? Math.sin(box.angle) : -Math.sin(box.angle); }
      else { nx = ly >= 0 ? -Math.sin(box.angle) : Math.sin(box.angle); ny = ly >= 0 ? Math.cos(box.angle) : -Math.cos(box.angle); }
      const depth = Math.min(px, py) + circle.r;
      return { nx: nx, ny: ny, depth: depth, px: circle.x, py: circle.y };
    }
    if (d2 >= circle.r * circle.r || d2 === 0) return null;
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, depth: circle.r - d, px: q.x, py: q.y };
  }

  function projectVerts(verts, ax, ay) {
    let mn = Infinity, mx = -Infinity;
    for (const v of verts) {
      const d = v.x * ax + v.y * ay;
      if (d < mn) mn = d;
      if (d > mx) mx = d;
    }
    return { min: mn, max: mx };
  }

  function collideBoxBox(a, b) {
    const va = boxVerts(a), vb = boxVerts(b);
    const axes = boxAxes(a).concat(boxAxes(b));
    let minOverlap = Infinity, bestAxis = null;
    for (const ax of axes) {
      const pa = projectVerts(va, ax.x, ax.y);
      const pb = projectVerts(vb, ax.x, ax.y);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) { minOverlap = overlap; bestAxis = ax; }
    }
    // Normal points from a to b.
    let nx = bestAxis.x, ny = bestAxis.y;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
    // Contact point: average of the deepest vertices of b inside a and vice versa.
    let px = 0, py = 0, n = 0;
    function insideBox(verts, body) {
      const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
      const out = [];
      for (const v of verts) {
        const lx = (v.x - body.x) * c - (v.y - body.y) * s;
        const ly = (v.x - body.x) * s + (v.y - body.y) * c;
        if (Math.abs(lx) <= body.hw && Math.abs(ly) <= body.hh) out.push(v);
      }
      return out;
    }
    const deep = insideBox(vb, a).concat(insideBox(va, b));
    if (deep.length > 0) {
      for (const v of deep) { px += v.x; py += v.y; n++; }
      px /= n; py /= n;
    } else {
      px = (a.x + b.x) / 2; py = (a.y + b.y) / 2;
    }
    return { nx: nx, ny: ny, depth: minOverlap, px: px, py: py };
  }

  function collide(a, b) {
    if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
    if (a.shape === 'circle' && b.shape === 'box') {
      const c = collideCircleBox(a, b);
      if (!c) return null;
      return { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py };
    }
    if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
    return collideBoxBox(a, b);
  }

  // ------------------------------------------------------------ solver

  function applyImpulse(a, b, c) {
    const rx1 = c.px - a.x, ry1 = c.py - a.y;
    const rx2 = c.px - b.x, ry2 = c.py - b.y;
    const vax = a.vx - a.angVel * ry1, vay = a.vy + a.angVel * rx1;
    const vbx = b.vx - b.angVel * ry2, vby = b.vy + b.angVel * rx2;
    let rvx = vbx - vax, rvy = vby - vay;
    const vn = rvx * c.nx + rvy * c.ny;
    if (vn > 0) return 0;
    const e = Math.min(a.restitution, b.restitution);
    const rn1 = rx1 * c.ny - ry1 * c.nx, rn2 = rx2 * c.ny - ry2 * c.nx;
    let kn = a.invMass + b.invMass + rn1 * rn1 * a.invInertia + rn2 * rn2 * b.invInertia;
    if (kn === 0) return 0;
    let jn = -(1 + e) * vn / kn;
    jn = Math.max(jn, 0);
    const ix = jn * c.nx, iy = jn * c.ny;
    a.vx -= ix * a.invMass; a.vy -= iy * a.invMass;
    a.angVel -= a.invInertia * (rx1 * iy - ry1 * ix);
    b.vx += ix * b.invMass; b.vy += iy * b.invMass;
    b.angVel += b.invInertia * (rx2 * iy - ry2 * ix);
    // Friction (tangent impulse, Coulomb).
    const tx = -c.ny, ty = c.nx;
    const vax2 = a.vx - a.angVel * ry1, vay2 = a.vy + a.angVel * rx1;
    const vbx2 = b.vx - b.angVel * ry2, vby2 = b.vy + b.angVel * rx2;
    const vt = (vbx2 - vax2) * tx + (vby2 - vay2) * ty;
    const rt1 = rx1 * ty - ry1 * tx, rt2 = rx2 * ty - ry2 * tx;
    let kt = a.invMass + b.invMass + rt1 * rt1 * a.invInertia + rt2 * rt2 * b.invInertia;
    if (kt === 0) return jn;
    let jt = -vt / kt;
    const mu = Math.sqrt(a.friction * b.friction);
    jt = clamp(jt, -jn * mu, jn * mu);
    const jtx = jt * tx, jty = jt * ty;
    a.vx -= jtx * a.invMass; a.vy -= jty * a.invMass;
    a.angVel -= a.invInertia * (rx1 * jty - ry1 * jtx);
    b.vx += jtx * b.invMass; b.vy += jty * b.invMass;
    b.angVel += b.invInertia * (rx2 * jty - ry2 * jtx);
    return jn;
  }

  function positionalCorrect(a, b, c) {
    const percent = 0.6, slop = 0.5;
    const corr = Math.max(c.depth - slop, 0) / (a.invMass + b.invMass) * percent;
    if (corr === 0 || (a.invMass + b.invMass) === 0) return;
    a.x -= c.nx * corr * a.invMass; a.y -= c.ny * corr * a.invMass;
    b.x += c.nx * corr * b.invMass; b.y += c.ny * corr * b.invMass;
  }

  function solveJoints(world) {
    for (const j of world.joints) {
      if (j.broken) continue;
      const pa = jointWorld(j, 'a'), pb = jointWorld(j, 'b');
      let dx = pb.x - pa.x, dy = pb.y - pa.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const stretch = d - j.rest;
      // Break under stress: strain beyond a small slack, or a hard pull.
      const strain = Math.abs(stretch);
      if (strain > 26 || (strain > 14 && Math.abs(j.a.vx - j.b.vx) + Math.abs(j.a.vy - j.b.vy) > 700)) {
        j.broken = true;
        world.jointBreaks = world.jointBreaks || [];
        world.jointBreaks.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
        continue;
      }
      dx /= d; dy /= d;
      const invSum = j.a.invMass + j.b.invMass;
      if (invSum === 0) continue;
      const corr = stretch * 0.5;
      j.a.x += dx * corr * (j.a.invMass / invSum) * 2 * 0.5;
      j.a.y += dy * corr * (j.a.invMass / invSum) * 2 * 0.5;
      j.b.x -= dx * corr * (j.b.invMass / invSum) * 2 * 0.5;
      j.b.y -= dy * corr * (j.b.invMass / invSum) * 2 * 0.5;
      // Damp relative velocity along the joint.
      const rvx = j.b.vx - j.a.vx, rvy = j.b.vy - j.a.vy;
      const vn = rvx * dx + rvy * dy;
      const imp = vn / invSum * 0.2;
      j.a.vx += dx * imp * j.a.invMass; j.a.vy += dy * imp * j.a.invMass;
      j.b.vx -= dx * imp * j.b.invMass; j.b.vy -= dy * imp * j.b.invMass;
    }
    world.joints = world.joints.filter(function (j) { return !j.broken; });
  }

  function step(world, dt, onImpact) {
    world.contacts = [];
    world.jointBreaks = [];
    const g = world.gravityOn ? world.gravity : 0;
    for (const b of world.bodies) {
      if (b.isStatic || b.dead) continue;
      b.vy += g * dt;
      // Mild air drag + angular damping so stacks settle.
      b.vx *= (1 - 0.02 * dt * 60 / 60); b.vy *= 1;
      b.angVel *= Math.pow(0.995, dt * 60);
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.angle += b.angVel * dt;
      if (b.fuse > 0) b.fuse -= dt;
    }
    const bodies = world.bodies;
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.dead) continue;
        for (let k = i + 1; k < bodies.length; k++) {
          const b = bodies[k];
          if (b.dead) continue;
          if (a.isStatic && b.isStatic) continue;
          // Broad phase: bounding circles.
          const ra = a.shape === 'circle' ? a.r : Math.hypot(a.hw, a.hh);
          const rb = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
          const dx = b.x - a.x, dy = b.y - a.y;
          if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
          const c = collide(a, b);
          if (!c) continue;
          if (iter === 0) {
            world.contacts.push({ a: a, b: b, x: c.px, y: c.py, nx: c.nx, ny: c.ny, depth: c.depth });
            const impact = Math.abs((b.vx - a.vx) * c.nx + (b.vy - a.vy) * c.ny);
            if (impact > 90 && onImpact) onImpact(a, b, c, impact);
          }
          const jn = applyImpulse(a, b, c);
          if (iter === 0) positionalCorrect(a, b, c);
          void jn;
        }
      }
      solveJoints(world);
    }
    // Resting contact flag (for the egg / targets).
    for (const b of bodies) {
      b.onGround = false;
      for (const c of world.contacts) {
        if ((c.a === b || c.b === b) && c.ny < -0.5) { b.onGround = true; break; }
      }
    }
    world.time += dt;
  }

  global.TopplePhysics = {
    TAU: TAU, clamp: clamp,
    makeBody: makeBody, makeJoint: makeJoint,
    createWorld: createWorld, addBody: addBody, removeBody: removeBody, addJoint: addJoint,
    boxVerts: boxVerts, step: step,
  };
})(typeof window !== 'undefined' ? window : globalThis);
