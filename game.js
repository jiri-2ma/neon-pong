(() => {
  'use strict';

  const canvas = document.getElementById('pong');
  const ctx = canvas.getContext('2d');

  // Canvas size
  const W = 800;
  const H = 500;
  canvas.width = W;
  canvas.height = H;

  // Colors
  const COLOR_BG = '#0a0a0a';
  const COLOR_P1 = '#00ffff'; // cyan
  const COLOR_P2 = '#ff00ff'; // magenta
  const COLOR_BALL = '#ffffff';
  const COLOR_LINE = '#333333';
  const COLOR_TEXT = '#ffffff';

  // Game constants
  const PADDLE_W = 12;
  const PADDLE_H = 80;
  const PADDLE_MARGIN = 20;
  const PADDLE_SPEED = 400; // px/s
  const BALL_SIZE = 10;
  const BALL_SPEED_INITIAL = 350; // px/s
  const BALL_SPEED_INCREMENT = 20; // per paddle hit
  const BALL_MAX_SPEED = 700;
  const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60 degrees
  const WIN_SCORE = 7;
  const SCORED_PAUSE = 1.2; // seconds
  const TRAIL_LENGTH = 8;

  // AI
  const AI_REACTION_SPEED = 0.85; // fraction of paddle speed
  const AI_ERROR_MARGIN = 30; // px of imperfection

  // State
  let state = 'menu'; // menu | playing | paused | scored | gameover
  let mode = null; // '1p' | '2p'
  let menuSelection = 0; // 0 = 1P, 1 = 2P

  // Game objects
  let ball, p1, p2, score, scoredTimer, lastServedTo;

  // Ball trail
  let trail = [];

  // Input tracking
  const keys = {};

  // Delta time
  let lastTime = 0;

  function resetBall(serveDirection) {
    const angle = (Math.random() * 0.8 - 0.4); // random angle -0.4 to 0.4 rad
    const speed = BALL_SPEED_INITIAL;
    const dir = serveDirection || (Math.random() < 0.5 ? 1 : -1);
    ball = {
      x: W / 2,
      y: H / 2,
      vx: dir * speed * Math.cos(angle),
      vy: speed * Math.sin(angle),
      speed: speed,
    };
    trail = [];
  }

  function resetPaddles() {
    p1 = { x: PADDLE_MARGIN, y: H / 2 - PADDLE_H / 2 };
    p2 = { x: W - PADDLE_MARGIN - PADDLE_W, y: H / 2 - PADDLE_H / 2 };
  }

  function startGame(selectedMode) {
    mode = selectedMode;
    score = { p1: 0, p2: 0 };
    resetPaddles();
    resetBall();
    lastServedTo = null;
    state = 'playing';
  }

  // --- Input ---

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (state === 'menu') {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        menuSelection = 0;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        menuSelection = 1;
      } else if (e.code === 'Enter' || e.code === 'Space') {
        startGame(menuSelection === 0 ? '1p' : '2p');
      }
    } else if (state === 'playing') {
      if (e.code === 'Escape') {
        state = 'paused';
      }
    } else if (state === 'paused') {
      if (e.code === 'Escape') {
        state = 'playing';
      } else if (e.code === 'KeyQ') {
        state = 'menu';
        menuSelection = 0;
      }
    } else if (state === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') {
        startGame(mode);
      } else if (e.code === 'KeyQ') {
        state = 'menu';
        menuSelection = 0;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // --- Update ---

  function updatePaddles(dt) {
    // Player 1: W/S
    if (keys['KeyW']) p1.y -= PADDLE_SPEED * dt;
    if (keys['KeyS']) p1.y += PADDLE_SPEED * dt;

    // Player 2 or AI
    if (mode === '2p') {
      if (keys['ArrowUp']) p2.y -= PADDLE_SPEED * dt;
      if (keys['ArrowDown']) p2.y += PADDLE_SPEED * dt;
    } else {
      updateAI(dt);
    }

    // Clamp paddles
    p1.y = Math.max(0, Math.min(H - PADDLE_H, p1.y));
    p2.y = Math.max(0, Math.min(H - PADDLE_H, p2.y));
  }

  function updateAI(dt) {
    const paddleCenter = p2.y + PADDLE_H / 2;
    // Only react when ball is moving toward AI
    let targetY = H / 2;
    if (ball.vx > 0) {
      targetY = ball.y + (Math.random() - 0.5) * AI_ERROR_MARGIN;
    } else {
      // Drift toward center when ball is moving away
      targetY = H / 2;
    }

    const diff = targetY - paddleCenter;
    const moveSpeed = PADDLE_SPEED * AI_REACTION_SPEED;

    if (Math.abs(diff) > 10) {
      if (diff > 0) {
        p2.y += Math.min(moveSpeed * dt, diff);
      } else {
        p2.y -= Math.min(moveSpeed * dt, -diff);
      }
    }
  }

  function updateBall(dt) {
    // Store trail position
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > TRAIL_LENGTH) trail.shift();

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Top/bottom wall bounce
    if (ball.y - BALL_SIZE / 2 <= 0) {
      ball.y = BALL_SIZE / 2;
      ball.vy = Math.abs(ball.vy);
    } else if (ball.y + BALL_SIZE / 2 >= H) {
      ball.y = H - BALL_SIZE / 2;
      ball.vy = -Math.abs(ball.vy);
    }

    // Paddle collision - P1 (left)
    if (
      ball.vx < 0 &&
      ball.x - BALL_SIZE / 2 <= p1.x + PADDLE_W &&
      ball.x + BALL_SIZE / 2 >= p1.x &&
      ball.y >= p1.y &&
      ball.y <= p1.y + PADDLE_H
    ) {
      handlePaddleHit(p1, 1);
    }

    // Paddle collision - P2 (right)
    if (
      ball.vx > 0 &&
      ball.x + BALL_SIZE / 2 >= p2.x &&
      ball.x - BALL_SIZE / 2 <= p2.x + PADDLE_W &&
      ball.y >= p2.y &&
      ball.y <= p2.y + PADDLE_H
    ) {
      handlePaddleHit(p2, -1);
    }

    // Scoring
    if (ball.x < -BALL_SIZE) {
      score.p2++;
      lastServedTo = -1; // serve left (toward scorer)
      checkGameOver();
    } else if (ball.x > W + BALL_SIZE) {
      score.p1++;
      lastServedTo = 1; // serve right
      checkGameOver();
    }
  }

  function handlePaddleHit(paddle, directionX) {
    // Where on the paddle did the ball hit? -1 (top) to 1 (bottom)
    const hitPos = (ball.y - (paddle.y + PADDLE_H / 2)) / (PADDLE_H / 2);
    const clampedHit = Math.max(-1, Math.min(1, hitPos));
    const bounceAngle = clampedHit * MAX_BOUNCE_ANGLE;

    // Increase speed
    ball.speed = Math.min(ball.speed + BALL_SPEED_INCREMENT, BALL_MAX_SPEED);

    ball.vx = directionX * ball.speed * Math.cos(bounceAngle);
    ball.vy = ball.speed * Math.sin(bounceAngle);

    // Push ball out of paddle to prevent double-hit
    if (directionX > 0) {
      ball.x = paddle.x + PADDLE_W + BALL_SIZE / 2;
    } else {
      ball.x = paddle.x - BALL_SIZE / 2;
    }
  }

  function checkGameOver() {
    if (score.p1 >= WIN_SCORE || score.p2 >= WIN_SCORE) {
      state = 'gameover';
    } else {
      state = 'scored';
      scoredTimer = SCORED_PAUSE;
    }
  }

  function updateScored(dt) {
    scoredTimer -= dt;
    if (scoredTimer <= 0) {
      resetBall(lastServedTo);
      resetPaddles();
      state = 'playing';
    }
  }

  function update(dt) {
    if (state === 'playing') {
      updatePaddles(dt);
      updateBall(dt);
    } else if (state === 'scored') {
      updateScored(dt);
    }
  }

  // --- Drawing ---

  function drawBackground() {
    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, W, H);

    // Center dashed line
    ctx.save();
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = COLOR_LINE;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLOR_LINE;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.restore();
  }

  function drawPaddle(paddle, color) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 20;
    ctx.fillStyle = color;
    ctx.fillRect(paddle.x, paddle.y, PADDLE_W, PADDLE_H);
    // Second pass for stronger glow
    ctx.shadowBlur = 40;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(paddle.x, paddle.y, PADDLE_W, PADDLE_H);
    ctx.restore();
  }

  function drawBallTrail() {
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const alpha = (i + 1) / (trail.length + 1) * 0.4;
      const size = BALL_SIZE * (0.3 + 0.7 * (i + 1) / trail.length);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = COLOR_BALL;
      ctx.shadowBlur = 10;
      ctx.fillStyle = COLOR_BALL;
      ctx.beginPath();
      ctx.arc(t.x, t.y, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBall() {
    if (!ball) return;
    drawBallTrail();

    ctx.save();
    // Outer glow
    ctx.shadowColor = COLOR_BALL;
    ctx.shadowBlur = 25;
    ctx.fillStyle = COLOR_BALL;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_SIZE / 2, 0, Math.PI * 2);
    ctx.fill();
    // Inner bright core
    ctx.shadowBlur = 15;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_SIZE / 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawScore() {
    ctx.save();
    ctx.font = '48px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // P1 score (left)
    ctx.fillStyle = COLOR_P1;
    ctx.shadowColor = COLOR_P1;
    ctx.shadowBlur = 15;
    ctx.fillText(score.p1, W / 2 - 60, 20);

    // P2 score (right)
    ctx.fillStyle = COLOR_P2;
    ctx.shadowColor = COLOR_P2;
    ctx.shadowBlur = 15;
    ctx.fillText(score.p2, W / 2 + 60, 20);

    ctx.restore();
  }

  function drawMenu() {
    drawBackground();

    ctx.save();

    // Title
    ctx.font = '60px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR_BALL;
    ctx.shadowColor = COLOR_P1;
    ctx.shadowBlur = 30;
    ctx.fillText('NEON PONG', W / 2, H / 2 - 100);

    // Menu options
    const options = ['1 PLAYER  vs AI', '2 PLAYERS  LOCAL'];
    for (let i = 0; i < options.length; i++) {
      const selected = i === menuSelection;
      ctx.font = selected ? 'bold 28px "Courier New", monospace' : '24px "Courier New", monospace';
      ctx.fillStyle = selected ? (i === 0 ? COLOR_P1 : COLOR_P2) : '#555555';
      ctx.shadowColor = selected ? (i === 0 ? COLOR_P1 : COLOR_P2) : 'transparent';
      ctx.shadowBlur = selected ? 20 : 0;
      const prefix = selected ? '> ' : '  ';
      ctx.fillText(prefix + options[i], W / 2, H / 2 + i * 50);
    }

    // Controls hint
    ctx.font = '14px "Courier New", monospace';
    ctx.fillStyle = '#444444';
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.fillText('W/S or ARROWS to select  •  ENTER to start', W / 2, H - 40);

    ctx.restore();
  }

  function drawPlaying() {
    drawBackground();
    drawPaddle(p1, COLOR_P1);
    drawPaddle(p2, COLOR_P2);
    drawBall();
    drawScore();
  }

  function drawPaused() {
    drawPlaying();

    // Overlay
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, W, H);

    ctx.font = '48px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR_TEXT;
    ctx.shadowColor = COLOR_P1;
    ctx.shadowBlur = 20;
    ctx.fillText('PAUSED', W / 2, H / 2 - 30);

    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = '#888888';
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.fillText('ESC to resume  •  Q to quit', W / 2, H / 2 + 30);

    ctx.restore();
  }

  function drawScored() {
    drawBackground();
    drawPaddle(p1, COLOR_P1);
    drawPaddle(p2, COLOR_P2);
    drawScore();

    // Flash effect
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, scoredTimer - 0.5) * 0.3})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawGameOver() {
    drawBackground();
    drawPaddle(p1, COLOR_P1);
    drawPaddle(p2, COLOR_P2);
    drawScore();

    // Overlay
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, W, H);

    const winner = score.p1 >= WIN_SCORE ? 1 : 2;
    const winnerColor = winner === 1 ? COLOR_P1 : COLOR_P2;
    let winnerLabel;
    if (mode === '1p') {
      winnerLabel = winner === 1 ? 'YOU WIN!' : 'AI WINS!';
    } else {
      winnerLabel = `PLAYER ${winner} WINS!`;
    }

    ctx.font = '52px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = winnerColor;
    ctx.shadowColor = winnerColor;
    ctx.shadowBlur = 30;
    ctx.fillText(winnerLabel, W / 2, H / 2 - 40);

    // Final score
    ctx.font = '28px "Courier New", monospace';
    ctx.fillStyle = COLOR_TEXT;
    ctx.shadowColor = COLOR_TEXT;
    ctx.shadowBlur = 10;
    ctx.fillText(`${score.p1}  -  ${score.p2}`, W / 2, H / 2 + 20);

    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = '#888888';
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.fillText('ENTER to play again  •  Q for menu', W / 2, H / 2 + 70);

    ctx.restore();
  }

  function draw() {
    switch (state) {
      case 'menu': drawMenu(); break;
      case 'playing': drawPlaying(); break;
      case 'paused': drawPaused(); break;
      case 'scored': drawScored(); break;
      case 'gameover': drawGameOver(); break;
    }
  }

  // --- Controls hint overlay during play ---

  let controlsHintTimer = 3; // show for 3 seconds at game start

  function drawControlsHint(dt) {
    if (state !== 'playing' || controlsHintTimer <= 0) return;
    controlsHintTimer -= dt;
    const alpha = Math.min(1, controlsHintTimer);

    ctx.save();
    ctx.globalAlpha = alpha * 0.6;
    ctx.font = '13px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR_P1;
    ctx.fillText('W / S', 15, H - 15);

    ctx.textAlign = 'right';
    ctx.fillStyle = COLOR_P2;
    if (mode === '2p') {
      ctx.fillText('↑ / ↓', W - 15, H - 15);
    } else {
      ctx.fillText('AI', W - 15, H - 15);
    }
    ctx.restore();
  }

  // --- Game loop ---

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05); // cap at 50ms
    lastTime = timestamp;

    update(dt);
    draw();
    drawControlsHint(dt);

    requestAnimationFrame(gameLoop);
  }

  // Reset controls hint when game starts
  const originalStartGame = startGame;
  startGame = function(selectedMode) {
    originalStartGame(selectedMode);
    controlsHintTimer = 3;
  };

  // Kick off
  requestAnimationFrame(gameLoop);
})();
