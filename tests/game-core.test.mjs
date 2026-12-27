import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_SPEED,
  BIRD_HEIGHT,
  FLAP_VELOCITY,
  PIPE_WIDTH,
  consumeEvent,
  createGame,
  flap,
  pauseGame,
  restartGame,
  resizeGame,
  resumeGame,
  startGame,
  updateGame
} from '../game-core.mjs';

function playingGame() {
  const game = createGame(360, () => 0.5);
  startGame(game);
  game.spawnTimer = 999;
  consumeEvent(game);
  return game;
}

test('new game is ready with a clean score', () => {
  const game = createGame(360, () => 0.5);
  assert.equal(game.status, 'ready');
  assert.equal(game.score, 0);
  assert.equal(game.pipes.length, 0);
  assert.equal(game.bird.y, 260);
});

test('flap starts the game and gives upward velocity', () => {
  const game = createGame(360, () => 0.5);
  assert.equal(flap(game), true);
  assert.equal(game.status, 'playing');
  assert.equal(game.bird.vy, FLAP_VELOCITY);
  assert.equal(consumeEvent(game), 'flap');
  assert.equal(consumeEvent(game), '');
});

test('gravity changes velocity and moves the bird', () => {
  const game = playingGame();
  const initialY = game.bird.y;
  updateGame(game, 0.05);
  assert.ok(game.bird.vy > FLAP_VELOCITY);
  assert.ok(game.bird.y < initialY);
});

test('ready bird bobs without starting the run', () => {
  const game = createGame(360, () => 0.5);
  updateGame(game, 0.05);
  assert.equal(game.status, 'ready');
  assert.notEqual(game.bird.y, 260);
  assert.equal(game.score, 0);
});

test('pipe spawns and moves left', () => {
  const game = playingGame();
  game.spawnTimer = 0.01;
  updateGame(game, 0.05);
  assert.equal(game.pipes.length, 1);
  assert.ok(game.pipes[0].x < game.width + 30);
  assert.equal(game.pipes[0].gapHeight, 176);
});

test('passing a pipe awards one point and updates best', () => {
  const game = playingGame();
  game.pipes.push({
    x: game.bird.x - PIPE_WIDTH - 13,
    gapY: game.bird.y,
    gapHeight: 176,
    passed: false
  });
  updateGame(game, 0.05);
  assert.equal(game.score, 1);
  assert.equal(game.best, 1);
  assert.equal(game.pipes[0].passed, true);
  assert.equal(consumeEvent(game), 'score');
});

test('pipe collision ends the game', () => {
  const game = playingGame();
  game.pipes.push({
    x: game.bird.x,
    gapY: 40,
    gapHeight: 176,
    passed: false
  });
  updateGame(game, 0.05);
  assert.equal(game.status, 'gameover');
  assert.equal(game.hitReason, 'pipe');
  assert.equal(consumeEvent(game), 'hit');
});

test('ground collision ends the game', () => {
  const game = playingGame();
  game.bird.y = game.groundY - BIRD_HEIGHT / 2 + 1;
  game.bird.vy = 500;
  updateGame(game, 0.05);
  assert.equal(game.status, 'gameover');
  assert.equal(game.hitReason, 'ground');
  assert.equal(game.bird.y, game.groundY - BIRD_HEIGHT / 2);
});

test('pause freezes gameplay and resume continues it', () => {
  const game = playingGame();
  game.pipes.push({ x: 300, gapY: 280, gapHeight: 176, passed: false });
  assert.equal(pauseGame(game), true);
  const snapshot = JSON.stringify({ bird: game.bird, pipes: game.pipes, score: game.score });
  updateGame(game, 1);
  assert.equal(JSON.stringify({ bird: game.bird, pipes: game.pipes, score: game.score }), snapshot);
  assert.equal(resumeGame(game), true);
  assert.equal(game.status, 'playing');
});

test('restart clears the run but preserves best', () => {
  const game = playingGame();
  game.best = 12;
  game.score = 7;
  game.pipes.push({ x: 300, gapY: 280, gapHeight: 176, passed: false });
  restartGame(game);
  assert.equal(game.status, 'playing');
  assert.equal(game.score, 0);
  assert.equal(game.best, 12);
  assert.equal(game.pipes.length, 0);
});

test('resize scales existing pipes and repositions the bird', () => {
  const game = playingGame();
  game.pipes.push({ x: 300, gapY: 280, gapHeight: 176, passed: false });
  resizeGame(game, 480);
  assert.equal(game.width, 480);
  assert.equal(game.pipes[0].x, 400);
  assert.equal(game.bird.x, 92);
});

test('speed increases with score up to the cap', () => {
  const game = playingGame();
  assert.equal(game.speed, BASE_SPEED);
  game.score = 100;
  updateGame(game, 0.05);
  assert.equal(game.speed, 235);
});

test('ceiling clamps the bird instead of killing it', () => {
  const game = playingGame();
  game.bird.y = 10;
  game.bird.vy = -500;
  updateGame(game, 0.05);
  assert.equal(game.status, 'playing');
  assert.equal(game.bird.y, BIRD_HEIGHT / 2);
  assert.equal(game.bird.vy, 0);
});

test('regular updates keep the existing pipe collection', () => {
  const game = playingGame();
  game.pipes.push({ x: 300, gapY: 280, gapHeight: 176, passed: false });
  const pipes = game.pipes;
  updateGame(game, 0.05);
  assert.equal(game.pipes, pipes);
});

test('offscreen pipes are removed without replacing the collection', () => {
  const game = playingGame();
  game.pipes.push(
    { x: -PIPE_WIDTH * 2 - 1, gapY: 280, gapHeight: 176, passed: false },
    { x: 300, gapY: 280, gapHeight: 176, passed: false }
  );
  const pipes = game.pipes;
  updateGame(game, 0.05);
  assert.equal(game.pipes, pipes);
  assert.equal(game.pipes.length, 1);
  assert.equal(game.pipes[0].x, 300 - game.speed * 0.05);
});
