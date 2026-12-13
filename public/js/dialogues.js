import { ASSETS } from './config.js';

/**
 * Voice clip registry strictly backed by user-supplied recordings.
 * To add multiple voice clips for any event, append more entries to the arrays below.
 */
export const VOICE_CLIP_BANK = {
  // Add user-supplied voice clips here (e.g. { id: 'jump-1', src: ASSETS.friendVoice, volume: 0.72 })
  start: [],
  jump: [],
  collision: [],
  gameOver: [
    { id: 'gameover-1', src: ASSETS.gameOverVoice, volume: 3.0 },
  ],
  bgm: [
    { id: 'bgm-1', src: ASSETS.backgroundMusic, volume: 1.5 },
  ],
};

export const FUNNY_DIALOGUES = {
  start: [
    'Jai Paana! Takeoff avuthondi ra!',
    'Ee sari record break avvalsinde mawa!',
    'Hold tight! Paana Airways ready!',
    'Mass entry icchedama bhai?',
    'No brakes, only flights today!',
  ],
  jump: [
    'Hop ra!',
    'Le le!',
    'Zoom!',
    'Paiki paiki!',
    'Rocket Paana!',
    'Suiii!',
    'Thaggede le!',
  ],
  milestone: [
    'Mass ra Paana! Super going!',
    'Evadra aapedi manalni?!',
    'Blockbuster flight nadustondi!',
    'Oscar level dodging mawa!',
    'Hero entry bgm veyyandi ra!',
    'Unstoppable Paana mode ON!',
  ],
  collision: [
    'Ayyayyo! Brake lu leva?!',
    'Dengeysaava mawa?!',
    'Bonk! Gravity gelichindi!',
    'Oreyy chusi egurura!',
    'Direct impact, cinema cut!',
  ],
  gameOver: [
    'Ayyayyo Paana! Brake lu fail ayyaya ra?!',
    'Mawa... steering koncham tight chey ra!',
    'Interval mundhe climax aipoindi ra!',
    'Gravity ki intha paga enduku ra Paana meeda?!',
    'Emindi mawa... bommala padipoyav!',
    'Paana Airways crash! Malli try chey ra!',
  ],
  newRecord: [
    'NEW RECORD! Tollywood Legend Paana!',
    'RECORD BREAK! Party ekkada mawa?!',
    'HISTORY CREATED! Jai Paana!',
  ],
};

export class DialogueManager {
  constructor() {
    this.lastPicked = new Map();
  }

  pick(category) {
    const list = FUNNY_DIALOGUES[category];
    if (!list || list.length === 0) {
      return '';
    }
    if (list.length === 1) {
      return list[0];
    }

    const prevIndex = this.lastPicked.get(category);
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prevIndex) {
      idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    this.lastPicked.set(category, idx);
    return list[idx];
  }
}
