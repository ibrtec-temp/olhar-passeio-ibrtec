// js/voiceQueue.js

export const PRIORITY = {
  HIGH: 'HIGH',     // Obstáculos, trânsito, semáforo vermelho, perigo imediato
  NORMAL: 'NORMAL'  // Contexto periódico (lojas, rua, pessoas, semáforo verde)
};

export class VoiceQueue {
  constructor({ cooldownMs = 15000, onStateChange = null } = {}) {
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this.cooldownMs = cooldownMs;
    this.onStateChange = onStateChange;

    this.highQueue = [];
    this.normalQueue = [];
    this.isSpeaking = false;
    this.currentItem = null;
    this.recentSpoken = new Map(); // texto normalizado -> timestamp
    this.paused = false;
    this.speechWatchdog = null;
  }

  normalizeKey(text) {
    return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  canSpeakMessage(text, priority, now = Date.now()) {
    const key = this.normalizeKey(text);
    if (!key) return false;

    const lastTime = this.recentSpoken.get(key);
    if (!lastTime) return true;

    const effectiveCooldown = priority === PRIORITY.HIGH ? 6000 : this.cooldownMs;
    return (now - lastTime) >= effectiveCooldown;
  }

  clearWatchdog() {
    if (this.speechWatchdog) {
      clearTimeout(this.speechWatchdog);
      this.speechWatchdog = null;
    }
  }

  enqueue(text, priority = PRIORITY.NORMAL, { force = false } = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return false;

    const now = Date.now();
    if (!force && !this.canSpeakMessage(cleanText, priority, now)) {
      return false;
    }

    // Marca imediatamente no enqueue para evitar duplicação em rajadas rápidas (ex.: 60x)
    this.recentSpoken.set(this.normalizeKey(cleanText), now);

    const item = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      text: cleanText,
      priority,
      createdAt: now
    };

    let interruptedNormal = false;

    if (priority === PRIORITY.HIGH) {
      this.normalQueue = [];
      this.highQueue.push(item);

      if (this.isSpeaking && this.currentItem?.priority === PRIORITY.NORMAL && this.supported) {
        this.clearWatchdog();
        window.speechSynthesis.cancel();
        this.isSpeaking = false;
        this.currentItem = null;
        interruptedNormal = true;
      }
    } else {
      this.normalQueue = [item];
    }

    if (interruptedNormal) {
      setTimeout(() => this.processNext(), 60);
    } else {
      this.processNext();
    }
    return true;
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused && this.supported) {
      this.clearWatchdog();
      window.speechSynthesis.cancel();
      this.isSpeaking = false;
      this.currentItem = null;
    }
    this.emitState();
    if (!this.paused) {
      this.processNext();
    }
  }

  clearAll() {
    this.highQueue = [];
    this.normalQueue = [];
    this.clearWatchdog();
    if (this.supported) {
      window.speechSynthesis.cancel();
    }
    this.isSpeaking = false;
    this.currentItem = null;
    this.emitState();
  }

  processNext() {
    if (this.paused || this.isSpeaking) {
      this.emitState();
      return;
    }

    const nextItem = this.highQueue.shift() || this.normalQueue.shift() || null;
    if (!nextItem) {
      this.emitState();
      return;
    }

    this.currentItem = nextItem;
    this.isSpeaking = true;
    this.recentSpoken.set(this.normalizeKey(nextItem.text), Date.now());
    this.emitState();

    const finishUtterance = () => {
      if (this.currentItem?.id === nextItem.id) {
        this.clearWatchdog();
        this.isSpeaking = false;
        this.currentItem = null;
        this.emitState();
        this.processNext();
      }
    };

    if (!this.supported) {
      this.speechWatchdog = setTimeout(finishUtterance, 1500);
      return;
    }

    // Guarda de segurança caso o navegador móvel não dispare onend/onerror
    const maxDurationMs = Math.max(6000, nextItem.text.length * 110);
    this.speechWatchdog = setTimeout(() => {
      try {
        window.speechSynthesis.cancel();
      } catch {}
      finishUtterance();
    }, maxDurationMs);

    const utterance = new SpeechSynthesisUtterance(nextItem.text);
    utterance.lang = 'pt-BR';
    utterance.rate = nextItem.priority === PRIORITY.HIGH ? 1.08 : 1.0;

    utterance.onend = finishUtterance;
    utterance.onerror = finishUtterance;

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finishUtterance();
    }
  }

  emitState() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange({
        isSpeaking: this.isSpeaking,
        currentItem: this.currentItem,
        highPending: this.highQueue.length,
        normalPending: this.normalQueue.length
      });
    }
  }
}
