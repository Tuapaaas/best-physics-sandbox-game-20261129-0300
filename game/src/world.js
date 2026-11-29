// Toppleworks — world building: levels, structures, spawnable parts.
// All geometry is original; levels are built from the same body factory the
// player uses in the toolbar.
'use strict';

(function (global) {
  const P = global.TopplePhysics;
  const W = 1280, H = 800, GROUND_Y = 720;

  const MATERIALS = {
    wood:   { color: '#b07a3a', dark: '#7d5424', density: 1.0, restitution: 0.1, friction: 0.5 },
    metal:  { color: '#8d9aa8', dark: '#5d6b7a', density: 2.2, restitution: 0.2, friction: 0.35 },
    rubber: { color: '#c94f43', dark: '#8f2f26', density: 0.9, restitution: 0.75, friction: 0.9 },
    stone:  { color: '#9a938a', dark: '#6f6862', density: 2.8, restitution: 0.05, friction: 0.6 },
    target: { color: '#e23b3b', dark: '#8f1d1d', density: 1.0, restitution: 0.2, friction: 0.4 },
    gold:   { color: '#f2c14e', dark: '#a67c1a', density: 1.1, restitution: 0.3, friction: 0.4 },
    bomb:   { color: '#2b2b33', dark: '#111116', density: 1.4, restitution: 0.2, friction: 0.5 },
  };

  function body(world, shape, x, y, opts) {
    opts = opts || {};
    const m = MATERIALS[opts.material || 'wood'] || MATERIALS.wood;
    const b = P.makeBody({
      shape: shape, x: x, y: y,
      vx: opts.vx || 0, vy: opts.vy || 0,
      angle: opts.angle || 0, angVel: opts.angVel || 0,
      r: opts.r || 0, w: opts.w || 0, h: opts.h || 0,
      density: m.density, restitution: m.restitution, friction: m.friction,
      isStatic: !!opts.isStatic, material: opts.material || 'wood',
      color: opts.color || m.color,
      isTarget: !!opts.isTarget, isEgg: !!opts.isEgg, isBomb: !!opts.isBomb,
      isWheel: !!opts.isWheel, health: opts.health, fuse: opts.fuse,
    });
    P.addBody(world, b);
    return b;
  }

  function ground(world) {
    body(world, 'box', W / 2, GROUND_Y + 40, { w: W + 80, h: 80, isStatic: true, material: 'stone', color: '#6f6862' });
    // Two side walls keep parts in play.
    body(world, 'box', -30, H / 2, { w: 60, h: H * 2, isStatic: true, material: 'stone', color: '#6f6862' });
    body(world, 'box', W + 30, H / 2, { w: 60, h: H * 2, isStatic: true, material: 'stone', color: '#6f6862' });
    // Ceiling, far above the view, so lobbed parts come back down.
    body(world, 'box', W / 2, -260, { w: W + 80, h: 60, isStatic: true, material: 'stone', color: '#6f6862' });
  }

  // A pedestal is a stone column from topY down into the ground.
  function pedestal(world, x, topY, w) {
    const h = (GROUND_Y - topY) + 60;
    return body(world, 'box', x, topY + h / 2, { w: w, h: h, isStatic: true, material: 'stone', color: '#8a827a' });
  }

  function targetBlock(world, x, y) {
    return body(world, 'box', x, y, { w: 44, h: 44, material: 'target', isTarget: true, health: 30 });
  }

  // A wooden tower with jointed planks: hit it hard and the joints snap.
  function tower(world, cx, baseY, floors) {
    const planks = [];
    for (let f = 0; f < floors; f++) {
      const y = baseY - 14 - f * 56;
      const left = body(world, 'box', cx - 52, y, { w: 26, h: 56, material: 'wood' });
      const right = body(world, 'box', cx + 52, y, { w: 26, h: 56, material: 'wood' });
      const top = body(world, 'box', cx, y - 34, { w: 150, h: 16, material: 'wood' });
      planks.push(left, right, top);
      // Pin the top plank to both posts with breakable joints.
      P.addJoint(world, P.makeJoint(left, top, 0, -22, -52, 0, 700));
      P.addJoint(world, P.makeJoint(right, top, 0, -22, 52, 0, 700));
      if (f === floors - 1) {
        targetBlock(world, cx - 34, y - 62);
        targetBlock(world, cx + 34, y - 62);
      }
    }
    return planks;
  }

  // A bridge across two pillars, decked with jointed planks.
  function bridge(world, x0, x1, y) {
    pedestal(world, x0, y + 90, 70);
    pedestal(world, x1, y + 90, 70);
    const n = 7;
    const deck = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * (i + 0.5) / n;
      deck.push(body(world, 'box', x, y, { w: (x1 - x0) / n + 4, h: 14, material: 'wood' }));
    }
    for (let i = 0; i < n - 1; i++) {
      P.addJoint(world, P.makeJoint(deck[i], deck[i + 1], deck[i].hw - 2, 0, -deck[i + 1].hw + 2, 0, 520));
    }
    targetBlock(world, (x0 + x1) / 2, y - 40);
    return deck;
  }

  function eggOnPedestal(world, x, topY) {
    pedestal(world, x, topY, 60);
    return body(world, 'circle', x, topY - 26, { r: 24, material: 'gold', isEgg: true, health: 40 });
  }

  // ------------------------------------------------------------ levels

  // Each level: name, goal text, a builder, and how many targets it holds.
  const LEVELS = [
    {
      name: 'Topple the Tower',
      goal: 'Knock ALL red target blocks off their pedestals. Bombs help — but mind the egg!',
      build: function (world) {
        ground(world);
        tower(world, 880, GROUND_Y, 3);
        pedestal(world, 420, GROUND_Y - 120, 70);
        targetBlock(world, 420, GROUND_Y - 160);
        eggOnPedestal(world, 240, GROUND_Y - 60);
      },
    },
    {
      name: 'Bridge Breaker',
      goal: 'Drop the bridge deck — and every red target on it — into the pit below.',
      build: function (world) {
        ground(world);
        // Pit in the middle: two ground slabs with a gap.
        P.removeBody(world, world.bodies[0]);
        body(world, 'box', 280, GROUND_Y + 40, { w: 560, h: 80, isStatic: true, material: 'stone', color: '#6f6862' });
        body(world, 'box', 1000, GROUND_Y + 40, { w: 560, h: 80, isStatic: true, material: 'stone', color: '#6f6862' });
        bridge(world, 560, 980, GROUND_Y - 130);
        tower(world, 1080, GROUND_Y, 2);
        eggOnPedestal(world, 170, GROUND_Y - 60);
      },
    },
    {
      name: 'Guard the Egg',
      goal: 'Bombs are falling! Build a shelter over the golden egg, then knock the targets down.',
      build: function (world) {
        ground(world);
        eggOnPedestal(world, 640, GROUND_Y - 60);
        tower(world, 1020, GROUND_Y, 2);
        pedestal(world, 240, GROUND_Y - 120, 70);
        targetBlock(world, 240, GROUND_Y - 160);
        // A few bombs already rolling in from the sky.
        body(world, 'circle', 560, 120, { r: 20, material: 'bomb', isBomb: true, fuse: 6, vx: 40 });
        body(world, 'circle', 700, 60, { r: 20, material: 'bomb', isBomb: true, fuse: 8, vx: -30 });
      },
    },
  ];

  function buildLevel(world, index) {
    world.bodies.length = 0;
    world.joints.length = 0;
    world.time = 0;
    const level = LEVELS[index % LEVELS.length];
    level.build(world);
    return level;
  }

  // Spawnable parts the toolbar offers (sizes in px).
  const TOOLS = [
    { key: '1', id: 'box',   name: 'Box',   shape: 'box',    w: 52, h: 52, material: 'wood' },
    { key: '2', id: 'ball',  name: 'Ball',  shape: 'circle', r: 26, material: 'rubber' },
    { key: '3', id: 'plank', name: 'Plank', shape: 'box',    w: 120, h: 16, material: 'wood' },
    { key: '4', id: 'wheel', name: 'Wheel', shape: 'circle', r: 30, material: 'metal', isWheel: true },
    { key: '5', id: 'bomb',  name: 'Bomb',  shape: 'circle', r: 20, material: 'bomb', isBomb: true, fuse: 4 },
  ];

  function spawnTool(world, toolId, x, y) {
    const t = TOOLS.find(function (o) { return o.id === toolId; });
    if (!t) return null;
    const opts = { material: t.material, isBomb: !!t.isBomb, isWheel: !!t.isWheel, fuse: t.fuse };
    if (t.shape === 'circle') return body(world, 'circle', x, y, Object.assign({ r: t.r }, opts));
    return body(world, 'box', x, y, Object.assign({ w: t.w, h: t.h }, opts));
  }

  global.ToppleWorld = {
    W: W, H: H, GROUND_Y: GROUND_Y, MATERIALS: MATERIALS,
    body: body, ground: ground, tower: tower, bridge: bridge,
    eggOnPedestal: eggOnPedestal, targetBlock: targetBlock, pedestal: pedestal,
    LEVELS: LEVELS, buildLevel: buildLevel, TOOLS: TOOLS, spawnTool: spawnTool,
  };
})(typeof window !== 'undefined' ? window : globalThis);
