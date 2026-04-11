// Smart Compose (client-side)
// - Maintains a short buffer of recent words (from STT and typing)
// - Uses `natural` for a simple n-gram predictor. If Hugging Face is allowed, can request server-side completions.

import natural from "natural";

export default class SmartCompose {
  constructor({ maxWords = 20, socket = null, roomId = null, userId = null } = {}) {
    this.buffer = [];
    this.maxWords = maxWords;
    this.socket = socket;
    this.roomId = roomId;
    this.userId = userId;

    // Simple trigram model built from recent buffer
    this.bigramModel = new natural.NGrams(); // we'll use manually
  }

  pushWords(words = []) {
    for (const w of words) {
      this.buffer.push(w);
      if (this.buffer.length > this.maxWords) this.buffer.shift();
    }
  }

  getContext() {
    return this.buffer.join(" ");
  }

  // Local prediction: naive continuation using last 2 words and buffer frequencies
  predict(prefix) {
    const tokens = this.buffer.concat(prefix.split(/\s+/)).filter(Boolean);
    if (tokens.length < 2) return "";

    // compute counts of sequences following last token
    const last = tokens.slice(-2).join(" ");
    const candidates = {};
    for (let i = 0; i < this.buffer.length - 2; i++) {
      const key = [this.buffer[i], this.buffer[i + 1]].join(" ");
      const next = this.buffer[i + 2];
      if (key === last) candidates[next] = (candidates[next] || 0) + 1;
    }

    const best = Object.entries(candidates).sort((a, b) => b[1] - a[1])[0];
    if (!best) return "";
    return best[0];
  }

  async requestServerSuggestion(prefix) {
    if (!this.socket) return null;
    return new Promise((resolve) => {
      this.socket.emit(
        "ai:compose:request",
        { roomId: this.roomId, userId: this.userId, prefix },
        (response) => resolve(response)
      );
    });
  }
}
