// js/visionClient.js
import { PRIORITY } from './voiceQueue.js';

export class VisionClient {
  constructor({ endpointUrl = '', timeoutMs = 4500, maxRetries = 1 } = {}) {
    this.endpointUrl = endpointUrl;
    this.timeoutMs = timeoutMs;
    this.maxRetries = maxRetries;
    this.consecutiveFailures = 0;
  }

  resetFailures() {
    this.consecutiveFailures = 0;
  }

  /**
   * Analisa um frame (base64 JPEG) com falha rápida se offline/sem endpoint,
   * timeout controlado e retry curto para caber dentro da cadência da sessão.
   */
  async analyzeFrame(base64Image) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.consecutiveFailures += 1;
      throw new Error('Sem conexão com a internet (offline).');
    }

    if (!this.endpointUrl) {
      this.consecutiveFailures += 1;
      throw new Error('Endpoint de visão não configurado para o modo câmera contínua.');
    }

    if (!base64Image) {
      throw new Error('Quadro da câmera ainda não disponível.');
    }

    let attempt = 0;
    let lastError = null;

    while (attempt <= this.maxRetries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(this.endpointUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: base64Image,
            context: 'street_walk_accessibility',
            categories: [
              'shops',
              'street',
              'traffic',
              'traffic_light_red_green',
              'curb_gutter_step_stairs',
              'pole_sign',
              'people'
            ]
          }),
          signal: controller.signal
        });

        clearTimeout(timer);

        if (!response.ok) {
          throw new Error(`Falha HTTP ${response.status} na API de visão.`);
        }

        const data = await response.json();
        this.consecutiveFailures = 0;

        const rawPriority = String(data.priority || '').toUpperCase();
        const priority = rawPriority === PRIORITY.HIGH ? PRIORITY.HIGH : PRIORITY.NORMAL;

        return {
          source: 'live_api',
          scenario: data.scenario || 'Leitura de rua',
          text: data.text || 'Ambiente analisado sem novos detalhes.',
          priority
        };
      } catch (err) {
        clearTimeout(timer);
        lastError =
          err?.name === 'AbortError'
            ? new Error(`Tempo esgotado (${this.timeoutMs} ms) na API de visão.`)
            : err;
        attempt += 1;

        if (attempt <= this.maxRetries) {
          const backoffMs = 400 * attempt;
          await new Promise((r) => setTimeout(r, backoffMs));
        }
      }
    }

    this.consecutiveFailures += 1;
    throw lastError || new Error('Falha desconhecida na análise visual.');
  }
}
