import {
  BIRD_HEIGHT,
  BIRD_WIDTH,
  PIPE_WIDTH,
  WORLD_HEIGHT,
  consumeEvent,
  createGame,
  flap,
  pauseGame,
  restartGame,
  resetGame,
  resizeGame,
  resumeGame,
  updateGame
} from './game-core.mjs';

const canvas = document.querySelector('#gameCanvas');
const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
const shell = document.querySelector('#gameShell');
const ui = {
  bestValue: document.querySelector('#bestValue'),
  startBest: document.querySelector('#startBest'),
  scoreValue: document.querySelector('#scoreValue'),
  scoreBoard: document.querySelector('#scoreBoard'),
  finalScore: document.querySelector('#finalScore'),
  finalBest: document.querySelector('#finalBest'),
  newRecord: document.querySelector('#newRecord'),
  startScreen: document.querySelector('#startScreen'),
  pauseScreen: document.querySelector('#pauseScreen'),
  gameOverScreen: document.querySelector('#gameOverScreen'),
  loadingScreen: document.querySelector('#loadingScreen'),
  loadingText: document.querySelector('#loadingText'),
  playButton: document.querySelector('#playButton'),
  retryButton: document.querySelector('#retryButton'),
  resumeButton: document.querySelector('#resumeButton'),
  restartButton: document.querySelector('#restartButton'),
  pauseMenuButton: document.querySelector('#pauseMenuButton'),
  gameOverMenuButton: document.querySelector('#gameOverMenuButton'),
  pauseButton: document.querySelector('#pauseButton'),
  pauseIcon: document.querySelector('#pauseIcon'),
  soundButton: document.querySelector('#soundButton'),
  soundIcon: document.querySelector('#soundIcon'),
  themeButton: document.querySelector('#themeButton'),
  themeIcon: document.querySelector('#themeIcon')
};

const imageSources = {
  bgDay: './assets/images/bgDay.png',
  bgNight: './assets/images/bgNight.png',
  bird0: './assets/images/bird0.png',
  bird1: './assets/images/bird1.png',
  bird2: './assets/images/bird2.png',
  pipeTop: './assets/images/pipeTop.png',
  pipeBottom: './assets/images/pipeBottom.png',
  base: './assets/images/base.png'
};
const images = {};
const storage = {
  get(key, fallback) {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {}
  }
};

const game = createGame(360);
game.best = Math.max(0, Number.parseInt(storage.get('flappy-best', '0'), 10) || 0);
let soundEnabled = storage.get('flappy-sound', 'on') !== 'off';
let theme = storage.get('flappy-theme', 'day') === 'night' ? 'night' : 'day';
let audioContext;
let viewScale = 1;
let backgroundGradient;
let scorePopFrame = 0;
let previousTime = 0;
let previousStatus = game.status;
let previousBest = game.best;
let runStartBest = game.best;
let showNewRecord = false;
const birdFrames = [];
const lastUi = { status: '', score: -1, best: -1, soundEnabled: null, theme: '', showNewRecord: null };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function prepareAudio() {
  if (!soundEnabled) {
    return null;
  }
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return null;
    }
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    return audioContext;
  } catch {
    return null;
  }
}

