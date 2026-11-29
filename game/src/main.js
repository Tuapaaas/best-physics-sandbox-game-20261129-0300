// Toppleworks — game loop, toolbar UI, scoring and goals.
// Goal: knock every red ★ target off its pedestal. Protect the golden egg:
// if it cracks, the level is lost. Bombs explode on hard impact or when
// their fuse runs out, and can smash joints and structures apart.
'use strict';

(function () {
  const P = window.TopplePhysics;
  const W = window.ToppleWorld;
  const R = window.ToppleRender;
  const I = window.ToppleInput;
  const A = window.ToppleAudio;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const scene = params.get('scene') || '';

  const audio = A.createAudio();
  const fx = R.makeParticles();
  const world = P.createWorld({ gravity: 980 });

  const state = {
    levelIndex: 0,
    level: null,
    score: 0,
    targetsLeft: 0,
    targetsTotal: 0,
    toolIndex: 0,
    paused: false,
    won: false,
    lost: false,
    winTimer: 0,
    ghost: null,
    placedCount: 0,
    bombsUsed: 0,
    heightBonusGiven: false,
    helpOpen: false,
    message: '',
    messageTimer: 0,
  };

  // ------------------------------------------------------------ level flow

  function loadLevel(index) {
    state.levelIndex = index;
    state.level = W.buildLevel(world, index);
    state.won = false;
    state.lost = false;
    state.winTimer = 0;
    state.placedCount = 0;
    state.bombsUsed = 0;
    state.heightBonusGiven = false;
    state.targetsTotal = world.bodies.filter(function (b) { return b.isTarget; }).length;
    state.targetsLeft = state.targetsTotal;
    setBanner(state.level.name + ' — ' + state.level.goal);
    updateHud();
    stageScene(scene);
  }

  function setBanner(text) {
    const el = document.getElementById('banner');
    if (el) el.textContent = text;
  }

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 2.5;
    const el = document.getElementById('message');
    if (el) { el.textContent = text; el.style.opacity = '1'; }
  }

  function updateHud() {
    const score = document.getElementById('score');
    if (score) score.textContent = 'Score ' + state.score;
    const targets = document.getElementById('targets');
    if (targets) targets.textContent = '★ Targets left: ' + state.targetsLeft + ' / ' + state.targetsTotal;
    const level = document.getElementById('level');
    if (level) level.textContent = 'Level ' + (state.levelIndex + 1) + ' / ' + W.LEVELS.length + ' — ' + state.level.name;
    const grav = document.getElementById('gravity-btn');
    if (grav) grav.textContent = world.gravityOn ? 'Gravity: ON (G)' : 'Gravity: OFF (G)';
    const pause = document.getElementById('pause-btn');
    if (pause) pause.textContent = state.paused ? '▶ Resume (Space)' : '⏸ Pause (Space)';
  }

  // ------------------------------------------------------------ scene staging
  // Deterministic setups for screenshots (?scene=...). Normal play has no param.

  function stageScene(name) {
    if (!name) return;
    if (name === 'motion') {
      // Balls rolling, a wheel spinning, tower mid-topple.
      W.spawnTool(world, 'ball', 300, 200);
      W.spawnTool(world, 'ball', 380, 120);
      const wheel = W.spawnTool(world, 'wheel', 520, 500);
      if (wheel) { wheel.vx = 320; wheel.angVel = 6; }
      const ball = W.spawnTool(world, 'ball', 700, 150);
      if (ball) { ball.vx = 260; ball.vy = 80; }
      const tops = world.bodies.filter(function (b) { return b.shape === 'box' && b.w === 150; });
      const towerTop = tops.length ? tops.reduce(function (a, b) { return b.y < a.y ? b : a; }) : null;
      if (towerTop) { towerTop.vx = 220; towerTop.angVel = 0.9; }
    } else if (name === 'collapse') {
      // A bomb mid-flight toward the tower; joints already stressed.
      const bomb = W.spawnTool(world, 'bomb', 640, 180);
      if (bomb) { bomb.vx = 420; bomb.vy = 120; bomb.fuse = 2.5; }
      const tops = world.bodies.filter(function (b) { return b.shape === 'box' && b.w === 150; });
      const top = tops.length ? tops.reduce(function (a, b) { return b.y < a.y ? b : a; }) : null;
      if (top) { top.angle = 0.25; top.angVel = 1.2; }
      W.spawnTool(world, 'box', 880, 420);
    } else if (name === 'toolbar') {
      // A player-built ramp + wheel contraption, toolbar on show.
      W.spawnTool(world, 'plank', 420, 620);
      const plank = world.bodies[world.bodies.length - 1];
      if (plank) plank.angle = -0.35;
      W.spawnTool(world, 'plank', 560, 560);
      const p2 = world.bodies[world.bodies.length - 1];
      if (p2) p2.angle = -0.15;
      W.spawnTool(world, 'wheel', 340, 560);
      W.spawnTool(world, 'box', 640, 660);
      state.toolIndex = 3;
      selectTool(3);
    } else if (name === 'result') {
      // Targets knocked down, egg safe, win banner up.
      for (const b of world.bodies) {
        if (b.isTarget) {
          b.y = W.GROUND_Y - 22;
          b.x = 500 + Math.random() * 300;
          b.angle = Math.random() * 1.2 - 0.6;
          b.vx = 0; b.vy = 0;
        }
      }
      state.targetsLeft = 0;
      state.won = true;
      state.winTimer = 3;
      state.score += 300;
      updateHud();
      showWin();
    }
  }

  // ------------------------------------------------------------ gameplay

  function explode(bomb) {
    if (bomb.dead) return;
    bomb.dead = true;
    P.removeBody(world, bomb);
    R.burst(fx, bomb.x, bomb.y, 40, '#ff9f1c', 420);
    R.burst(fx, bomb.x, bomb.y, 20, '#5b5b66', 260);
    R.flash(fx, bomb.x, bomb.y, 260);
    audio.boom();
    const RADIUS = 260;
    for (const b of world.bodies.slice()) {
      if (b.isStatic || b.dead) continue;
      const dx = b.x - bomb.x, dy = b.y - bomb.y;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS + 40) continue;
      const fall = Math.max(0, 1 - d / RADIUS);
      const push = 900 * fall + 200;
      const nx = d > 1 ? dx / d : 0, ny = d > 1 ? dy / d : -1;
      b.vx += nx * push;
      b.vy += ny * push - 260 * fall;
      b.angVel += (Math.random() - 0.5) * 8 * fall;
      damage(b, 55 * fall + 20, bomb.x, bomb.y);
    }
    // Snap nearby joints outright.
    for (const j of world.joints) {
      const mx = (j.a.x + j.b.x) / 2, my = (j.a.y + j.b.y) / 2;
      if (Math.hypot(mx - bomb.x, my - bomb.y) < RADIUS) j.broken = true;
    }
    world.joints = world.joints.filter(function (j) { return !j.broken; });
  }

  function damage(b, amount, x, y) {
    if (!isFinite(b.health)) return;
    b.health -= amount;
    if (b.health > 0) return;
    if (b.isEgg) {
      state.lost = true;
      R.burst(fx, b.x, b.y, 30, '#f2c14e', 300);
      audio.crack();
      showMessage('The golden egg cracked! Press R to retry the level.', 4);
      document.getElementById('lose-overlay').style.display = 'flex';
      return;
    }
    if (b.isTarget) {
      b.dead = true;
      P.removeBody(world, b);
      state.score += 100;
      state.targetsLeft = Math.max(0, state.targetsLeft - 1);
      R.burst(fx, x || b.x, y || b.y, 24, '#e23b3b', 300);
      audio.pop();
      updateHud();
      checkWin();
      return;
    }
    // Breakable plank / part shatters into particles.
    b.dead = true;
    P.removeBody(world, b);
    R.burst(fx, b.x, b.y, 16, b.color, 220);
    audio.crack();
  }

  function checkWin() {
    if (state.won || state.lost) return;
    if (state.targetsLeft === 0) {
      state.won = true;
      state.score += 150; // level-clear bonus
      updateHud();
      audio.win();
      showWin();
    }
  }

  function showWin() {
    const ov = document.getElementById('win-overlay');
    if (ov) {
      ov.style.display = 'flex';
      const t = document.getElementById('win-text');
      if (t) t.textContent = 'Level cleared! Score ' + state.score + ' — ' + (state.levelIndex + 1 < W.LEVELS.length ? 'press N for the next level.' : 'you finished all levels!');
    }
  }

  function hideOverlays() {
    document.getElementById('win-overlay').style.display = 'none';
    document.getElementById('lose-overlay').style.display = 'none';
  }

  function onImpact(a, b, contact, impact) {
    // Sound + particles scaled by impact; damage on hard hits.
    const x = contact.px, y = contact.py;
    if (impact > 420) {
      R.flash(fx, x, y, impact);
      R.burst(fx, x, y, 6, '#ffffff', 140);
    }
    if (impact > 120) audio.thud(impact);
    if (impact > 260) {
      // Hard hits hurt breakable parts and bombs.
      if (a.isBomb) explode(a);
      else if (b.isBomb) explode(b);
      if (a.isEgg) damage(a, impact * 0.06, x, y);
      if (b.isEgg) damage(b, impact * 0.06, x, y);
      if (a.isTarget) damage(a, impact * 0.05, x, y);
      if (b.isTarget) damage(b, impact * 0.05, x, y);
      if (a.material === 'wood' && impact > 700) damage(a, impact * 0.04, x, y);
      if (b.material === 'wood' && impact > 700) damage(b, impact * 0.04, x, y);
    }
  }

  // ------------------------------------------------------------ spawning

  function selectTool(i) {
    state.toolIndex = i;
    const tool = W.TOOLS[i];
    const buttons = document.querySelectorAll('#toolbar .tool-btn');
    buttons.forEach(function (btn, idx) {
      btn.classList.toggle('active', idx === i);
    });
    const label = document.getElementById('tool-label');
    if (label) label.textContent = tool.name + ' (key ' + tool.key + ') — click the scene to place it';
  }

  function placePart(x, y) {
    const tool = W.TOOLS[state.toolIndex];
    const b = W.spawnTool(world, tool.id, x, y);
    if (!b) return;
    state.placedCount++;
    if (tool.id === 'bomb') state.bombsUsed++;
    audio.place();
    R.burst(fx, x, y, 6, '#ffffff', 90);
  }

  function clearPlayerParts() {
    for (const b of world.bodies.slice()) {
      if (b.isStatic || b.isTarget || b.isEgg) continue;
      // Keep level structures: only remove parts the player placed or loose balls.
      if (b.placedByPlayer) P.removeBody(world, b);
    }
  }

  // ------------------------------------------------------------ input wiring

  const input = I.createInput(canvas, {
    onMove: function (x, y) {
      const tool = W.TOOLS[state.toolIndex];
      if (tool.shape === 'circle') {
        state.ghost = { shape: 'circle', x: x, y: y, r: tool.r };
      } else {
        state.ghost = { shape: 'box', x: x, y: y, w: tool.w, h: tool.h, angle: 0 };
      }
    },
    onDown: function (x, y) {
      audio.unlock();
      const hit = I.pickBody(world, x, y);
      if (hit && !hit.isTarget && !hit.isEgg) {
        // Drag an existing part instead of placing a new one.
        input.dragBody = hit;
        input.dragOffset = { x: x - hit.x, y: y - hit.y };
        return;
      }
      placePart(x, y);
    },
    onTool: function (i) { selectTool(i); audio.click(); },
    onPause: function () { state.paused = !state.paused; updateHud(); },
    onReset: function () { hideOverlays(); loadLevel(state.levelIndex); },
    onGravity: function () {
      world.gravityOn = !world.gravityOn;
      showMessage(world.gravityOn ? 'Gravity ON' : 'Gravity OFF — everything floats!', 1.5);
      updateHud();
    },
    onClear: function () {
      // Remove every non-static, non-goal body (player parts + loose debris).
      for (const b of world.bodies.slice()) {
        if (!b.isStatic && !b.isTarget && !b.isEgg) P.removeBody(world, b);
      }
      showMessage('Scene cleared.', 1.2);
    },
    onHelp: function () {
      state.helpOpen = !state.helpOpen;
      document.getElementById('help-overlay').style.display = state.helpOpen ? 'flex' : 'none';
    },
    onNextLevel: function () {
      if (!state.won) return;
      hideOverlays();
      loadLevel((state.levelIndex + 1) % W.LEVELS.length);
    },
    onEscape: function () {
      state.helpOpen = false;
      document.getElementById('help-overlay').style.display = 'none';
    },
  });

  // Mark player-placed parts so Clear can tell them apart (best effort).
  const origSpawn = W.spawnTool;
  W.spawnTool = function (worldArg, toolId, x, y) {
    const b = origSpawn(worldArg, toolId, x, y);
    if (b && worldArg === world) b.placedByPlayer = true;
    return b;
  };

  // ------------------------------------------------------------ toolbar DOM

  function buildToolbar() {
    const bar = document.getElementById('toolbar');
    W.TOOLS.forEach(function (tool, i) {
      const btn = document.createElement('button');
      btn.className = 'tool-btn';
      btn.textContent = tool.key + ' · ' + tool.name;
      btn.title = tool.name + ' (key ' + tool.key + ')';
      btn.addEventListener('click', function () { selectTool(i); audio.click(); });
      bar.appendChild(btn);
    });
    const actions = [
      { id: 'pause-btn', fn: function () { state.paused = !state.paused; updateHud(); } },
      { id: 'gravity-btn', fn: function () { world.gravityOn = !world.gravityOn; updateHud(); } },
      { id: 'reset-btn', fn: function () { hideOverlays(); loadLevel(state.levelIndex); } },
      { id: 'clear-btn', fn: function () {
        for (const b of world.bodies.slice()) {
          if (!b.isStatic && !b.isTarget && !b.isEgg) P.removeBody(world, b);
        }
      } },
      { id: 'help-btn', fn: function () {
        state.helpOpen = !state.helpOpen;
        document.getElementById('help-overlay').style.display = state.helpOpen ? 'flex' : 'none';
      } },
      { id: 'mute-btn', fn: function () {
        const m = audio.toggleMute();
        document.getElementById('mute-btn').textContent = m ? '🔇 Muted' : '🔊 Sound';
      } },
    ];
    for (const a of actions) {
      const el = document.getElementById(a.id);
      if (el) el.addEventListener('click', function () { a.fn(); audio.click(); });
    }
    const nextBtn = document.getElementById('next-level-btn');
    if (nextBtn) nextBtn.addEventListener('click', function () {
      hideOverlays();
      loadLevel((state.levelIndex + 1) % W.LEVELS.length);
    });
    const retryBtn = document.getElementById('retry-btn');
    if (retryBtn) retryBtn.addEventListener('click', function () {
      hideOverlays();
      loadLevel(state.levelIndex);
    });
    const closeHelp = document.getElementById('close-help');
    if (closeHelp) closeHelp.addEventListener('click', function () {
      state.helpOpen = false;
      document.getElementById('help-overlay').style.display = 'none';
    });
    selectTool(0);
  }

  // ------------------------------------------------------------ main loop

  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;

    if (!state.paused) {
      acc += dt;
      while (acc >= STEP) {
        P.step(world, STEP, onImpact);
        acc -= STEP;
      }
      // Bomb fuses: the physics step counts a set fuse down past zero, so
      // any live bomb whose fuse has run out (fuse -1 means "no fuse") goes off.
      for (const b of world.bodies.slice()) {
        if (b.isBomb && b.fuse !== -1 && b.fuse <= 0) explode(b);
      }
      // Targets that fell off their pedestal onto the ground count as knocked.
      for (const b of world.bodies.slice()) {
        if (b.isTarget && !b.dead && b.y > W.GROUND_Y - 30 && Math.abs(b.vy) < 60) {
          // A target resting on the ground is knocked down.
          if (b.y > W.GROUND_Y - 26) {
            state.score += 100;
            state.targetsLeft = Math.max(0, state.targetsLeft - 1);
            R.burst(fx, b.x, b.y, 20, '#e23b3b', 240);
            audio.pop();
            b.dead = true;
            P.removeBody(world, b);
            updateHud();
            checkWin();
          }
        }
      }
      // Height bonus: any non-static body resting above the height line.
      if (!state.heightBonusGiven) {
        for (const b of world.bodies) {
          if (!b.isStatic && !b.dead && b.y < 300 && Math.abs(b.vy) < 40 && b.onGround) {
            state.score += 50;
            state.heightBonusGiven = true;
            showMessage('Height bonus! +50 — you built above the red line.', 2);
            updateHud();
            break;
          }
        }
      }
      // Joint breaks -> sound + particles.
      if (world.jointBreaks) {
        for (const jb of world.jointBreaks) {
          R.burst(fx, jb.x, jb.y, 10, '#b07a3a', 180);
          audio.crack();
        }
      }
      R.updateFx(fx, dt);
    }

    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) {
        const el = document.getElementById('message');
        if (el) el.style.opacity = '0';
      }
    }

    R.drawScene(ctx, world, fx, state);
    if (state.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, 1280, 800);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 48px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', 640, 400);
      ctx.font = '20px Arial';
      ctx.fillText('Press Space to resume', 640, 440);
      ctx.textAlign = 'left';
    }
  }

  // ------------------------------------------------------------ boot

  buildToolbar();
  loadLevel(0);
  updateHud();
  requestAnimationFrame(frame);
})();
