(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const W = canvas.width;
  const H = canvas.height;
  const GROUND = 226;
  const ROUND_TIME = 90;
  const COLORS = [
    { main: '#63e6e2', light: '#c2fffa', dark: '#247a83', deep: '#123e4b', glow: '#63e6e2' },
    { main: '#ff6b57', light: '#ffc0a8', dark: '#a43b38', deep: '#4b222b', glow: '#ff6b57' }
  ];

  const ui = {
    start: document.getElementById('startScreen'),
    result: document.getElementById('resultScreen'),
    startBtn: document.getElementById('startBtn'),
    restartBtn: document.getElementById('restartBtn'),
    menuBtn: document.getElementById('menuBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    soundBtn: document.getElementById('soundBtn'),
    countdown: document.getElementById('countdown'),
    announcement: document.getElementById('announcement'),
    modeLabel: document.getElementById('modeLabel'),
    resultTitle: document.getElementById('resultTitle'),
    resultText: document.getElementById('resultText'),
    statHits: document.getElementById('statHits'),
    statShots: document.getElementById('statShots'),
    statHp: document.getElementById('statHp')
  };

  const keys = Object.create(null);
  const touch = { left: false, right: false, jump: false, fire: false, guard: false };
  let mode = 'cpu';
  let state = 'title';
  let beforePause = 'playing';
  let countdown = 0;
  let lastCount = '';
  let roundTime = ROUND_TIME;
  let elapsed = 0;
  let projectiles = [];
  let particles = [];
  let floaters = [];
  let shake = 0;
  let muted = false;
  let aiThink = 0;
  let aiGuard = 0;
  let aiJump = 0;
  let winner = -1;
  let audioCtx = null;

  class Sound {
    init() {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    }
    tone(freq, duration, type = 'square', volume = 0.035, endFreq = null) {
      if (muted || !audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }
    shoot(player) { this.tone(player === 0 ? 620 : 480, 0.09, 'square', 0.025, 130); }
    hit() { this.tone(150, 0.13, 'sawtooth', 0.045, 45); }
    block() { this.tone(920, 0.08, 'triangle', 0.035, 460); }
    jump() { this.tone(180, 0.09, 'square', 0.018, 320); }
    beep(high = false) { this.tone(high ? 880 : 440, 0.08, 'square', 0.025); }
    win() { this.tone(440, 0.5, 'square', 0.03, 880); }
  }
  const sound = new Sound();

  function makeMech(index, x, facing) {
    return {
      index, x, y: GROUND - 36, vx: 0, vy: 0, facing,
      hp: 100, shield: 100, cooldown: 0, hitStun: 0,
      onGround: true, guarding: false, guardDelay: 0,
      muzzle: 0, flash: 0, walk: 0, moving: false,
      shots: 0, hits: 0, dead: false, deadTime: 0
    };
  }
  let mechs = [makeMech(0, 116, 1), makeMech(1, 364, -1)];

  function reset() {
    mechs = [makeMech(0, 116, 1), makeMech(1, 364, -1)];
    projectiles = [];
    particles = [];
    floaters = [];
    roundTime = ROUND_TIME;
    elapsed = 0;
    shake = 0;
    winner = -1;
    aiThink = 0;
    aiGuard = 0;
    aiJump = 0;
    keys.length = 0;
    Object.keys(touch).forEach(k => { touch[k] = false; });
  }

  function announce(text) { ui.announcement.textContent = text; }

  function start(modeName = mode) {
    sound.init();
    mode = modeName;
    reset();
    state = 'countdown';
    countdown = 2.7;
    lastCount = '';
    ui.start.hidden = true;
    ui.result.hidden = true;
    ui.countdown.textContent = '';
    ui.modeLabel.textContent = mode === 'cpu' ? '单人 / AI 对抗' : '本地 / 双人对决';
    ui.pauseBtn.innerHTML = '暂停 <kbd>P</kbd>';
    announce(mode === 'cpu' ? '敌方 AI 已接入，准备交战。' : '双人链路已建立，准备交战。');
  }

  function showMenu() {
    reset();
    state = 'title';
    ui.result.hidden = true;
    ui.start.hidden = false;
    ui.countdown.textContent = '';
    ui.pauseBtn.innerHTML = '暂停 <kbd>P</kbd>';
    announce('等待机甲连接…');
  }

  function togglePause() {
    if (state === 'playing' || state === 'countdown') {
      beforePause = state;
      state = 'paused';
      ui.countdown.textContent = 'PAUSED';
      ui.countdown.style.fontSize = '34px';
      ui.pauseBtn.innerHTML = '继续 <kbd>P</kbd>';
      announce('战斗已暂停。');
    } else if (state === 'paused') {
      state = beforePause;
      ui.pauseBtn.innerHTML = '暂停 <kbd>P</kbd>';
      if (state === 'countdown') ui.countdown.style.fontSize = '';
      announce('战斗继续。');
    }
  }

  function finish(winIndex, reason) {
    if (state !== 'playing') return;
    winner = winIndex;
    state = 'over';
    const player = mechs[0];
    const foe = mechs[1];
    ui.resultTitle.textContent = winner < 0 ? '装甲同步 · 平局' : `${winner === 0 ? '苍蓝' : '赤红'}机甲胜利`;
    ui.resultTitle.style.color = winner === 1 ? COLORS[1].main : COLORS[0].main;
    ui.resultText.textContent = reason;
    ui.statHits.textContent = player.hits;
    ui.statShots.textContent = player.shots;
    ui.statHp.textContent = Math.ceil(player.hp);
    ui.result.hidden = false;
    ui.countdown.textContent = '';
    ui.countdown.style.fontSize = '';
    announce(`${ui.resultTitle.textContent}！${reason}`);
    sound.win();
  }

  function burst(x, y, color, count = 10, power = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * power;
      particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 20,
        life: 0.25 + Math.random() * 0.45, max: 0.7, color, size: Math.random() > 0.65 ? 3 : 2 });
    }
  }

  function damage(target, amount, sourceX, sourceDir) {
    if (target.dead || state !== 'playing') return;
    const incomingDir = sourceX < target.x ? 1 : -1;
    const blocked = target.guarding && target.shield > 0 && target.facing === incomingDir;
    const actual = blocked ? Math.ceil(amount * 0.2) : amount;
    target.hp = Math.max(0, target.hp - actual);
    target.flash = 0.12;
    if (!blocked) target.hitStun = 0.14;
    target.shield = Math.max(0, target.shield - (blocked ? 14 : 4));
    target.guardDelay = 0.7;
    shake = blocked ? 2 : 4;
    const hitX = target.x - incomingDir * 10;
    const hitY = target.y + 15;
    burst(hitX, hitY, blocked ? '#b8fffb' : '#ffd166', blocked ? 7 : 12, blocked ? 65 : 110);
    floaters.push({ x: target.x, y: target.y - 4, text: blocked ? `盾 -${actual}` : `-${actual}`,
      color: blocked ? '#63e6e2' : '#ffd166', life: 0.75 });
    mechs[sourceDir > 0 ? 0 : 1].hits++;
    if (blocked) sound.block(); else sound.hit();
    if (target.hp <= 0) {
      target.dead = true;
      target.deadTime = 0;
      burst(target.x, target.y + 18, COLORS[target.index].main, 45, 190);
      burst(target.x, target.y + 18, '#ffd166', 25, 150);
      shake = 9;
      finish(target.index === 0 ? 1 : 0, '对手装甲已归零，战斗结束。');
    }
  }

  function fire(mech) {
    if (mech.cooldown > 0 || mech.hitStun > 0 || mech.dead || state !== 'playing') return;
    mech.cooldown = 0.42;
    mech.muzzle = 0.1;
    mech.shots++;
    projectiles.push({ x: mech.x + mech.facing * 20, y: mech.y + 15,
      vx: mech.facing * 265, life: 1.7, owner: mech.index, dir: mech.facing });
    burst(mech.x + mech.facing * 22, mech.y + 15, '#fff2ae', 3, 35);
    sound.shoot(mech.index);
  }

  function updateMech(mech, input, dt) {
    mech.cooldown = Math.max(0, mech.cooldown - dt);
    mech.hitStun = Math.max(0, mech.hitStun - dt);
    mech.muzzle = Math.max(0, mech.muzzle - dt);
    mech.flash = Math.max(0, mech.flash - dt);
    mech.guardDelay = Math.max(0, mech.guardDelay - dt);
    if (mech.dead) { mech.deadTime += dt; return; }
    mech.guarding = input.guard && mech.shield > 0 && mech.onGround;
    if (mech.guarding) {
      mech.shield = Math.max(0, mech.shield - 29 * dt);
      if (mech.shield <= 0) mech.guarding = false;
    } else if (mech.guardDelay <= 0) {
      mech.shield = Math.min(100, mech.shield + 19 * dt);
    }
    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    mech.moving = move !== 0 && mech.hitStun <= 0;
    if (mech.moving) {
      mech.facing = move;
      mech.walk += dt * 12;
    } else mech.walk = 0;
    const speed = mech.guarding ? 30 : 96;
    mech.vx = mech.hitStun > 0 ? mech.vx * Math.pow(0.02, dt) : move * speed;
    if (input.jump && mech.onGround && !mech.guarding && mech.hitStun <= 0) {
      mech.vy = -218;
      mech.onGround = false;
      sound.jump();
      burst(mech.x, GROUND - 2, '#6d8291', 4, 25);
    }
    mech.vy += 650 * dt;
    mech.x = Math.max(24, Math.min(W - 24, mech.x + mech.vx * dt));
    mech.y += mech.vy * dt;
    if (mech.y >= GROUND - 36) {
      if (!mech.onGround && mech.vy > 100) burst(mech.x, GROUND - 2, '#6d8291', 4, 22);
      mech.y = GROUND - 36;
      mech.vy = 0;
      mech.onGround = true;
    }
    if (input.fire) fire(mech);
    const gap = Math.abs(mechs[1].x - mechs[0].x);
    if (gap < 29 && mech.onGround && mechs[1 - mech.index].onGround) {
      const dir = mech.x < mechs[1 - mech.index].x ? -1 : 1;
      mech.x += dir * 35 * dt;
    }
  }

  function cpuInput(dt) {
    const cpu = mechs[1];
    const player = mechs[0];
    const dx = player.x - cpu.x;
    const dist = Math.abs(dx);
    aiThink -= dt;
    aiGuard -= dt;
    aiJump -= dt;
    const incoming = projectiles.some(p => p.owner === 0 && Math.sign(p.vx) === Math.sign(cpu.x - p.x) && Math.abs(p.x - cpu.x) < 115);
    if (aiThink <= 0) {
      aiThink = 0.08 + Math.random() * 0.08;
      const wantsGuard = incoming && Math.random() > 0.22;
      aiGuard = wantsGuard ? 0.28 + Math.random() * 0.25 : 0;
      if (dist < 75 && Math.random() > 0.7) aiJump = 0.1;
    }
    const aligned = Math.abs(player.y - cpu.y) < 28;
    return {
      left: dist > 112 ? dx < 0 : dist < 64 ? dx > 0 : false,
      right: dist > 112 ? dx > 0 : dist < 64 ? dx < 0 : false,
      jump: aiJump > 0,
      guard: aiGuard > 0 && dist > 48,
      fire: aligned && dist < 360 && cpu.facing === Math.sign(dx) && (dist < 240 || Math.random() > 0.93)
    };
  }

  function playerInput() {
    return {
      left: keys.KeyA || touch.left,
      right: keys.KeyD || touch.right,
      jump: !!(keys.KeyW || touch.jump),
      fire: !!(keys.KeyF || touch.fire),
      guard: !!(keys.KeyG || touch.guard)
    };
  }

  function pvpInput() {
    return {
      left: keys.ArrowLeft, right: keys.ArrowRight, jump: keys.ArrowUp,
      fire: keys.KeyK, guard: keys.KeyL
    };
  }

  function update(dt) {
    if (state === 'title') {
      mechs[0].walk = Math.sin(performance.now() / 550) > 0 ? 1 : 0;
      mechs[1].walk = Math.sin(performance.now() / 550 + 1) > 0 ? 1 : 0;
      updateEffects(dt);
      return;
    }
    if (state === 'paused') return;
    if (state === 'over') { updateEffects(dt); return; }
    if (state === 'countdown') {
      countdown -= dt;
      const number = Math.ceil(countdown - 0.45);
      const label = number > 0 ? String(number) : 'FIGHT!';
      if (label !== lastCount) {
        lastCount = label;
        ui.countdown.textContent = label;
        ui.countdown.style.fontSize = '';
        if (number > 0) sound.beep(number === 1); else sound.beep(true);
      }
      if (countdown <= 0) {
        state = 'playing';
        ui.countdown.textContent = '';
        announce('交战开始！击破对手装甲。');
      }
      updateEffects(dt);
      return;
    }

    elapsed += dt;
    roundTime = Math.max(0, ROUND_TIME - elapsed);
    updateMech(mechs[0], playerInput(), dt);
    updateMech(mechs[1], mode === 'cpu' ? cpuInput(dt) : pvpInput(), dt);

    for (const p of projectiles) {
      p.x += p.vx * dt;
      p.life -= dt;
      const target = mechs[1 - p.owner];
      if (!target.dead && p.life > 0 && Math.abs(p.x - target.x) < 15 && p.y > target.y && p.y < target.y + 36) {
        p.life = 0;
        damage(target, 12, p.x, p.owner === 0 ? 1 : -1);
      }
    }
    projectiles = projectiles.filter(p => p.life > 0 && p.x > -20 && p.x < W + 20);
    updateEffects(dt);
    if (roundTime <= 0 && state === 'playing') {
      if (mechs[0].hp === mechs[1].hp) finish(-1, '时间耗尽，双方装甲值相同。');
      else finish(mechs[0].hp > mechs[1].hp ? 0 : 1, '时间耗尽，装甲值更高的一方获胜。');
    }
  }

  function updateEffects(dt) {
    shake = Math.max(0, shake - dt * 30);
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 250 * dt; p.life -= dt;
    }
    particles = particles.filter(p => p.life > 0);
    for (const f of floaters) { f.y -= 24 * dt; f.life -= dt; }
    floaters = floaters.filter(f => f.life > 0);
  }

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function text(str, x, y, size, color, align = 'left') {
    ctx.font = `bold ${size}px "Courier New", monospace`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(str, Math.round(x), Math.round(y));
  }

  function drawBackground(t) {
    rect(0, 0, W, H, '#0c1723');
    rect(0, 46, W, 88, '#102231');
    rect(0, 134, W, 92, '#152a35');
    rect(0, 0, W, 18, '#09111b');
    for (let i = 0; i < 7; i++) rect(i * 76 + 8, 13, 42, 3, '#1d3544');
    // Moon and distant industrial skyline.
    rect(378, 42, 30, 30, '#c5d3b4');
    rect(374, 47, 38, 20, '#c5d3b4');
    rect(384, 39, 18, 36, '#c5d3b4');
    rect(372, 68, 40, 4, '#102231');
    for (let i = 0; i < 16; i++) {
      const bh = 20 + ((i * 17) % 43);
      rect(i * 32 - 4, 154 - bh, 26, bh, '#10202c');
      if (i % 3 === 0) rect(i * 32 + 7, 142 - bh, 3, 20, '#10202c');
      for (let j = 0; j < 3; j++) if ((i + j) % 3 === 0) rect(i * 32 + 4 + j * 7, 160 - bh, 2, 3, '#36515b');
    }
    // Gantry beams and hanging cables.
    rect(0, 78, W, 7, '#1e3440');
    rect(0, 82, W, 2, '#0a141d');
    for (let x = 12; x < W; x += 54) {
      rect(x, 84, 4, 70, '#1a2d38');
      rect(x + 4, 90, 30, 3, '#1a2d38');
      rect(x + 31, 90, 2, 22 + (x % 23), '#29434d');
    }
    // Midground pipes and factory windows.
    rect(0, 151, W, 5, '#223a45');
    rect(0, 156, W, 22, '#10212b');
    for (let i = 0; i < 10; i++) {
      rect(i * 52 + 4, 161, 36, 12, '#172c36');
      rect(i * 52 + 7, 164, 30, 2, i % 2 ? '#335450' : '#324654');
    }
    rect(30, 112, 70, 39, '#142833');
    rect(35, 117, 60, 24, '#1d3b43');
    rect(38, 120, 54, 2, '#406259');
    rect(400, 105, 53, 46, '#142833');
    rect(405, 111, 43, 35, '#1d3b43');
    for (let i = 0; i < 4; i++) rect(409 + i * 10, 115, 5, 27, '#29434b');
    // Floor.
    rect(0, GROUND, W, H - GROUND, '#111c25');
    rect(0, GROUND, W, 4, '#40525a');
    rect(0, GROUND + 4, W, 3, '#1c303a');
    for (let x = -20; x < W; x += 40) {
      rect(x, GROUND + 9, 34, 2, '#1d2d36');
      rect(x + 10, GROUND + 21, 23, 2, '#1d2d36');
    }
    for (let x = 10; x < W; x += 80) rect(x, GROUND + 7, 3, 29, '#0a131b');
    // Animated warning lights.
    const blink = Math.sin(t / 380) > 0;
    rect(54, 144, 3, 3, blink ? '#c6f36b' : '#3a563c');
    rect(423, 98, 3, 3, blink ? '#ff6b57' : '#573633');
    // Atmospheric dust.
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 18; i++) {
      const x = (i * 37 + t * (0.004 + (i % 3) * 0.002)) % W;
      const y = 90 + (i * 29) % 120;
      rect(x, y, 1, 1, i % 4 === 0 ? '#9adbd0' : '#56707b');
    }
    ctx.globalAlpha = 1;
  }

  function drawMech(mech, t) {
    const c = COLORS[mech.index];
    const x = Math.round(mech.x);
    const y = Math.round(mech.y);
    const dir = mech.facing;
    // Shadow.
    ctx.globalAlpha = mech.onGround ? 0.4 : 0.18;
    rect(x - 15, GROUND - 2, 30, 4, '#03080d');
    ctx.globalAlpha = 1;
    if (mech.dead) {
      ctx.save();
      ctx.translate(x, y + 33);
      ctx.rotate(Math.min(1.45, mech.deadTime * 3));
      ctx.translate(-x, -(y + 33));
    }
    const flash = mech.flash > 0 && Math.floor(mech.flash * 60) % 2 === 0;
    const main = flash ? '#ffffff' : c.main;
    const light = flash ? '#ffffff' : c.light;
    const dark = flash ? '#d6eef1' : c.dark;
    const deep = c.deep;
    const step = mech.moving && mech.onGround ? Math.floor(mech.walk) % 2 : 0;
    const bob = mech.moving && mech.onGround ? step : 0;
    // Legs and feet.
    rect(x - 11, y + 26 + bob, 8, 8, '#0a151d');
    rect(x + 3, y + 26 - bob, 8, 8, '#0a151d');
    rect(x - 10, y + 27 + bob, 6, 6, dark);
    rect(x + 4, y + 27 - bob, 6, 6, dark);
    rect(x - 13, y + 32 + bob, 11, 4, deep);
    rect(x + 2, y + 32 - bob, 11, 4, deep);
    rect(x - 12, y + 32 + bob, 8, 2, main);
    rect(x + 4, y + 32 - bob, 8, 2, main);
    // Backpack.
    rect(x - dir * 13 - 3, y + 9, 6, 15, '#0a151d');
    rect(x - dir * 13 - 2, y + 10, 4, 9, dark);
    // Torso.
    rect(x - 11, y + 11, 22, 17, '#09141c');
    rect(x - 9, y + 12, 18, 14, main);
    rect(x - 9, y + 12, 18, 3, light);
    rect(x - 7, y + 18, 14, 7, deep);
    rect(x - 3, y + 17, 6, 5, c.glow);
    rect(x - 1, y + 18, 2, 3, light);
    rect(x - 11, y + 23, 22, 3, dark);
    // Head.
    rect(x - 8, y + 1, 16, 12, '#09141c');
    rect(x - 6, y + 2, 12, 9, main);
    rect(x - 6, y + 2, 12, 2, light);
    rect(x - 5 + (dir > 0 ? 2 : 0), y + 6, 8, 3, '#102a35');
    rect(x - 3 + (dir > 0 ? 3 : 0), y + 6, 5, 2, '#d6fff6');
    rect(x - 2, y - 2, 2, 3, dark);
    // Arms and cannon.
    const recoil = mech.muzzle > 0 ? 2 : 0;
    rect(x - 14, y + 13, 5, 12, '#09141c');
    rect(x - 13, y + 14, 4, 8, dark);
    rect(x + dir * 9 - recoil, y + 13, 7, 14, '#09141c');
    rect(x + dir * 10 - recoil, y + 14, 6, 6, main);
    rect(x + dir * 13 - recoil, y + 16, dir > 0 ? 12 : 8, 6, '#09141c');
    rect(x + dir * 14 - recoil, y + 17, dir > 0 ? 10 : 6, 3, dark);
    rect(x + dir * 23 - recoil, y + 17, 3, 4, light);
    if (mech.muzzle > 0) {
      rect(x + dir * 27, y + 15, 7, 7, '#fff3a6');
      rect(x + dir * 29, y + 17, 8, 3, '#ffffff');
    }
    // Shield: stepped pixel arc in front.
    if (mech.guarding && mech.shield > 0) {
      const sx = x + dir * 22;
      ctx.globalAlpha = 0.25 + Math.sin(t / 70) * 0.08;
      rect(sx - 3, y + 2, 7, 32, c.glow);
      ctx.globalAlpha = 0.85;
      rect(sx, y + 4, 3, 28, light);
      rect(sx + dir * 3, y + 8, 2, 20, c.glow);
      rect(sx - dir * 2, y + 2, 4, 3, light);
      rect(sx - dir * 2, y + 31, 4, 3, light);
      ctx.globalAlpha = 1;
    }
    if (mech.dead) ctx.restore();
  }

  function drawProjectiles() {
    for (const p of projectiles) {
      const color = COLORS[p.owner].glow;
      ctx.globalAlpha = 0.2;
      rect(p.x - p.dir * 17, p.y - 3, 18, 6, color);
      ctx.globalAlpha = 1;
      rect(p.x - 5, p.y - 2, 10, 4, color);
      rect(p.x - 2, p.y - 3, 5, 6, '#fffbd5');
    }
  }

  function drawEffects() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.3));
      rect(p.x, p.y, p.size, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    for (const f of floaters) {
      ctx.globalAlpha = Math.min(1, f.life * 3);
      text(f.text, f.x, f.y, 9, f.color, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    rect(0, 0, W, 43, '#071019ed');
    rect(0, 42, W, 1, '#344954');
    // Player plates.
    [0, 1].forEach(i => {
      const mech = mechs[i];
      const c = COLORS[i];
      const left = i === 0 ? 12 : W - 12 - 166;
      rect(left, 6, 166, 30, i === 0 ? '#102830' : '#2b1c23');
      rect(left, 6, 3, 30, c.main);
      text(i === 0 ? 'P1  AZURE' : (mode === 'cpu' ? 'CPU CRIMSON' : 'P2  CRIMSON'), left + 10, 16, 8, c.light);
      text(`${Math.ceil(mech.hp)}`, left + 157, 16, 9, '#ffffff', 'right');
      rect(left + 10, 22, 156, 7, '#040b11');
      rect(left + 10, 22, 156 * (mech.hp / 100), 7, mech.hp <= 30 ? '#ff4f45' : c.main);
      rect(left + 10, 31, 156, 3, '#040b11');
      rect(left + 10, 31, 156 * (mech.shield / 100), 3, '#b9d7e4');
    });
    // Timer.
    rect(W / 2 - 28, 4, 56, 35, '#0c1721');
    rect(W / 2 - 28, 4, 56, 2, '#c6f36b');
    text('ROUND 01', W / 2, 14, 7, '#6f8794', 'center');
    const seconds = Math.ceil(roundTime);
    text(String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0'), W / 2, 32, 15, seconds <= 15 ? '#ff6b57' : '#eaf4ef', 'center');
  }

  function render(t) {
    ctx.save();
    if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake));
    drawBackground(t);
    if (state !== 'title') {
      mechs.forEach(m => drawMech(m, t));
      drawProjectiles();
    } else {
      mechs.forEach(m => drawMech(m, t));
      // Decorative target reticle.
      const rx = 240 + Math.sin(t / 1400) * 70;
      rect(rx - 8, 185, 5, 1, '#5f7d85'); rect(rx + 4, 185, 5, 1, '#5f7d85');
      rect(rx, 177, 1, 5, '#5f7d85'); rect(rx, 188, 1, 5, '#5f7d85');
    }
    drawEffects();
    ctx.restore();
    if (state !== 'title') drawHUD();
    // Subtle vignette corners.
    rect(0, 0, 2, H, '#00000055'); rect(W - 2, 0, 2, H, '#00000055');
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render(now);
    requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyP' && !e.repeat) togglePause();
    if (e.code === 'Enter' && (state === 'title' || state === 'over') && !e.repeat) start();
    if (e.code === 'Escape' && (state === 'playing' || state === 'paused')) togglePause();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    Object.keys(touch).forEach(k => { touch[k] = false; });
    if (state === 'playing') togglePause();
  });

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('selected', b === btn));
      ui.modeLabel.textContent = mode === 'cpu' ? '单人 / AI 对抗' : '本地 / 双人对决';
    });
  });
  ui.startBtn.addEventListener('click', () => start());
  ui.restartBtn.addEventListener('click', () => start());
  ui.menuBtn.addEventListener('click', showMenu);
  ui.pauseBtn.addEventListener('click', togglePause);
  ui.soundBtn.addEventListener('click', () => {
    muted = !muted;
    ui.soundBtn.textContent = muted ? '×' : '♪';
    ui.soundBtn.classList.toggle('muted', muted);
    ui.soundBtn.setAttribute('aria-label', muted ? '开启音效' : '关闭音效');
    if (!muted) { sound.init(); sound.beep(); }
  });
  document.querySelectorAll('[data-control]').forEach(btn => {
    const control = btn.dataset.control;
    const set = value => { touch[control] = value; };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); btn.setPointerCapture(e.pointerId); set(true); });
    btn.addEventListener('pointerup', e => { e.preventDefault(); set(false); });
    btn.addEventListener('pointercancel', () => set(false));
    btn.addEventListener('lostpointercapture', () => set(false));
  });

  // Read-only diagnostics used by automated smoke tests.
  window.__IRON_DUEL__ = {
    snapshot: () => ({ state, mode, roundTime, winner,
      mechs: mechs.map(m => ({ x: m.x, y: m.y, hp: m.hp, shield: m.shield, facing: m.facing, shots: m.shots, hits: m.hits })),
      projectiles: projectiles.length })
  };

  requestAnimationFrame(loop);
})();