function tone(type, fromFrequency, toFrequency, duration, volume = 0.035, delay = 0) {
  const audio = prepareAudio();
  if (!audio) {
    return;
  }
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(fromFrequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(toFrequency, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}

function handleGameEvent(event) {
  if (event === 'flap') {
    tone('square', 520, 360, 0.07, 0.025);
    vibrate(8);
  } else if (event === 'score') {
    tone('sine', 720, 980, 0.12, 0.045);
    tone('sine', 980, 1240, 0.1, 0.03, 0.08);
    cancelAnimationFrame(scorePopFrame);
    ui.scoreBoard.classList.remove('pop');
    scorePopFrame = requestAnimationFrame(() => {
      ui.scoreBoard.classList.add('pop');
    });
  } else if (event === 'hit') {
    tone('sawtooth', 150, 65, 0.22, 0.05);
    vibrate(reducedMotion ? 35 : [35, 35, 55]);
  }
}

function syncUI(force = false) {
  const unchanged = game.status === lastUi.status
    && game.score === lastUi.score
    && game.best === lastUi.best
    && soundEnabled === lastUi.soundEnabled
    && theme === lastUi.theme
    && showNewRecord === lastUi.showNewRecord;
  if (!force && unchanged) {
    return;
  }
  lastUi.status = game.status;
  lastUi.score = game.score;
  lastUi.best = game.best;
  lastUi.soundEnabled = soundEnabled;
  lastUi.theme = theme;
  lastUi.showNewRecord = showNewRecord;
  shell.dataset.state = game.status;
  ui.bestValue.textContent = game.best;
  ui.startBest.textContent = game.best;
  ui.scoreValue.textContent = game.score;
  ui.finalScore.textContent = game.score;
  ui.finalBest.textContent = game.best;
  ui.newRecord.hidden = !showNewRecord;
  ui.startScreen.hidden = game.status !== 'ready';
  ui.pauseScreen.hidden = game.status !== 'paused';
  ui.gameOverScreen.hidden = game.status !== 'gameover';
  ui.pauseButton.hidden = game.status !== 'playing' && game.status !== 'paused';
  ui.pauseIcon.setAttribute('href', game.status === 'paused' ? '#icon-play' : '#icon-pause');
  ui.pauseButton.setAttribute('aria-label', game.status === 'paused' ? 'Продолжить' : 'Пауза');
  ui.soundIcon.setAttribute('href', soundEnabled ? '#icon-sound' : '#icon-muted');
  ui.soundButton.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
  ui.themeIcon.setAttribute('href', theme === 'night' ? '#icon-sun' : '#icon-moon');
  ui.themeButton.setAttribute('aria-label', theme === 'night' ? 'Включить дневной фон' : 'Включить ночной фон');
}

function saveBest() {
  if (game.best === previousBest) {
    return;
  }
  storage.set('flappy-best', game.best);
  previousBest = game.best;
}

function beginRun() {
  prepareAudio();
  saveBest();
  restartGame(game);
  runStartBest = game.best;
  showNewRecord = false;
  handleGameEvent(consumeEvent(game));
  syncUI(true);
  canvas.focus({ preventScroll: true });
}

function goToMenu() {
  saveBest();
  resetGame(game);
  runStartBest = game.best;
  showNewRecord = false;
  syncUI(true);
}

function togglePause() {
  if (game.status === 'playing') {
    pauseGame(game);
  } else if (game.status === 'paused') {
    resumeGame(game);
  } else {
    return;
  }
  syncUI(true);
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  storage.set('flappy-sound', soundEnabled ? 'on' : 'off');
  if (soundEnabled) {
    tone('sine', 520, 760, 0.09, 0.03);
  }
  syncUI(true);
}

function toggleTheme() {
  theme = theme === 'day' ? 'night' : 'day';
  storage.set('flappy-theme', theme);
  syncUI(true);
}

function flapFromInput() {
  if (game.status === 'ready') {
    runStartBest = game.best;
    showNewRecord = false;
  }
  prepareAudio();
  if (flap(game)) {
    handleGameEvent(consumeEvent(game));
    syncUI(true);
  }
}

ui.playButton.addEventListener('click', beginRun);
ui.retryButton.addEventListener('click', beginRun);
ui.restartButton.addEventListener('click', beginRun);
ui.resumeButton.addEventListener('click', togglePause);
ui.pauseButton.addEventListener('click', togglePause);
ui.pauseMenuButton.addEventListener('click', goToMenu);
ui.gameOverMenuButton.addEventListener('click', goToMenu);
ui.soundButton.addEventListener('click', toggleSound);
ui.themeButton.addEventListener('click', toggleTheme);

canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return;
  }
  event.preventDefault();
  flapFromInput();
  canvas.focus({ preventScroll: true });
});

