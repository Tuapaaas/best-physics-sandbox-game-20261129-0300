// Toppleworks — canvas renderer: materials with texture, impact particles,
// force flashes, HUD banners. Draws only what the world holds.
'use strict';

(function (global) {
  const P = global.TopplePhysics;
  const W = global.ToppleWorld;

  function makeParticles() {
    return { list: [], flashes: [] };
  }

  function burst(fx, x, y, n, color, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (speed || 160) * (0.4 + Math.random() * 0.8);
      fx.list.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        life: 0.5 + Math.random() * 0.5, max: 1, size: 2 + Math.random() * 4, color: color,
      });
    }
  }

  function flash(fx, x, y, strength) {
    fx.flashes.push({ x: x, y: y, r: 6 + strength * 0.05, life: 0.25, max: 0.25 });
  }

  function updateFx(fx, dt) {
    for (const p of fx.list) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt;
    }
    fx.list = fx.list.filter(function (p) { return p.life > 0; });
    for (const f of fx.flashes) f.life -= dt;
    fx.flashes = fx.flashes.filter(function (f) { return f.life > 0; });
  }

  // -- material drawing ----------------------------------------------------

  function woodGrain(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const w = b.w, h = b.h;
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, '#c08a45');
    grad.addColorStop(0.5, '#b07a3a');
    grad.addColorStop(1, '#8a5c28');
    ctx.fillStyle = grad;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    // Grain lines.
    ctx.strokeStyle = 'rgba(90,55,20,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      const yy = i * h / 4;
      ctx.moveTo(-w / 2 + 4, yy);
      ctx.bezierCurveTo(-w / 6, yy + 3, w / 6, yy - 3, w / 2 - 4, yy);
    }
    ctx.stroke();
    // End caps + nails.
    ctx.fillStyle = '#7d5424';
    ctx.fillRect(-w / 2, -h / 2, 4, h);
    ctx.fillRect(w / 2 - 4, -h / 2, 4, h);
    ctx.fillStyle = '#5d3d18';
    ctx.beginPath();
    ctx.arc(-w / 2 + 9, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(w / 2 - 9, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function metalBody(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const grad = ctx.createLinearGradient(-b.r, -b.r, b.r, b.r);
    grad.addColorStop(0, '#c3cfdb');
    grad.addColorStop(0.5, '#8d9aa8');
    grad.addColorStop(1, '#5d6b7a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    // Hub + spokes.
    ctx.strokeStyle = '#4a5563';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (b.r - 3), Math.sin(a) * (b.r - 3));
    }
    ctx.stroke();
    ctx.fillStyle = '#33404d';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBody(ctx, b) {
    ctx.save();
    if (b.shape === 'circle') {
      if (b.material === 'metal' || b.isWheel) { metalBody(ctx, b); ctx.restore(); return; }
      const grad = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.15, b.x, b.y, b.r);
      if (b.material === 'rubber') {
        grad.addColorStop(0, '#e8705f'); grad.addColorStop(1, '#8f2f26');
      } else if (b.material === 'bomb') {
        grad.addColorStop(0, '#4a4a55'); grad.addColorStop(1, '#111116');
      } else if (b.material === 'gold') {
        grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(1, '#c89a2a');
      } else {
        grad.addColorStop(0, '#d89a55'); grad.addColorStop(1, '#7d5424');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (b.isBomb) {
        // Fuse + spark.
        ctx.strokeStyle = '#8a6d3b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - b.r);
        ctx.quadraticCurveTo(b.x + 8, b.y - b.r - 10, b.x + 14, b.y - b.r - 6);
        ctx.stroke();
        const s = 3 + Math.random() * 3;
        ctx.fillStyle = '#ffb703';
        ctx.beginPath();
        ctx.arc(b.x + 14, b.y - b.r - 6, s, 0, Math.PI * 2);
        ctx.fill();
        if (b.fuse > 0 && b.fuse < 4) {
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(Math.ceil(b.fuse), b.x, b.y + 5);
        }
      }
      if (b.isEgg) {
        // Egg highlight + crack when hurt.
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.ellipse(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.22, b.r * 0.32, -0.4, 0, Math.PI * 2);
        ctx.fill();
        if (b.health < b.maxHealth) {
          ctx.strokeStyle = '#7a5a10';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(b.x - 8, b.y - 4);
          ctx.lineTo(b.x - 2, b.y + 2);
          ctx.lineTo(b.x + 4, b.y - 3);
          ctx.stroke();
        }
      }
      if (b.material === 'rubber') {
        // Tread arc so spin is visible.
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r - 6, b.angle, b.angle + 1.2);
        ctx.stroke();
      }
    } else {
      // Box.
      if (b.material === 'wood') { woodGrain(ctx, b); ctx.restore(); return; }
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      const w = b.w, h = b.h;
      let fill = b.color;
      if (b.material === 'stone') fill = '#8a827a';
      if (b.isTarget) fill = '#e23b3b';
      const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      grad.addColorStop(0, fill);
      grad.addColorStop(1, W.MATERIALS[b.material] ? W.MATERIALS[b.material].dark : '#555');
      ctx.fillStyle = grad;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (b.isTarget) {
        // Star on the target block.
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 26px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 1);
        ctx.textBaseline = 'alphabetic';
      }
      if (b.material === 'stone') {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(-w / 2 + 10 + i * 30, -h / 2 + 8, 14, 6);
        }
      }
    }
    ctx.restore();
  }

  // -- scene ----------------------------------------------------------------

  function drawScene(ctx, world, fx, state) {
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, 800);
    sky.addColorStop(0, '#8ec9ee');
    sky.addColorStop(0.55, '#cfe8f7');
    sky.addColorStop(1, '#f7e8c8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 800);
    // Sun + clouds.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(1120, 90, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const clouds = [[180, 90], [520, 60], [860, 140]];
    for (const c of clouds) {
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], 70, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(c[0] + 40, c[1] + 6, 50, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#a8c98a';
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.quadraticCurveTo(320, 600, 640, 700);
    ctx.quadraticCurveTo(960, 780, 1280, 660);
    ctx.lineTo(1280, 720);
    ctx.closePath();
    ctx.fill();
    // Ground slab.
    ctx.fillStyle = '#7a6a52';
    ctx.fillRect(0, 720, 1280, 80);
    ctx.fillStyle = '#5d5240';
    ctx.fillRect(0, 720, 1280, 6);
    // Height goal line.
    ctx.strokeStyle = 'rgba(226,59,59,0.7)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 300); ctx.lineTo(1280, 300); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(226,59,59,0.85)';
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('HEIGHT LINE — build above it for bonus points', 14, 292);

    // Joints as wooden pegs.
    ctx.strokeStyle = '#5d3d18';
    ctx.lineWidth = 4;
    for (const j of world.joints) {
      // Recompute anchors from the joint's local coords.
      const a = j.a, b = j.b;
      const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
      const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
      const ax = a.x + j.ax * ca - j.ay * sa, ay = a.y + j.ax * sa + j.ay * ca;
      const bx = b.x + j.bx * cb - j.by * sb, by = b.y + j.bx * sb + j.by * cb;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#3d2710';
      ctx.beginPath(); ctx.arc((ax + bx) / 2, (ay + by) / 2, 4, 0, Math.PI * 2); ctx.fill();
    }

    // Bodies, static ground first (drawn in world order is fine).
    for (const b of world.bodies) {
      if (b.dead) continue;
      if (b.isStatic && b.shape === 'box' && b.w > 600) continue; // ground slab already painted
      drawBody(ctx, b);
    }

    // Particles + flashes.
    for (const p of fx.list) {
      ctx.globalAlpha = Math.max(p.life / p.max, 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const f of fx.flashes) {
      const a = Math.max(f.life / f.max, 0);
      ctx.strokeStyle = 'rgba(255,220,80,' + a.toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Ghost preview of the part about to be placed.
    if (state && state.ghost) {
      const g = state.ghost;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      if (g.shape === 'circle') {
        ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.translate(g.x, g.y); ctx.rotate(g.angle || 0);
        ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
        ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      }
      ctx.restore();
    }
  }

  global.ToppleRender = {
    makeParticles: makeParticles, burst: burst, flash: flash,
    updateFx: updateFx, drawScene: drawScene, drawBody: drawBody,
  };
})(typeof window !== 'undefined' ? window : globalThis);
