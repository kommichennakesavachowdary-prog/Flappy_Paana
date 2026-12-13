import { STORAGE_KEYS } from './config.js';

function safeGet(key, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export const Storage = {
  getBestScore() {
    const parsed = Number.parseInt(safeGet(STORAGE_KEYS.bestScore, '0'), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  },

  setBestScore(score) {
    const clean = Math.max(0, Math.floor(score));
    safeSet(STORAGE_KEYS.bestScore, clean);
  },

  isMuted() {
    return safeGet(STORAGE_KEYS.muted, 'false') === 'true';
  },

  setMuted(muted) {
    safeSet(STORAGE_KEYS.muted, Boolean(muted));
  },

  incrementGamesPlayed() {
    const current = Number.parseInt(safeGet(STORAGE_KEYS.gamesPlayed, '0'), 10);
    const next = (Number.isFinite(current) ? current : 0) + 1;
    safeSet(STORAGE_KEYS.gamesPlayed, next);
    return next;
  },
};
