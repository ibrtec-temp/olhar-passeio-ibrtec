// js/simulation.js
import { PRIORITY } from './voiceQueue.js';

const SCENARIO_POOL = [
  {
    scenario: 'Calçada e comércio',
    text: 'Calçada livre à frente. À direita há uma farmácia e duas pessoas caminhando.',
    priority: PRIORITY.NORMAL
  },
  {
    scenario: 'Aproximação de guia e sarjeta',
    text: 'Atenção: guia e sarjeta a cerca de dois passos à frente.',
    priority: PRIORITY.HIGH
  },
  {
    scenario: 'Semáforo de pedestres',
    text: 'Semáforo vermelho para pedestres. Aguarde na calçada.',
    priority: PRIORITY.HIGH
  },
  {
    scenario: 'Travessia liberada',
    text: 'Semáforo verde para pedestres. Rua com fluxo moderado de veículos.',
    priority: PRIORITY.NORMAL
  },
  {
    scenario: 'Obstáculo vertical',
    text: 'Atenção: poste e placa de sinalização à frente, desvie levemente à esquerda.',
    priority: PRIORITY.HIGH
  },
  {
    scenario: 'Desnível / Escada',
    text: 'Atenção: desnível e degraus à frente na entrada da praça.',
    priority: PRIORITY.HIGH
  },
  {
    scenario: 'Área de praça',
    text: 'Área aberta de praça com bancos e algumas pessoas paradas.',
    priority: PRIORITY.NORMAL
  },
  {
    scenario: 'Trânsito próximo',
    text: 'Atenção: veículo se aproximando pela via lateral.',
    priority: PRIORITY.HIGH
  },
  {
    scenario: 'Corredor comercial',
    text: 'Rua comercial com padaria à esquerda e loja de roupas à frente.',
    priority: PRIORITY.NORMAL
  }
];

export class WalkSimulation {
  constructor() {
    this.index = 0;
  }

  reset() {
    this.index = 0;
  }

  /**
   * Retorna o relato correspondente ao instante simulado e à cadência escolhida.
   */
  getObservationAt(elapsedSeconds, cadenceSeconds = 10) {
    const safeCadence = Math.max(1, Number(cadenceSeconds) || 10);
    const stepNumber = Math.max(0, Math.floor(elapsedSeconds / safeCadence) - 1);
    const item = SCENARIO_POOL[(this.index + stepNumber) % SCENARIO_POOL.length];

    return {
      source: 'simulation',
      elapsedSeconds,
      scenario: item.scenario,
      text: item.text,
      priority: item.priority
    };
  }
}
