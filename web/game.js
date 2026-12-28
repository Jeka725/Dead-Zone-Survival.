(() => {
  'use strict';

  // ===== Настройки мира и физики =====
  const GAME_W = 320, GAME_H = 180;      // внутреннее (пиксельное) разрешение
  const WORLD_W = 1280, WORLD_H = 720;    // размер уровня

  const GRAV = 0.18;
  const TERMINAL = 6;       // максимальная скорость падения
  const JUMP = 3.4;
  const WALK_SPEED = 1.25;
  const CLIMB_SPEED = 1.15;
  const AIR_CONTROL = 0.14;
  const MAX_WEB = 300;      // дальность паутины
  const MIN_WEB = 26;
  const WEB_PUMP = 0.10;    // раскачивание
  const WEB_REEL = 1.7;     // наматывание
  const GRAB = 7;           // "хватание" поверхности рядом

  // ===== Холст =====
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = GAME_W;
  canvas.height = GAME_H;
  ctx.imageSmoothingEnabled = false;
  canvas.oncontextmenu = (e) => e.preventDefault();

  // ===== Ввод =====
  const input = { jx: 0, jy: 0, webHeld: false };
  const keys = { left: false, right: false, up: false, down: false };
  let usingKeyboard = false;
  let joy = null;          // {id, ox, oy, cx, cy}
  let webPointerId = null;

  // ===== Уровень: прямоугольники-платформы =====
  const platforms = [
    { x: 0,    y: 680, w: 1280, h: 40 },   // земля
    { x: 0,    y: 160, w: 1280, h: 36 },   // потолок
    { x: 0,    y: 160, w: 36,   h: 560 },  // левая стена
    { x: 1244, y: 160, w: 36,   h: 560 },  // правая стена
    { x: 300,  y: 540, w: 170,  h: 22 },
    { x: 520,  y: 430, w: 150,  h: 22 },
    { x: 760,  y: 470, w: 170,  h: 22 },
    { x: 980,  y: 360, w: 170,  h: 22 },
    { x: 360,  y: 300, w: 150,  h: 22 },
    { x: 600,  y: 250, w: 90,   h: 300 },  // центральная башня
    { x: 150,  y: 380, w: 120,  h: 20 },
    { x: 1080, y: 520, w: 120,  h: 20 },
  ];

  // ===== Игрок (паук) =====
  const SPAWN = { x: 80, y: 640 };
  const player = {
    x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, r: 4,
    state: 'free', nx: 0, ny: -1,
    web: null, facing: 1, legPhase: 0,
  };

  // ===== Декор и сущности =====
  const trail = [];        // след оплетённой паутины
  const fireflies = [];
  const bugs = [];
  let score = 0;

  for (let i = 0; i < 26; i++) {
    fireflies.push({
      x: Math.random() * WORLD_W, y: Math.random() * WORLD_H,
      ph: Math.random() * 6.28, sp: 0.2 + Math.random() * 0.4,
    });
  }
  function spawnBug() {
    bugs.push({
      x: 220 + Math.random() * (WORLD_W - 440),
      y: 200 + Math.random() * 420,
      vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.4,
      ph: Math.random() * 6.28,
    });
  }
  for (let i = 0; i < 5; i++) spawnBug();

  // ===== Камера =====
  let camX = 0, camY = 0;
  function updateCamera() {
    let tx = clamp(player.x - GAME_W / 2, 0, WORLD_W - GAME_W);
    let ty = clamp(player.y - GAME_H / 2, 0, WORLD_H - GAME_H);
    camX += (tx - camX) * 0.12;
    camY += (ty - camY) * 0.12;
  }

  // ===== Утилиты =====
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // ближайшая поверхность к точке (в радиусе r+extra)
  function surfaceQuery(px, py, extra) {
    let best = null;
    const rr = player.r + extra;
    for (const p of platforms) {
      const cx = clamp(px, p.x, p.x + p.w);
      const cy = clamp(py, p.y, p.y + p.h);
      const dx = px - cx, dy = py - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2) || 0.0001;
        const nx = dx / d, ny = dy / d, pen = player.r - d;
        if (!best || pen > best.pen) best = { nx, ny, pen, cx, cy };
      }
    }
    return best;
  }

  // протолкнуть игрока из платформ, вернуть нормаль контакта
  function resolvePlayer() {
    const best = surfaceQuery(player.x, player.y, 0);
    if (best && best.pen > 0) {
      player.x += best.nx * best.pen;
      player.y += best.ny * best.pen;
      return { x: best.nx, y: best.ny };
    }
    return null;
  }

  // "хватание" ближайшей поверхности, если ведём в неё
  function grabIfNeeded(ix, iy, il) {
    if (il < 0.2) return null;
    const q = surfaceQuery(player.x, player.y, GRAB);
    if (q && q.pen > -GRAB) {
      if (ix * q.nx + iy * q.ny > -0.25) {
        player.x = q.cx + q.nx * player.r;
        player.y = q.cy + q.ny * player.r;
        return { x: q.nx, y: q.ny };
      }
    }
    return null;
  }

  // ===== Паутина =====
  function tryAttachWeb(tx, ty) {
    let dx = tx - player.x, dy = ty - player.y;
    let d = Math.hypot(dx, dy);
    if (d < 1) { tx = player.x; ty = player.y - MAX_WEB; dx = 0; dy = -MAX_WEB; d = MAX_WEB; }
    if (d > MAX_WEB) { tx = player.x + dx / d * MAX_WEB; ty = player.y + dy / d * MAX_WEB; d = MAX_WEB; }
    player.web = { ax: tx, ay: ty, len: Math.max(d, MIN_WEB) };
    player.state = 'web';
  }
  function detachWeb() {
    if (player.state === 'web') { player.state = 'free'; player.web = null; }
  }

  // ===== Шаг физики =====
  function step() {
    if (!started) return;

    let ix, iy;
    if (usingKeyboard) {
      ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    } else {
      ix = input.jx; iy = input.jy;
    }
    let il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }

    if (ix > 0.15) player.facing = 1; else if (ix < -0.15) player.facing = -1;

    if (player.state === 'web') {
      webStep(ix, iy);
    } else {
      let contact = resolvePlayer();
      if (!contact) contact = grabIfNeeded(ix, iy, il);
      if (contact) {
        const n = contact;
        const outward = ix * n.x + iy * n.y;     // >0 — давим ОТ поверхности (отцепиться)
        if (il > 0.2 && outward < 0.4) {
          // ЦЕПКОСТЬ / ЛАЗАНИЕ по поверхности
          player.state = 'climb';
          const tx = -n.y, ty = n.x;             // касательная
          const t = ix * tx + iy * ty;
          player.vx = tx * t * CLIMB_SPEED;
          player.vy = ty * t * CLIMB_SPEED;
          addTrail();
        } else if (n.y < -0.5) {
          // СТОИМ НА ЗЕМЛЕ
          player.state = 'ground';
          if (iy < -0.5) { player.vy = -JUMP; player.state = 'free'; }
          else player.vy = Math.min(player.vy + GRAV, 0);
          player.vx = ix * WALK_SPEED;
        } else {
          // КАСАНИЕ СТЕНЫ/ПОТОЛКА без хватания — скользим
          player.state = 'contact';
          player.vy += GRAV;
          player.vx = ix * AIR_CONTROL;
        }
      } else {
        // СВОБОДНОЕ ПАДЕНИЕ
        player.state = 'free';
        player.vy = Math.min(player.vy + GRAV, TERMINAL);
        player.vx = ix * AIR_CONTROL;
      }
      player.x += player.vx;
      player.y += player.vy;
      resolvePlayer();
    }

    player.x = clamp(player.x, player.r, WORLD_W - player.r);
    player.y = clamp(player.y, player.r, WORLD_H - player.r);

    updateCamera();
    updateBugs();
    if (il > 0.1 || player.state === 'climb') player.legPhase += 0.35;
    else player.legPhase += 0.04;
  }

  function webStep(ix, iy) {
    player.vy = Math.min(player.vy + GRAV, TERMINAL);
    const ax = player.web.ax, ay = player.web.ay;
    let dx = player.x - ax, dy = player.y - ay;
    let d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    const tx = -ny, ty = nx;
    const pump = ix * tx + iy * ty;
    player.vx += tx * pump * WEB_PUMP;
    player.vy += ty * pump * WEB_PUMP;
    if (input.webHeld) player.web.len = Math.max(MIN_WEB, player.web.len - WEB_REEL);
    player.x += player.vx;
    player.y += player.vy;
    // ограничение длины паутины (маятник)
    dx = player.x - ax; dy = player.y - ay; d = Math.hypot(dx, dy);
    if (d > player.web.len) {
      const n2x = dx / d, n2y = dy / d;
      player.x = ax + n2x * player.web.len;
      player.y = ay + n2y * player.web.len;
      const vr = player.vx * n2x + player.vy * n2y;
      if (vr > 0) { player.vx -= n2x * vr; player.vy -= n2y * vr; }
    }
    player.vx *= 0.999; player.vy *= 0.999;
  }

  function addTrail() {
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(player.x - last.x, player.y - last.y) > 3) {
      trail.push({ x: player.x, y: player.y });
      if (trail.length > 420) trail.shift();
    }
  }

  function updateBugs() {
    for (let i = bugs.length - 1; i >= 0; i--) {
      const b = bugs[i];
      b.ph += 0.05;
      b.x += b.vx + Math.sin(b.ph) * 0.2;
      b.y += b.vy + Math.cos(b.ph * 0.7) * 0.15;
      b.x = clamp(b.x, 20, WORLD_W - 20);
      b.y = clamp(b.y, 180, WORLD_H - 40);
      if (Math.hypot(b.x - player.x, b.y - player.y) < player.r + 5) {
        bugs.splice(i, 1); score++; spawnBug();
      }
    }
  }

  // ===== Отрисовка =====
  function circle(cx, cy, r) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, GAME_H);
    g.addColorStop(0, '#1b2a4a'); g.addColorStop(0.6, '#2e4a6e'); g.addColorStop(1, '#3a5d77');
    ctx.fillStyle = g; ctx.fillRect(0, 0, GAME_W, GAME_H);
    // дальние холмы (параллакс)
    drawHills(-camX * 0.25, '#274a55', 220, 120, 46);
    drawHills(-camX * 0.45, '#1f3b44', 160, 140, 38);
  }
  function drawHills(baseOff, color, step, base, h) {
    ctx.fillStyle = color;
    const off = ((baseOff % step) + step) % step;
    for (let i = -1; i * step + off < GAME_W + step; i++) {
      const x = i * step + off;
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x + step / 2, base - h, x + step, base);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWorld() {
    for (const p of platforms) {
      ctx.fillStyle = '#3a2c22';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#4f7a3a';                 // мох сверху
      ctx.fillRect(p.x, p.y, p.w, 4);
      ctx.fillStyle = '#5e4534';                 // блик
      ctx.fillRect(p.x, p.y + 4, p.w, 2);
    }
    // узлы-цели паутины (белые блики по краям)
    ctx.fillStyle = 'rgba(220,235,255,0.5)';
    for (const p of platforms) {
      for (let sx = p.x + 10; sx < p.x + p.w - 4; sx += 44) ctx.fillRect(sx, p.y - 1, 1, 2);
    }
  }

  function drawTrail() {
    if (trail.length < 2) return;
    ctx.strokeStyle = 'rgba(230,240,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }

  function drawWeb() {
    if (player.state !== 'web' || !player.web) return;
    const ax = player.web.ax, ay = player.web.ay;
    ctx.strokeStyle = 'rgba(235,245,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(player.x, player.y); ctx.stroke();
    ctx.fillStyle = '#cfe8ff';
    ctx.fillRect(ax - 1, ay - 1, 2, 2);
  }

  function drawBugs() {
    for (const b of bugs) {
      ctx.fillStyle = '#d8e24a'; ctx.fillRect(b.x - 2, b.y - 1, 4, 2);
      ctx.fillStyle = '#000'; ctx.fillRect(b.x - 1, b.y - 2, 1, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(b.x - 3, b.y - 2, 1, 1); ctx.fillRect(b.x + 2, b.y - 2, 1, 1);
    }
  }

  function drawFireflies() {
    for (const f of fireflies) {
      f.ph += 0.02 * f.sp;
      const a = 0.25 + 0.5 * Math.abs(Math.sin(f.ph));
      ctx.fillStyle = 'rgba(255,240,160,' + a.toFixed(2) + ')';
      ctx.fillRect(f.x, f.y, 1, 1);
    }
  }

  function drawSpider() {
    const x = player.x, y = player.y, r = player.r, f = player.facing;
    // лёгкая тень
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x - r, y + r + 1, r * 2, 1);
    // ноги
    ctx.strokeStyle = '#15110f';
    ctx.lineWidth = 1;
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < 4; i++) {
        const ang = 0.5 + i * 0.42;
        const wob = Math.sin(player.legPhase + i * 0.9) * 0.18;
        const a = s > 0 ? ang + wob : Math.PI - ang - wob;
        const kx = x + Math.cos(a) * r * 1.6;
        const ky = y - 1 + Math.sin(a) * r * 1.2;
        const fx = x + Math.cos(a) * r * 3.0;
        const fy = y + Math.sin(a) * r * 2.4 + 1;
        ctx.beginPath(); ctx.moveTo(x + s * r * 0.6, y); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      }
    }
    // брюшко (оранжевое, как в Webbed)
    ctx.fillStyle = '#d9692b'; circle(x, y + 1, r * 0.95);
    ctx.fillStyle = '#b8511f'; circle(x, y + 1, r * 0.5);
    // головогрудь
    ctx.fillStyle = '#241c18'; circle(x, y - 1, r * 0.7);
    // глаза
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 2 * f, y - 2, 1, 1);
    ctx.fillRect(x - 1 * f, y - 1, 1, 1);
  }

  function render() {
    drawBackground();
    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));
    drawWorld();
    drawTrail();
    drawWeb();
    drawBugs();
    drawFireflies();
    drawSpider();
    ctx.restore();
    drawTouchUI();
  }

  function drawTouchUI() {
    if (joy) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(joy.cx, joy.cy, 9, 0, Math.PI * 2); ctx.fill();
    }
    const bx = GAME_W - 26, by = GAME_H - 26;
    ctx.strokeStyle = 'rgba(180,220,255,0.5)';
    ctx.beginPath(); ctx.arc(bx, by, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(180,220,255,0.85)';
    ctx.font = '5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('ПАУ', bx, by + 2);
    if (player.state === 'web') {
      ctx.strokeStyle = 'rgba(235,245,255,0.9)';
      ctx.beginPath(); ctx.arc(bx, by, 18, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // ===== Игровой цикл =====
  let started = false, last = performance.now(), acc = 0;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    acc += dt;
    while (acc >= 1 / 60) { step(); acc -= 1 / 60; }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ===== Преобразование координат экран -> игра =====
  function viewRect() {
    const rect = canvas.getBoundingClientRect();
    const A = GAME_W / GAME_H;
    let bw, bh, ox, oy;
    if (rect.width / rect.height > A) { bh = rect.height; bw = rect.height * A; }
    else { bw = rect.width; bh = rect.width / A; }
    ox = (rect.width - bw) / 2; oy = (rect.height - bh) / 2;
    return { left: rect.left, top: rect.top, bw, bh, ox, oy };
  }
  function toGame(clientX, clientY) {
    const v = viewRect();
    return {
      x: (clientX - v.left - v.ox) / v.bw * GAME_W,
      y: (clientY - v.top - v.oy) / v.bh * GAME_H,
    };
  }

  // ===== Сенсорное/мышиное управление =====
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) return;
    e.preventDefault();
    const g = toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      usingKeyboard = false;
      if (g.x < GAME_W / 2) {
        joy = { id: e.pointerId, ox: g.x, oy: g.y, cx: g.x, cy: g.y };
        input.jx = 0; input.jy = 0;
      } else {
        webPointerId = e.pointerId; input.webHeld = true;
        tryAttachWeb(g.x + camX, g.y + camY);
      }
    } else {
      webPointerId = e.pointerId; input.webHeld = true;
      tryAttachWeb(g.x + camX, g.y + camY);
    }
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!started) return;
    if (joy && e.pointerId === joy.id) {
      const g = toGame(e.clientX, e.clientY);
      let dx = g.x - joy.ox, dy = g.y - joy.oy;
      const len = Math.hypot(dx, dy), max = 22;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joy.cx = joy.ox + dx; joy.cy = joy.oy + dy;
      input.jx = dx / max; input.jy = dy / max;
    }
  });

  function endPointer(e) {
    if (joy && e.pointerId === joy.id) { joy = null; input.jx = 0; input.jy = 0; }
    if (webPointerId === e.pointerId) { webPointerId = null; input.webHeld = false; detachWeb(); }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // ===== Клавиатура (компьютер) =====
  window.addEventListener('keydown', (e) => {
    if (!started) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { keys.left = true; usingKeyboard = true; }
    if (k === 'arrowright' || k === 'd') { keys.right = true; usingKeyboard = true; }
    if (k === 'arrowup' || k === 'w') { keys.up = true; usingKeyboard = true; }
    if (k === 'arrowdown' || k === 's') { keys.down = true; usingKeyboard = true; }
    if (k === ' ') {
      if (player.state === 'web') detachWeb();
      else if (player.state === 'climb' || player.state === 'ground') { player.vy = -JUMP; player.state = 'free'; }
    }
    if (k === 'r') { player.x = SPAWN.x; player.y = SPAWN.y; player.vx = 0; player.vy = 0; player.web = null; player.state = 'free'; }
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
  });

  // ===== Старт =====
  const startBtn = document.getElementById('start-btn');
  const startScreen = document.getElementById('start-screen');
  startBtn.addEventListener('click', () => {
    startScreen.style.display = 'none';
    started = true;
  });

  // ===== HUD =====
  const hudState = document.getElementById('hud-state');
  const hudScore = document.getElementById('hud-score');
  const STATE_NAMES = {
    free: 'Свободное падение', ground: 'На земле',
    climb: 'Лазание', contact: 'Цепляние', web: 'На паутине',
  };
  setInterval(() => {
    if (!started) return;
    hudState.textContent = STATE_NAMES[player.state] || player.state;
    hudScore.textContent = 'Поймано: ' + score;
  }, 120);

})();
