export const WORLD_HEIGHT = 640;
export const GROUND_HEIGHT = 76;
export const GROUND_Y = WORLD_HEIGHT - GROUND_HEIGHT;
export const BIRD_WIDTH = 42;
export const BIRD_HEIGHT = 34;
export const PIPE_WIDTH = 58;
export const GRAVITY = 1050;
export const FLAP_VELOCITY = -340;
export const BASE_SPEED = 150;
export const MAX_SPEED = 235;
export const PIPE_SPACING = 255;
export const INITIAL_PIPE_DELAY = 0.9;

const MIN_WIDTH = 240;
const PIPE_MARGIN = 80;

function normalizeWidth(width) {
  return Number.isFinite(width) ? Math.max(MIN_WIDTH, width) : 360;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createGame(width = 360, random = Math.random) {
  const normalizedWidth = normalizeWidth(width);
  return {
    width: normalizedWidth,
    height: WORLD_HEIGHT,
    groundY: GROUND_Y,
    status: 'ready',
    bird: {
      x: Math.min(92, normalizedWidth * 0.28),
      y: 260,
      vy: 0,
      rotation: 0
    },
    pipes: [],
    score: 0,
    best: 0,
    elapsed: 0,
    idleTime: 0,
    animTime: 0,
    distance: 0,
    spawnTimer: INITIAL_PIPE_DELAY,
    speed: BASE_SPEED,
    random,
    lastEvent: '',
    hitReason: ''
  };
}

export function resetGame(game, width = game.width) {
  const best = game.best;
  const random = game.random;
  Object.assign(game, createGame(width, random));
  game.best = best;
  return game;
}

export function startGame(game) {
  if (game.status === 'gameover') {
    resetGame(game);
  }
  if (game.status === 'paused') {
    game.status = 'playing';
    return game;
  }
  if (game.status === 'ready') {
    game.status = 'playing';
    game.bird.vy = FLAP_VELOCITY;
    game.lastEvent = 'flap';
  }
  return game;
}

export function restartGame(game) {
  resetGame(game);
  startGame(game);
  return game;
}

export function flap(game) {
  if (game.status === 'ready') {
    startGame(game);
    return true;
  }
  if (game.status !== 'playing') {
    return false;
  }
  game.bird.vy = FLAP_VELOCITY;
  game.lastEvent = 'flap';
  return true;
}

export function pauseGame(game) {
  if (game.status !== 'playing') {
    return false;
  }
  game.status = 'paused';
  return true;
}

export function resumeGame(game) {
  if (game.status !== 'paused') {
    return false;
  }
  game.status = 'playing';
  return true;
}

export function resizeGame(game, width) {
  const nextWidth = normalizeWidth(width);
  const ratio = nextWidth / game.width;
  for (const pipe of game.pipes) {
    pipe.x *= ratio;
  }
  game.width = nextWidth;
  game.bird.x = Math.min(92, nextWidth * 0.28);
  return game;
}

export function consumeEvent(game) {
  const event = game.lastEvent;
  game.lastEvent = '';
  return event;
}

function spawnPipe(game) {
  const gapHeight = Math.max(148, 176 - Math.min(game.score, 20) * 1.2);
  const minGapY = PIPE_MARGIN + gapHeight / 2;
  const maxGapY = game.groundY - PIPE_MARGIN - gapHeight / 2;
  const gapY = minGapY + game.random() * (maxGapY - minGapY);
  game.pipes.push({
    x: game.width + 30,
    gapY,
    gapHeight,
    passed: false
  });
}

function endGame(game, reason) {
  if (game.status !== 'playing') {
    return;
  }
  game.status = 'gameover';
  game.hitReason = reason;
  game.lastEvent = 'hit';
  game.best = Math.max(game.best, game.score);
  game.bird.vy = Math.max(game.bird.vy, 120);
}

export function updateGame(game, deltaSeconds) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || game.status === 'paused') {
    return game;
  }

  const dt = Math.min(deltaSeconds, 0.05);
  game.animTime += dt;

  if (game.status === 'ready') {
    game.idleTime += dt;
    game.distance += 18 * dt;
    game.bird.y = 260 + Math.sin(game.idleTime * 4) * 8;
    game.bird.rotation = Math.sin(game.idleTime * 3) * 0.08;
    return game;
  }

  if (game.status === 'gameover') {
    game.bird.vy += GRAVITY * dt;
    game.bird.y = Math.min(
      game.bird.y + game.bird.vy * dt,
      game.groundY - BIRD_HEIGHT / 2
    );
    game.bird.rotation = clamp(game.bird.vy / 700, -0.45, 1.25);
    return game;
  }

  if (game.status !== 'playing') {
    return game;
  }

  game.elapsed += dt;
  game.speed = Math.min(MAX_SPEED, BASE_SPEED + game.score * 3.5);
  game.distance += game.speed * dt;
  game.bird.vy += GRAVITY * dt;
  game.bird.y += game.bird.vy * dt;
  game.bird.rotation = clamp(game.bird.vy / 700, -0.45, 1.25);

  if (game.bird.y < BIRD_HEIGHT / 2) {
    game.bird.y = BIRD_HEIGHT / 2;
    game.bird.vy = Math.max(0, game.bird.vy);
  }

  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    spawnPipe(game);
    game.spawnTimer += PIPE_SPACING / game.speed;
  }

  for (let index = 0; index < game.pipes.length; index++) {
    game.pipes[index].x -= game.speed * dt;
  }

  const birdLeft = game.bird.x - 13;
  const birdRight = game.bird.x + 15;
  const birdTop = game.bird.y - 11;
  const birdBottom = game.bird.y + 12;

  for (let index = 0; index < game.pipes.length; index++) {
    const pipe = game.pipes[index];
    if (!pipe.passed && pipe.x + PIPE_WIDTH < game.bird.x - 12) {
      pipe.passed = true;
      game.score += 1;
      game.best = Math.max(game.best, game.score);
      game.lastEvent = 'score';
    }

    const overlapsX = birdRight > pipe.x + 5 && birdLeft < pipe.x + PIPE_WIDTH - 5;
    if (overlapsX) {
      const gapTop = pipe.gapY - pipe.gapHeight / 2;
      const gapBottom = pipe.gapY + pipe.gapHeight / 2;
      if (birdTop < gapTop + 3 || birdBottom > gapBottom - 3) {
        endGame(game, 'pipe');
      }
    }
  }

  if (game.bird.y + BIRD_HEIGHT / 2 >= game.groundY) {
    game.bird.y = game.groundY - BIRD_HEIGHT / 2;
    endGame(game, 'ground');
  }

  for (let index = game.pipes.length - 1; index >= 0; index--) {
    if (game.pipes[index].x <= -PIPE_WIDTH * 2) {
      game.pipes.splice(index, 1);
    }
  }
  return game;
}
