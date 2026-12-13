export const ASSETS = {
  heroPhoto: 'assets/friend-photo.png',
  gameOverPhoto: 'assets/friend-photo-2.png',
  friendVoice: 'assets/friend-voice.mp3',
  gameOverVoice: 'assets/game-over.mp3',
  backgroundMusic: 'assets/background-music.mp3',
  campaBottles: [
    'assets/campa-cola.png',
    'assets/campa-orange.png',
    'assets/campa-lemon.png',
  ],
};

export const GAME_CONFIG = {
  // Logical canvas coordinate space (scales crisply to any screen)
  logicalWidth: 420,
  logicalHeight: 740,
  groundHeight: 56,

  // Player physics (units in logical px / second)
  playerX: 118,
  playerRadius: 23,
  playerVisualSize: 64,
  gravity: 1650,
  flapImpulse: -495,
  maxFallSpeed: 760,
  maxRiseSpeed: -560,

  // Obstacles & progressive difficulty
  obstacleWidth: 64,
  baseSpeed: 195,
  maxSpeed: 355,
  speedIncreasePerPoint: 4.5,

  baseGap: 186,
  minGap: 128,
  gapShrinkPerPoint: 1.6,

  baseSpawnDistance: 255,
  minSpawnDistance: 205,
  spawnDistanceShrinkPerPoint: 1.2,

  minObstacleTop: 146,
  groundBuffer: 146,

  // Moving obstacle threshold
  movingObstacleStartScore: 8,
  movingObstacleChance: 0.45,
  movingObstacleAmplitude: 38,
  movingObstacleSpeed: 2.1,

  // Forgiving hitbox inset so near-misses feel fair
  hitboxPadding: 6,
};

export function getBottleWidth(height) {
  return Math.min(108, Math.max(54, height * 0.332));
}

export const STORAGE_KEYS = {
  bestScore: 'flappy_paana_best_score_v1',
  muted: 'flappy_paana_muted_v1',
  gamesPlayed: 'flappy_paana_games_played_v1',
};
