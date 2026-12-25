import { useEffect, useRef } from 'react';

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  layer: 0 | 1 | 2;
  alpha: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface Snowball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  specks: Array<{ a: number; d: number; r: number }>;
  stackedOnId: number | null;
}

interface SnowmanState {
  active: boolean;
  baseX: number;
  baseY: number;
  vx: number;
  tilt: number;
  tiltVel: number;
  radii: [number, number, number];
  scarfWave: number;
}

interface WinterCanvasProps {
  /** Height reserved at the bottom for the message composer box */
  composerOffsetPx: number;
  /** Color theme so flakes/highlights look crisp in both dark & light mode */
  theme: 'dark' | 'light';
}

const MAX_PILE_HEIGHT = 26;
const MIN_BALL_R = 11;
const MAX_BALL_R = 24;
const HIT_PADDING_PX = 14;
const PILE_CANVAS_HEIGHT = 96;

function makeSpecks(): Array<{ a: number; d: number; r: number }> {
  return Array.from({ length: 7 }, () => ({
    a: Math.random() * Math.PI * 2,
    d: 0.25 + Math.random() * 0.55,
    r: 1.1 + Math.random() * 1.4,
  }));
}

export function WinterCanvas({ composerOffsetPx, theme }: WinterCanvasProps) {
  const snowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitLayerRef = useRef<HTMLDivElement | null>(null);
  const bankHitRef = useRef<HTMLDivElement | null>(null);
  const ballHitRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const snowmanHitRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const snowCanvas = snowCanvasRef.current;
    const pileCanvas = pileCanvasRef.current;
    const hitLayer = hitLayerRef.current;
    const bankHit = bankHitRef.current;
    if (!snowCanvas || !pileCanvas || !hitLayer || !bankHit) return;

    const snowCtx = snowCanvas.getContext('2d');
    const pileCtx = pileCanvas.getContext('2d');
    if (!snowCtx || !pileCtx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const lowEnd =
      (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2;

    let width = 1;
    let height = 1;
    const pileHeight = PILE_CANVAS_HEIGHT;
    let dpr = 1;
    let pileCols = 48;
    let snowPile: Float32Array = new Float32Array(pileCols);

    let flakes: Flake[] = [];
    const puffs: Puff[] = [];
    let balls: Snowball[] = [];
    let nextBallId = 1;
    let snowman: SnowmanState = {
      active: false,
      baseX: 80,
      baseY: 0,
      vx: 0,
      tilt: 0,
      tiltVel: 0,
      radii: [18, 13.5, 10],
      scarfWave: 0,
    };

    const prevUserSelect = {
      userSelect: '',
      webkitUserSelect: '',
      locked: false,
    };

    const lockTextSelection = () => {
      if (prevUserSelect.locked) return;
      const rootStyle = document.documentElement.style;
      prevUserSelect.userSelect = rootStyle.userSelect;
      prevUserSelect.webkitUserSelect = rootStyle.getPropertyValue('-webkit-user-select');
      rootStyle.userSelect = 'none';
      rootStyle.setProperty('-webkit-user-select', 'none');
      prevUserSelect.locked = true;
      window.getSelection()?.removeAllRanges();
    };

    const unlockTextSelection = () => {
      if (!prevUserSelect.locked) return;
      const rootStyle = document.documentElement.style;
      rootStyle.userSelect = prevUserSelect.userSelect;
      if (prevUserSelect.webkitUserSelect) {
        rootStyle.setProperty('-webkit-user-select', prevUserSelect.webkitUserSelect);
      } else {
        rootStyle.removeProperty('-webkit-user-select');
      }
      prevUserSelect.locked = false;
    };

    const syncDebugState = () => {
      hitLayer.dataset.snowman = snowman.active ? 'true' : 'false';
      hitLayer.dataset.ballCount = String(balls.length);
      if (balls[0]) {
        hitLayer.dataset.ball0R = balls[0].r.toFixed(2);
        hitLayer.dataset.ball0Angle = balls[0].angle.toFixed(3);
      }
    };

    const seedPile = () => {
      snowPile = new Float32Array(pileCols);
      for (let i = 0; i < pileCols; i += 1) {
        const t = i / (pileCols - 1);
        snowPile[i] = 10 + Math.sin(t * Math.PI) * 6 + Math.cos(t * 7.2) * 1.8;
      }
    };

    const seedBalls = () => {
      balls = [
        {
          id: nextBallId++,
          x: Math.max(36, width * 0.24),
          y: pileHeight - MIN_BALL_R - 4,
          vx: 0,
          vy: 0,
          r: MIN_BALL_R,
          angle: 0,
          specks: makeSpecks(),
          stackedOnId: null,
        },
      ];
      snowman.active = false;
      syncDebugState();
    };

    const createFlake = (randomY: boolean): Flake => {
      const layerRoll = Math.random();
      const layer: 0 | 1 | 2 = layerRoll < 0.45 ? 0 : layerRoll < 0.8 ? 1 : 2;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -6 - Math.random() * 20,
        r:
          layer === 0
            ? 1.0 + Math.random() * 0.9
            : layer === 1
              ? 1.8 + Math.random() * 1.2
              : 2.8 + Math.random() * 1.4,
        speedY:
          layer === 0
            ? 14 + Math.random() * 10
            : layer === 1
              ? 26 + Math.random() * 16
              : 42 + Math.random() * 20,
        driftAmp: layer === 0 ? 8 : layer === 1 ? 15 : 22,
        driftFreq: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        layer,
        alpha: layer === 0 ? 0.28 : layer === 1 ? 0.48 : 0.7,
      };
    };

    const seedFlakes = () => {
      const areaFactor = Math.max(0.55, Math.min(1.4, (width * height) / 90_000));
      const baseCount = lowEnd ? 34 : 74;
      const targetCount = Math.round(baseCount * areaFactor);
      flakes = Array.from({ length: targetCount }, () => createFlake(true));
    };

    const resize = () => {
      const parent = snowCanvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(120, rect.width);
      height = Math.max(120, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      snowCanvas.width = Math.floor(width * dpr);
      snowCanvas.height = Math.floor(height * dpr);
      snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      pileCanvas.width = Math.floor(width * dpr);
      pileCanvas.height = Math.floor(pileHeight * dpr);
      pileCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const newCols = Math.max(28, Math.floor(width / 6));
      if (newCols !== pileCols || snowPile.length === 0) {
        pileCols = newCols;
        seedPile();
      }
      if (balls.length === 0 && !snowman.active) {
        seedBalls();
      } else {
        for (const b of balls) {
          b.x = Math.max(b.r + 4, Math.min(width - b.r - 4, b.x));
        }
        snowman.baseX = Math.max(30, Math.min(width - 30, snowman.baseX));
      }
      seedFlakes();
    };

    const spawnPuffs = (x: number, y: number, count: number, vxBias = 0) => {
      if (puffs.length > 90) return;
      for (let i = 0; i < count; i += 1) {
        puffs.push({
          x,
          y,
          vx: vxBias + (Math.random() - 0.5) * 65,
          vy: -25 - Math.random() * 55,
          r: 1.5 + Math.random() * 2.2,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
        });
      }
    };

    const samplePileAt = (x: number): number => {
      const idx = Math.max(0, Math.min(pileCols - 1, Math.round((x / width) * (pileCols - 1))));
      return snowPile[idx] ?? 0;
    };

    const brushPileAt = (x: number, radiusPx: number, strength: number): number => {
      const center = (x / width) * (pileCols - 1);
      const span = Math.max(2, Math.round((radiusPx / width) * pileCols));
      let collected = 0;
      for (
        let i = Math.max(0, Math.floor(center - span));
        i <= Math.min(pileCols - 1, Math.ceil(center + span));
        i += 1
      ) {
        const dist = Math.abs(i - center) / span;
        if (dist <= 1) {
          const drop = (1 - dist * dist) * strength;
          const prev = snowPile[i];
          const next = Math.max(1.5, prev - drop);
          collected += prev - next;
          snowPile[i] = next;
        }
      }
      return collected;
    };

    // Drag/brush interaction state
    let dragMode: 'none' | 'ball' | 'brush' | 'snowman' = 'none';
    let draggedBall: Snowball | null = null;
    let activeCaptureEl: HTMLElement | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastBrushX = 0;
    let pointerId: number | null = null;

    const getLocalPos = (e: PointerEvent) => {
      const rect = hitLayer.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const setCursorGrabbing = (grabbing: boolean) => {
      for (const el of ballHitRefs.current) {
        if (el) el.style.cursor = grabbing ? 'grabbing' : 'grab';
      }
      if (snowmanHitRef.current) {
        snowmanHitRef.current.style.cursor = grabbing ? 'grabbing' : 'grab';
      }
      bankHit.style.cursor = grabbing ? 'grabbing' : 'grab';
    };

    const beginDrag = (e: PointerEvent, el: HTMLElement) => {
      e.preventDefault();
      e.stopPropagation();
      lockTextSelection();
      pointerId = e.pointerId;
      activeCaptureEl = el;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in tests may not originate from an active pointer
      }
      setCursorGrabbing(true);
    };

    const onSnowmanPointerDown = (e: PointerEvent) => {
      if (!snowman.active) return;
      const { x, y } = getLocalPos(e);
      dragMode = 'snowman';
      lastPointerX = x;
      lastPointerY = y;
      beginDrag(e, snowmanHitRef.current ?? bankHit);
    };

    const onBallPointerDown = (ballIndex: number) => (e: PointerEvent) => {
      const ball = balls[ballIndex];
      if (!ball) return;
      const { x, y } = getLocalPos(e);
      dragMode = 'ball';
      draggedBall = ball;
      ball.stackedOnId = null;
      ball.vx = 0;
      ball.vy = 0;
      lastPointerX = x;
      lastPointerY = y;
      beginDrag(e, ballHitRefs.current[ballIndex] ?? bankHit);
    };

    const onBankPointerDown = (e: PointerEvent) => {
      const { x, y } = getLocalPos(e);
      // Fallback hit test if pointer started right near a ball/snowman edge on the bank
      if (snowman.active && Math.abs(x - snowman.baseX) <= snowman.radii[0] + HIT_PADDING_PX) {
        dragMode = 'snowman';
        lastPointerX = x;
        lastPointerY = y;
        beginDrag(e, bankHit);
        return;
      }

      for (let i = balls.length - 1; i >= 0; i -= 1) {
        const b = balls[i];
        const dx = x - b.x;
        const dy = y - b.y;
        const hitR = b.r + HIT_PADDING_PX;
        if (dx * dx + dy * dy <= hitR * hitR) {
          dragMode = 'ball';
          draggedBall = b;
          b.stackedOnId = null;
          b.vx = 0;
          b.vy = 0;
          lastPointerX = x;
          lastPointerY = y;
          beginDrag(e, bankHit);
          return;
        }
      }

      dragMode = 'brush';
      lastBrushX = x;
      lastPointerX = x;
      lastPointerY = y;
      beginDrag(e, bankHit);
      const removed = brushPileAt(x, 22, 4.5);
      if (removed > 0.4) spawnPuffs(x, pileHeight - samplePileAt(x), 4);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragMode === 'none' || e.pointerId !== pointerId) return;
      e.preventDefault();
      const { x, y } = getLocalPos(e);
      const dx = x - lastPointerX;
      const dy = y - lastPointerY;

      if (dragMode === 'snowman') {
        snowman.vx += dx * 2.2;
        snowman.tiltVel += dx * 0.04;
        snowman.baseX = Math.max(26, Math.min(width - 26, snowman.baseX + dx * 0.55));
        if (Math.abs(dx) > 2) spawnPuffs(snowman.baseX, pileHeight - 6, 2, dx * 4);
      } else if (dragMode === 'ball' && draggedBall) {
        draggedBall.x = Math.max(draggedBall.r + 3, Math.min(width - draggedBall.r - 3, x));
        draggedBall.y = Math.max(draggedBall.r + 4, Math.min(pileHeight - draggedBall.r, y));
        draggedBall.vx = dx * 8;
        draggedBall.vy = dy * 4;
        // True rolling rotation proportional to distance moved
        draggedBall.angle += dx / Math.max(8, draggedBall.r);
        // Grow smoothly as the snowball rolls along the snow bank
        const groundY = pileHeight - samplePileAt(draggedBall.x);
        if (draggedBall.y + draggedBall.r >= groundY - 8 && Math.abs(dx) > 0.5) {
          const collected = brushPileAt(draggedBall.x, draggedBall.r * 0.9, Math.abs(dx) * 0.08);
          const growth = Math.min(0.32, Math.abs(dx) * 0.015 + collected * 0.05);
          draggedBall.r = Math.min(MAX_BALL_R, draggedBall.r + growth);
          if (Math.random() < 0.45) spawnPuffs(draggedBall.x, groundY, 1, -dx * 2);
        }
        syncDebugState();
      } else if (dragMode === 'brush') {
        const dist = Math.abs(x - lastBrushX);
        if (dist > 3) {
          const removed = brushPileAt(x, 22, 4.2);
          if (removed > 0.3) spawnPuffs(x, pileHeight - samplePileAt(x), 3, dx * 3);
          lastBrushX = x;
        }
      }

      lastPointerX = x;
      lastPointerY = y;
    };

    const endDrag = (e: PointerEvent) => {
      if (dragMode === 'none' || e.pointerId !== pointerId) return;

      if (dragMode === 'ball' && draggedBall) {
        // Check if dropped onto another snowball (or stacked tower) to build the 3-ball snowman
        const target = balls.find((other) => {
          if (other.id === draggedBall!.id) return false;
          const horizOk = Math.abs(other.x - draggedBall!.x) < other.r + draggedBall!.r + 10;
          const aboveOk = draggedBall!.y <= other.y + other.r * 0.5;
          return horizOk && aboveOk;
        });

        if (target && balls.length >= 2) {
          const hasExistingStack = balls.some((b) => b.stackedOnId !== null);
          if (
            balls.length >= 3 &&
            (hasExistingStack || balls.filter((b) => Math.abs(b.x - target.x) < 70).length >= 2)
          ) {
            const sorted = [...balls].sort((a, b) => b.r - a.r);
            snowman = {
              active: true,
              baseX: Math.max(30, Math.min(width - 30, target.x)),
              baseY: pileHeight,
              vx: 0,
              tilt: 0,
              tiltVel: (draggedBall.x - target.x) * 0.012,
              radii: [
                Math.min(20, Math.max(16, sorted[0]?.r ?? 18)),
                Math.min(15, Math.max(12, sorted[1]?.r ?? 13.5)),
                Math.min(11.5, Math.max(9.5, sorted[2]?.r ?? 10)),
              ],
              scarfWave: 0,
            };
            balls = [];
            spawnPuffs(snowman.baseX, pileHeight - 36, 14);
          } else {
            // Perch this snowball cleanly on top of the target snowball
            draggedBall.stackedOnId = target.id;
            draggedBall.x = target.x;
            draggedBall.y = target.y - target.r - draggedBall.r * 0.72;
            draggedBall.vx = 0;
            draggedBall.vy = 0;
          }
        }
      }

      // Spawn a fresh small snowball whenever fewer than 3 exist and snowman isn't built yet
      if (!snowman.active && balls.length < 3) {
        const spawnX =
          lastPointerX < width * 0.5
            ? Math.min(width - 30, Math.max(width * 0.65, width - 56))
            : Math.max(30, Math.min(width * 0.35, 56));
        const safeX = balls.every((b) => Math.abs(b.x - spawnX) > 30)
          ? spawnX
          : Math.max(28, Math.min(width - 28, width * 0.5 + (Math.random() - 0.5) * 40));

        balls.push({
          id: nextBallId++,
          x: safeX,
          y: pileHeight - MIN_BALL_R - 4,
          vx: 0,
          vy: 0,
          r: MIN_BALL_R,
          angle: 0,
          specks: makeSpecks(),
          stackedOnId: null,
        });
      }

      if (activeCaptureEl && pointerId !== null) {
        try {
          if (activeCaptureEl.hasPointerCapture(pointerId)) {
            activeCaptureEl.releasePointerCapture(pointerId);
          }
        } catch {
          // Ignore
        }
      }
      activeCaptureEl = null;
      dragMode = 'none';
      draggedBall = null;
      pointerId = null;
      setCursorGrabbing(false);
      unlockTextSelection();
      syncDebugState();
    };

    const drawSnowball = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      angle: number,
      specks: Snowball['specks'],
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.12, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.68, theme === 'dark' ? '#dfe7ef' : '#eff4f8');
      grad.addColorStop(1, theme === 'dark' ? '#b3c1cf' : '#c6d2df');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme === 'dark' ? 'rgba(130, 148, 168, 0.38)' : 'rgba(110, 130, 152, 0.28)';
      for (const s of specks) {
        ctx.beginPath();
        ctx.arc(Math.cos(s.a) * s.d * r, Math.sin(s.a) * s.d * r, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawSnowman = (ctx: CanvasRenderingContext2D) => {
      const [r0, r1, r2] = snowman.radii;
      const groundY = pileHeight - samplePileAt(snowman.baseX) * 0.6;

      ctx.save();
      ctx.translate(snowman.baseX, groundY);
      ctx.rotate(snowman.tilt);

      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, -1, r0 * 0.95, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      const y0 = -r0 + 2;
      const y1 = y0 - r0 - r1 * 0.68;
      const y2 = y1 - r1 - r2 * 0.68;

      drawSnowball(ctx, 0, y0, r0, 0, []);
      drawSnowball(ctx, 0, y1, r1, 0, []);

      ctx.fillStyle = '#25282c';
      for (const by of [y1 - 3, y1 + 4]) {
        ctx.beginPath();
        ctx.arc(0, by, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const neckY = y1 - r1 + 1.5;
      ctx.fillStyle = '#3d7b59';
      ctx.beginPath();
      ctx.roundRect(-r2 * 1.15, neckY - 3, r2 * 2.3, 6.5, 3);
      ctx.fill();
      ctx.fillStyle = '#e8dec8';
      ctx.fillRect(-r2 * 0.85, neckY - 0.5, r2 * 1.7, 1.6);
      const wave = Math.sin(snowman.scarfWave) * 2.5;
      ctx.fillStyle = '#3d7b59';
      ctx.beginPath();
      ctx.moveTo(r2 * 0.4, neckY + 2);
      ctx.quadraticCurveTo(r2 * 0.9 + wave, neckY + 8, r2 * 0.55 + wave, neckY + 17);
      ctx.lineTo(r2 * 0.05 + wave, neckY + 16);
      ctx.quadraticCurveTo(r2 * 0.35 + wave * 0.5, neckY + 8, 0, neckY + 2);
      ctx.closePath();
      ctx.fill();

      drawSnowball(ctx, 0, y2, r2, 0, []);

      ctx.fillStyle = '#1f2226';
      ctx.beginPath();
      ctx.arc(-3.6, y2 - 2.2, 1.35, 0, Math.PI * 2);
      ctx.arc(3.6, y2 - 2.2, 1.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d97a38';
      ctx.beginPath();
      ctx.moveTo(0, y2 - 0.2);
      ctx.lineTo(7.5, y2 + 1.3);
      ctx.lineTo(0, y2 + 2.6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#25282c';
      for (let i = -2; i <= 2; i += 1) {
        const sx = i * 2.2;
        const sy = y2 + 4.8 + (i * i === 4 ? -1.1 : i === 0 ? 0.5 : 0);
        ctx.beginPath();
        ctx.arc(sx, sy, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const syncHitTargets = () => {
      for (let i = 0; i < 3; i += 1) {
        const el = ballHitRefs.current[i];
        const b = balls[i];
        if (!el) continue;
        if (!b) {
          el.style.display = 'none';
          continue;
        }
        const hitR = b.r + HIT_PADDING_PX;
        const size = hitR * 2;
        el.style.display = 'block';
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.transform = `translate3d(${(b.x - hitR).toFixed(1)}px, ${(b.y - hitR).toFixed(1)}px, 0)`;
      }

      const smEl = snowmanHitRef.current;
      if (smEl) {
        if (!snowman.active) {
          smEl.style.display = 'none';
        } else {
          const [r0, r1, r2] = snowman.radii;
          const totalH = (r0 + r1 + r2) * 1.85 + 16;
          const hitW = (r0 + HIT_PADDING_PX) * 2;
          const groundY = pileHeight - samplePileAt(snowman.baseX) * 0.6;
          smEl.style.display = 'block';
          smEl.style.width = `${hitW}px`;
          smEl.style.height = `${totalH}px`;
          smEl.style.transform = `translate3d(${(snowman.baseX - hitW / 2).toFixed(1)}px, ${(groundY - totalH + 4).toFixed(1)}px, 0)`;
        }
      }
    };

    const drawPile = () => {
      pileCtx.clearRect(0, 0, width, pileHeight);

      pileCtx.beginPath();
      pileCtx.moveTo(0, pileHeight);
      for (let i = 0; i < pileCols; i += 1) {
        const x = (i / (pileCols - 1)) * width;
        const y = pileHeight - snowPile[i];
        if (i === 0) pileCtx.lineTo(x, y);
        else {
          const prevX = ((i - 1) / (pileCols - 1)) * width;
          const prevY = pileHeight - snowPile[i - 1];
          const midX = (prevX + x) * 0.5;
          pileCtx.quadraticCurveTo(prevX, prevY, midX, (prevY + y) * 0.5);
        }
      }
      pileCtx.lineTo(width, pileHeight);
      pileCtx.closePath();

      const bankGrad = pileCtx.createLinearGradient(0, pileHeight - MAX_PILE_HEIGHT, 0, pileHeight);
      if (theme === 'dark') {
        bankGrad.addColorStop(0, 'rgba(232, 240, 248, 0.92)');
        bankGrad.addColorStop(1, 'rgba(182, 198, 214, 0.82)');
      } else {
        bankGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        bankGrad.addColorStop(1, 'rgba(218, 228, 238, 0.92)');
      }
      pileCtx.fillStyle = bankGrad;
      pileCtx.fill();

      pileCtx.strokeStyle = theme === 'dark' ? 'rgba(255,255,255,0.45)' : 'rgba(170,188,206,0.6)';
      pileCtx.lineWidth = 1;
      pileCtx.stroke();

      for (const b of balls) {
        drawSnowball(pileCtx, b.x, b.y, b.r, b.angle, b.specks);
      }

      if (snowman.active) {
        drawSnowman(pileCtx);
      }

      for (const p of puffs) {
        const a = Math.max(0, 1 - p.life / p.maxLife);
        pileCtx.fillStyle = `rgba(240, 246, 252, ${a * 0.85})`;
        pileCtx.beginPath();
        pileCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        pileCtx.fill();
      }

      syncHitTargets();
    };

    const drawStaticReducedMotion = () => {
      snowCtx.clearRect(0, 0, width, height);
      snowCtx.fillStyle =
        theme === 'dark' ? 'rgba(235, 242, 250, 0.35)' : 'rgba(130, 152, 178, 0.35)';
      for (let i = 0; i < Math.min(20, flakes.length); i += 1) {
        const f = flakes[i];
        snowCtx.beginPath();
        snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        snowCtx.fill();
      }
      drawPile();
    };

    resize();
    window.addEventListener('resize', resize);
    const ro = new ResizeObserver(resize);
    if (snowCanvas.parentElement) ro.observe(snowCanvas.parentElement);

    const ballHandlers = [0, 1, 2].map((idx) => onBallPointerDown(idx));
    const ballNodes = [...ballHitRefs.current];
    ballHandlers.forEach((handler, idx) => {
      ballNodes[idx]?.addEventListener('pointerdown', handler);
    });
    const smHit = snowmanHitRef.current;
    smHit?.addEventListener('pointerdown', onSnowmanPointerDown);
    bankHit.addEventListener('pointerdown', onBankPointerDown);

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;
    let slowFrames = 0;

    const tick = (now: number) => {
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (dt > 0.036) {
        slowFrames += 1;
        if (slowFrames > 40 && flakes.length > 22) {
          flakes = flakes.slice(0, Math.floor(flakes.length * 0.72));
          slowFrames = 0;
        }
      }

      // 1. Snowfall behind messages
      snowCtx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speedY * dt;
        const drift = Math.sin(elapsed * f.driftFreq + f.phase) * f.driftAmp * dt;
        f.x += drift;
        if (f.x < -6) f.x = width + 6;
        if (f.x > width + 6) f.x = -6;
        if (f.y > height + 6) {
          const idx = Math.max(0, Math.min(pileCols - 1, Math.floor((f.x / width) * pileCols)));
          if (snowPile[idx] < MAX_PILE_HEIGHT) {
            snowPile[idx] += f.layer === 2 ? 0.14 : 0.07;
          }
          f.y = -6;
          f.x = Math.random() * width;
        }

        snowCtx.fillStyle =
          theme === 'dark'
            ? `rgba(236, 242, 249, ${f.alpha})`
            : `rgba(116, 138, 162, ${f.alpha * 0.65})`;
        snowCtx.beginPath();
        snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        snowCtx.fill();
      }

      for (let i = 1; i < pileCols - 1; i += 1) {
        snowPile[i] = snowPile[i] * 0.992 + ((snowPile[i - 1] + snowPile[i + 1]) * 0.5) * 0.008;
      }

      // 2. Snowball physics (gravity, bounce, rolling friction, and stacked tower alignment)
      for (const b of balls) {
        if (b === draggedBall) continue;
        if (b.stackedOnId !== null) {
          const base = balls.find((other) => other.id === b.stackedOnId);
          if (base) {
            b.x = base.x;
            b.y = base.y - base.r - b.r * 0.72;
            continue;
          }
          b.stackedOnId = null;
        }
        b.vy += 460 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        const groundY = pileHeight - Math.max(4, samplePileAt(b.x) * 0.45);
        if (b.y + b.r >= groundY) {
          b.y = groundY - b.r;
          b.vy = Math.abs(b.vy) > 65 ? -b.vy * 0.28 : 0;
          b.vx *= Math.pow(0.08, dt);
          if (Math.abs(b.vx) > 2) {
            b.angle += (b.vx * dt) / Math.max(8, b.r);
            b.r = Math.min(MAX_BALL_R, b.r + Math.abs(b.vx * dt) * 0.006);
          }
        }
        if (b.x < b.r + 2) {
          b.x = b.r + 2;
          b.vx = Math.abs(b.vx) * 0.4;
        } else if (b.x > width - b.r - 2) {
          b.x = width - b.r - 2;
          b.vx = -Math.abs(b.vx) * 0.4;
        }
      }

      // 3. Snowman spring wobble & push physics
      if (snowman.active) {
        snowman.scarfWave += dt * 3.1;
        if (dragMode !== 'snowman') {
          snowman.baseX += snowman.vx * dt;
          snowman.vx *= Math.pow(0.05, dt);
          if (snowman.baseX < 26) {
            snowman.baseX = 26;
            snowman.vx = Math.abs(snowman.vx) * 0.35;
            snowman.tiltVel += 0.9;
          } else if (snowman.baseX > width - 26) {
            snowman.baseX = width - 26;
            snowman.vx = -Math.abs(snowman.vx) * 0.35;
            snowman.tiltVel -= 0.9;
          }
        }
        snowman.tiltVel += -snowman.tilt * 26 * dt;
        snowman.tiltVel *= Math.pow(0.09, dt);
        snowman.tilt = Math.max(-0.32, Math.min(0.32, snowman.tilt + snowman.tiltVel * dt));
      }

      // 4. Puffs
      for (let i = puffs.length - 1; i >= 0; i -= 1) {
        const p = puffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        p.vy += 180 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      drawPile();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) {
        paused = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      } else {
        paused = false;
        lastTime = performance.now();
        if (reducedMotion) drawStaticReducedMotion();
        else rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);

    if (reducedMotion) {
      drawStaticReducedMotion();
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      unlockTextSelection();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
      ballHandlers.forEach((handler, idx) => {
        ballNodes[idx]?.removeEventListener('pointerdown', handler);
      });
      smHit?.removeEventListener('pointerdown', onSnowmanPointerDown);
      bankHit.removeEventListener('pointerdown', onBankPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, [theme]);

  return (
    <>
      {/* Layer 1: Passive snowfall behind chat messages — never intercepts input */}
      <canvas
        ref={snowCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      />

      {/* Layer 2: Snow bank, snowballs, and snowman visuals rendered above bottom chat padding */}
      <canvas
        ref={pileCanvasRef}
        aria-label="Interactive winter snow pile"
        style={{ bottom: `${composerOffsetPx}px`, height: `${PILE_CANVAS_HEIGHT}px` }}
        className="pointer-events-none absolute left-0 right-0 z-[15] w-full"
      />

      {/* Layer 3: Non-blocking hit targets ONLY over snow bank, snowballs, and snowman */}
      <div
        ref={hitLayerRef}
        style={{ bottom: `${composerOffsetPx}px`, height: `${PILE_CANVAS_HEIGHT}px` }}
        className="pointer-events-none absolute left-0 right-0 z-[16] w-full select-none"
      >
        {/* Bottom snow bank brush strip */}
        <div
          ref={bankHitRef}
          data-winter-hit="bank"
          aria-label="Brush snow bank"
          className="pointer-events-auto absolute bottom-0 left-0 right-0 h-[30px] touch-none cursor-grab"
        />

        {/* Up to 3 draggable snowball hit handles (larger hit radius than drawn ball) */}
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            ref={(el) => {
              ballHitRefs.current[idx] = el;
            }}
            data-winter-hit="ball"
            data-ball-index={idx}
            aria-label={`Drag snowball ${idx + 1}`}
            style={{ display: 'none' }}
            className="pointer-events-auto absolute top-0 left-0 rounded-full touch-none cursor-grab"
          />
        ))}

        {/* Completed snowman push handle */}
        <div
          ref={snowmanHitRef}
          data-winter-hit="snowman"
          aria-label="Push snowman"
          style={{ display: 'none' }}
          className="pointer-events-auto absolute top-0 left-0 rounded-[12px] touch-none cursor-grab"
        />
      </div>
    </>
  );
}