window.addEventListener('keydown', event => {
  const controlledKeys = ['Space', 'ArrowUp', 'Enter', 'Escape', 'KeyP', 'KeyM'];
  if (!controlledKeys.includes(event.code) || event.repeat) {
    return;
  }
  const targetIsButton = event.target instanceof HTMLElement && event.target.closest('button');
  if (targetIsButton && (event.code === 'Space' || event.code === 'Enter')) {
    return;
  }
  if (event.code === 'KeyM') {
    event.preventDefault();
    toggleSound();
    return;
  }
  if (event.code === 'Escape' || event.code === 'KeyP') {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.code === 'Enter' && (game.status === 'ready' || game.status === 'gameover')) {
    event.preventDefault();
    beginRun();
    return;
  }
  if (event.code === 'Space' || event.code === 'ArrowUp') {
    event.preventDefault();
    if (game.status === 'paused') {
      togglePause();
    } else if (game.status !== 'gameover') {
      flapFromInput();
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveBest();
    if (pauseGame(game)) {
      syncUI(true);
    }
  }
});

window.addEventListener('pagehide', saveBest);

function resizeCanvas() {
  const bounds = shell.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(bounds.width * pixelRatio));
  const height = Math.max(1, Math.round(bounds.height * pixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  viewScale = canvas.height / WORLD_HEIGHT;
  resizeGame(game, canvas.width / viewScale);
  backgroundGradient = null;
}

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(shell);

function drawBackground() {
  const background = theme === 'night' ? images.bgNight : images.bgDay;
  context.drawImage(background, 0, 0, game.width, game.groundY + 2);
  if (!backgroundGradient) {
    backgroundGradient = context.createLinearGradient(0, 0, 0, game.groundY);
    backgroundGradient.addColorStop(0, 'rgba(12, 25, 48, 0.04)');
    backgroundGradient.addColorStop(1, 'rgba(12, 25, 48, 0.16)');
  }
  context.fillStyle = backgroundGradient;
  context.fillRect(0, 0, game.width, game.groundY);
}

function drawPipe(pipe) {
  const gapTop = pipe.gapY - pipe.gapHeight / 2;
  const gapBottom = pipe.gapY + pipe.gapHeight / 2;
  const sourceCap = 12;
  const destinationCap = 15;
  const topBodyHeight = gapTop - destinationCap;
  const bottomBodyY = gapBottom + destinationCap;
  const bottomBodyHeight = game.groundY - bottomBodyY;

  if (topBodyHeight > 0) {
    context.drawImage(images.pipeTop, 0, 0, 25, 100 - sourceCap, pipe.x, 0, PIPE_WIDTH, topBodyHeight);
  }
  context.drawImage(
    images.pipeTop,
    0,
    100 - sourceCap,
    25,
    sourceCap,
    pipe.x,
    gapTop - destinationCap,
    PIPE_WIDTH,
    destinationCap
  );
  context.drawImage(images.pipeBottom, 0, 0, 25, sourceCap, pipe.x, gapBottom, PIPE_WIDTH, destinationCap);
  if (bottomBodyHeight > 0) {
    context.drawImage(
      images.pipeBottom,
      0,
      sourceCap,
      25,
      100 - sourceCap,
      pipe.x,
      bottomBodyY,
      PIPE_WIDTH,
      bottomBodyHeight
    );
  }
}

function drawGround() {
  const tileSize = 48;
  const offset = game.distance % tileSize;
  for (let x = -offset; x < game.width + tileSize; x += tileSize) {
    for (let y = game.groundY; y < WORLD_HEIGHT; y += tileSize) {
      context.drawImage(images.base, x, y, tileSize, tileSize);
    }
  }
  context.fillStyle = 'rgba(255, 255, 255, 0.2)';
  context.fillRect(0, game.groundY, game.width, 3);
}

function drawBird() {
  const frameIndex = game.status === 'playing' && game.bird.vy < -30
    ? 1
    : Math.floor(game.animTime * 9) % birdFrames.length;
  context.save();
  context.translate(game.bird.x, game.bird.y);
  context.rotate(game.bird.rotation);
  context.drawImage(
    birdFrames[frameIndex],
    -BIRD_WIDTH / 2,
    -BIRD_HEIGHT / 2,
    BIRD_WIDTH,
    BIRD_HEIGHT
  );
  context.restore();
}

function render() {
  context.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  context.imageSmoothingEnabled = true;
  context.clearRect(0, 0, game.width, WORLD_HEIGHT);
  drawBackground();
  for (let index = 0; index < game.pipes.length; index++) {
    drawPipe(game.pipes[index]);
  }
  drawGround();
  drawBird();
}

function frame(time) {
  const delta = previousTime ? (time - previousTime) / 1000 : 0;
  previousTime = time;
  updateGame(game, delta);
  handleGameEvent(consumeEvent(game));

  if (game.status === 'gameover' && previousStatus !== 'gameover') {
    showNewRecord = game.score > runStartBest && game.score > 0;
    saveBest();
  }
  previousStatus = game.status;
  render();
  syncUI();
  requestAnimationFrame(frame);
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image), { once: true });
    image.addEventListener('error', () => reject(new Error(`Не удалось загрузить ${source}`)), { once: true });
    image.src = source;
  });
}

async function init() {
  try {
    const entries = Object.entries(imageSources);
    const loaded = await Promise.all(entries.map(async ([name, source]) => [name, await loadImage(source)]));
    for (const [name, image] of loaded) {
      images[name] = image;
    }
    birdFrames.push(images.bird0, images.bird1, images.bird2);
    resizeCanvas();
    syncUI(true);
    render();
    ui.loadingScreen.classList.add('finished');
    setTimeout(() => {
      ui.loadingScreen.hidden = true;
    }, 220);
    requestAnimationFrame(frame);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }
  } catch (error) {
    ui.loadingText.textContent = 'Не удалось загрузить игру. Обнови страницу.';
    console.error(error);
  }
}

init();
