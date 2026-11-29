// Toppleworks — mouse + keyboard input.
// Mouse: move to aim the ghost part, click to place, drag a body to fling it.
// Keys: 1-5 select tool, Space pause, R reset, G gravity, C clear, H help.
'use strict';

(function (global) {
  function createInput(canvas, hooks) {
    const input = {
      mouse: { x: 0, y: 0, down: false },
      dragBody: null,
      dragOffset: { x: 0, y: 0 },
    };

    function toWorld(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    }

    canvas.addEventListener('mousemove', function (e) {
      const p = toWorld(e);
      input.mouse.x = p.x; input.mouse.y = p.y;
      if (hooks.onMove) hooks.onMove(p.x, p.y);
      if (input.dragBody) {
        // Drag the body toward the cursor with a spring.
        const b = input.dragBody;
        const tx = p.x - input.dragOffset.x, ty = p.y - input.dragOffset.y;
        b.vx += (tx - b.x) * 0.12;
        b.vy += (ty - b.y) * 0.12;
        b.vx *= 0.82; b.vy *= 0.82;
      }
    });

    canvas.addEventListener('mousedown', function (e) {
      const p = toWorld(e);
      input.mouse.down = true;
      input.mouse.x = p.x; input.mouse.y = p.y;
      if (hooks.onDown) hooks.onDown(p.x, p.y, e);
    });

    window.addEventListener('mouseup', function () {
      input.mouse.down = false;
      if (input.dragBody) {
        input.dragBody = null;
        if (hooks.onDragEnd) hooks.onDragEnd();
      }
    });

    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '5') { if (hooks.onTool) hooks.onTool(parseInt(k, 10) - 1); return; }
      if (k === ' ') { e.preventDefault(); if (hooks.onPause) hooks.onPause(); return; }
      if (k === 'r') { if (hooks.onReset) hooks.onReset(); return; }
      if (k === 'g') { if (hooks.onGravity) hooks.onGravity(); return; }
      if (k === 'c') { if (hooks.onClear) hooks.onClear(); return; }
      if (k === 'h') { if (hooks.onHelp) hooks.onHelp(); return; }
      if (k === 'n') { if (hooks.onNextLevel) hooks.onNextLevel(); return; }
      if (k === 'escape') { if (hooks.onEscape) hooks.onEscape(); return; }
    });

    return input;
  }

  // Pick the topmost non-static body under a point (circles + boxes).
  function pickBody(world, x, y) {
    const P = global.TopplePhysics;
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.isStatic || b.dead) continue;
      if (b.shape === 'circle') {
        const dx = x - b.x, dy = y - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) return b;
      } else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const lx = (x - b.x) * c - (y - b.y) * s;
        const ly = (x - b.x) * s + (y - b.y) * c;
        if (Math.abs(lx) <= b.hw && Math.abs(ly) <= b.hh) return b;
      }
    }
    return null;
  }

  global.ToppleInput = { createInput: createInput, pickBody: pickBody };
})(typeof window !== 'undefined' ? window : globalThis);
