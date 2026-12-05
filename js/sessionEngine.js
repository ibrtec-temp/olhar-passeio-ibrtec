// js/sessionEngine.js
import { VoiceQueue, PRIORITY } from './voiceQueue.js';
import { WalkSimulation } from './simulation.js';
import { VisionClient } from './visionClient.js';

const MAX_LOG_ITEMS = 80;

const els = {
  durationSelect: document.getElementById('durationSelect'),
  cadenceSelect: document.getElementById('cadenceSelect'),
  modeSelect: document.getElementById('modeSelect'),
  simSpeedSelect: document.getElementById('simSpeedSelect'),
  startBtn: document.getElementById('startBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  stopBtn: document.getElementById('stopBtn'),
  testAlertBtn: document.getElementById('testAlertBtn'),
  testNetErrorBtn: document.getElementById('testNetErrorBtn'),
  statusBadge: document.getElementById('statusBadge'),
  remainingTime: document.getElementById('remainingTime'),
  elapsedTime: document.getElementById('elapsedTime'),
  cycleStats: document.getElementById('cycleStats'),
  cameraVideo: document.getElementById('cameraVideo'),
  captureCanvas: document.getElementById('captureCanvas'),
  simOverlay: document.getElementById('simOverlay'),
  simScenarioLabel: document.getElementById('simScenarioLabel'),
  priorityTag: document.getElementById('priorityTag'),
  speechState: document.getElementById('speechState'),
  lastSpokenText: document.getElementById('lastSpokenText'),
  eventLog: document.getElementById('eventLog')
};

const voiceQueue = new VoiceQueue({
  cooldownMs: 15000,
  onStateChange: (state) => {
    els.speechState.textContent = state.isSpeaking
      ? `Falando (${state.currentItem?.priority === PRIORITY.HIGH ? 'Alerta' : 'Contexto'})`
      : 'Voz livre';

    if (state.currentItem) {
      const isHigh = state.currentItem.priority === PRIORITY.HIGH;
      els.priorityTag.textContent = isHigh ? 'ALERTA CRÍTICO' : 'CONTEXTO';
      els.priorityTag.className = `tag ${isHigh ? 'tag-high' : 'tag-normal'}`;
      els.lastSpokenText.textContent = state.currentItem.text;
    }
  }
});

const simulation = new WalkSimulation();
const visionClient = new VisionClient({
  endpointUrl: '' // Plugue aqui seu endpoint real quando ativar o modo rua/API
});

const state = {
  status: 'idle', // 'idle' | 'running' | 'paused'
  totalSeconds: 20 * 60,
  elapsedSeconds: 0,
  cadenceSeconds: 10,
  nextCadenceAt: 10,
  cyclesCount: 0,
  errorCount: 0,
  forceNextError: false,
  cycleInFlight: false,
  tickTimer: null,
  stream: null
};

function formatMMSS(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function logEvent(message, level = 'info') {
  const li = document.createElement('li');
  const stamp = formatMMSS(state.elapsedSeconds);
  li.textContent = `[${stamp}] ${message}`;
  if (level === 'high') li.classList.add('log-high');
  if (level === 'warn') li.classList.add('log-warn');
  els.eventLog.prepend(li);

  while (els.eventLog.children.length > MAX_LOG_ITEMS) {
    els.eventLog.removeChild(els.eventLog.lastChild);
  }
}

function updateUI() {
  const remaining = Math.max(0, state.totalSeconds - state.elapsedSeconds);
  els.remainingTime.textContent = formatMMSS(remaining);
  els.elapsedTime.textContent = formatMMSS(state.elapsedSeconds);
  els.cycleStats.textContent = `${state.cyclesCount} ciclos • ${state.errorCount} falhas`;

  const isSim = els.modeSelect.value === 'simulation';
  els.simOverlay.classList.toggle('hidden', !isSim);
  els.cameraVideo.classList.toggle('hidden', isSim);

  els.statusBadge.className = 'badge';
  if (state.status === 'running') {
    els.statusBadge.textContent = 'Em andamento';
    els.statusBadge.classList.add('badge-running');
  } else if (state.status === 'paused') {
    els.statusBadge.textContent = 'Pausado';
    els.statusBadge.classList.add('badge-paused');
  } else {
    els.statusBadge.textContent = 'Parado';
    els.statusBadge.classList.add('badge-idle');
  }

  const isActive = state.status !== 'idle';
  els.durationSelect.disabled = isActive;
  els.cadenceSelect.disabled = isActive;

  els.startBtn.disabled = state.status === 'running';
  els.pauseBtn.disabled = state.status === 'idle';
  els.pauseBtn.textContent = state.status === 'paused' ? 'Retomar' : 'Pausar';
  els.stopBtn.disabled = state.status === 'idle';
}

async function startCameraIfNeeded() {
  if (els.modeSelect.value !== 'live') return;
  if (state.stream) return;

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Câmera não suportada neste navegador.');
  }

  state.stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false
  });
  els.cameraVideo.srcObject = state.stream;
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  els.cameraVideo.srcObject = null;
}

function captureFrameBase64() {
  const video = els.cameraVideo;
  if (!video.videoWidth || !video.videoHeight) return null;

  const canvas = els.captureCanvas;
  canvas.width = 480;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.65);
}

async function runCadenceCycle() {
  if (state.cycleInFlight) return;
  state.cycleInFlight = true;

  try {
    state.cyclesCount += 1;
    const isSim = els.modeSelect.value === 'simulation';

    if (state.forceNextError) {
      state.forceNextError = false;
      state.errorCount += 1;
      const msg = 'Falha simulada de rede ou API. Mantendo atenção na rota.';
      logEvent(msg, 'warn');
      voiceQueue.enqueue(msg, PRIORITY.HIGH, { force: true });
      updateUI();
      return;
    }

    if (isSim) {
      const obs = simulation.getObservationAt(state.elapsedSeconds, state.cadenceSeconds);
      els.simScenarioLabel.textContent = `${obs.scenario} (ciclo #${state.cyclesCount})`;
      logEvent(`${obs.scenario}: ${obs.text}`, obs.priority === PRIORITY.HIGH ? 'high' : 'info');
      voiceQueue.enqueue(obs.text, obs.priority);
      updateUI();
      return;
    }

    try {
      const frame = captureFrameBase64();
      const obs = await visionClient.analyzeFrame(frame);
      logEvent(`${obs.scenario}: ${obs.text}`, obs.priority === PRIORITY.HIGH ? 'high' : 'info');
      voiceQueue.enqueue(obs.text, obs.priority);
    } catch (err) {
      state.errorCount += 1;
      const errMsg =
        visionClient.consecutiveFailures >= 2
          ? 'Instabilidade contínua na conexão ou leitura visual. Recomenda-se cautela extra.'
          : 'Falha temporária na leitura visual. Tentando novamente no próximo ciclo.';
      logEvent(`${errMsg} (${err.message})`, 'warn');
      voiceQueue.enqueue(errMsg, PRIORITY.NORMAL);
    }

    updateUI();
  } finally {
    state.cycleInFlight = false;
  }
}

function stepClock() {
  if (state.status !== 'running') return;

  const isSim = els.modeSelect.value === 'simulation';
  const speed = isSim ? Number(els.simSpeedSelect.value || 1) : 1;

  const deltaSimSec = 0.25 * speed;
  state.elapsedSeconds = Math.min(state.totalSeconds, state.elapsedSeconds + deltaSimSec);

  if (state.elapsedSeconds >= state.nextCadenceAt && state.elapsedSeconds < state.totalSeconds) {
    while (state.nextCadenceAt <= state.elapsedSeconds) {
      state.nextCadenceAt += state.cadenceSeconds;
    }
    void runCadenceCycle();
  }

  if (state.elapsedSeconds >= state.totalSeconds) {
    finishSession('Sessão concluída.');
    return;
  }

  updateUI();
}

async function startSession() {
  const minutes = Number(els.durationSelect.value || 20);
  state.cadenceSeconds = Number(els.cadenceSelect.value || 10);
  state.totalSeconds = minutes * 60;
  state.elapsedSeconds = 0;
  state.nextCadenceAt = state.cadenceSeconds;
  state.cyclesCount = 0;
  state.errorCount = 0;
  state.cycleInFlight = false;
  simulation.reset();
  visionClient.resetFailures();
  voiceQueue.clearAll();
  voiceQueue.setPaused(false);

  try {
    await startCameraIfNeeded();
  } catch (err) {
    logEvent(`Aviso de câmera: ${err.message} — alternando para Modo Simulação.`, 'warn');
    els.modeSelect.value = 'simulation';
  }

  state.status = 'running';
  updateUI();

  const startMsg = `Passeio iniciado. Duração de ${minutes} minutos, relato a cada ${state.cadenceSeconds} segundos.`;
  logEvent(startMsg);
  voiceQueue.enqueue(startMsg, PRIORITY.NORMAL, { force: true });

  clearInterval(state.tickTimer);
  state.tickTimer = setInterval(stepClock, 250);
}

function togglePause() {
  if (state.status === 'running') {
    state.status = 'paused';
    voiceQueue.setPaused(true);
    logEvent('Sessão pausada.', 'warn');
  } else if (state.status === 'paused') {
    state.status = 'running';
    voiceQueue.setPaused(false);
    logEvent('Sessão retomada.');
  }
  updateUI();
}

function finishSession(reason = 'Sessão encerrada.') {
  clearInterval(state.tickTimer);
  state.tickTimer = null;
  state.status = 'idle';
  state.cycleInFlight = false;
  stopCamera();
  voiceQueue.clearAll();
  updateUI();
  logEvent(reason);
  setTimeout(() => {
    voiceQueue.enqueue(reason, PRIORITY.NORMAL, { force: true });
  }, 80);
}

// Eventos de UI
els.startBtn.addEventListener('click', startSession);
els.pauseBtn.addEventListener('click', togglePause);
els.stopBtn.addEventListener('click', () => finishSession('Sessão encerrada pelo usuário.'));

els.durationSelect.addEventListener('change', () => {
  if (state.status === 'idle') {
    state.totalSeconds = Number(els.durationSelect.value || 20) * 60;
    updateUI();
  }
});

els.modeSelect.addEventListener('change', async () => {
  if (els.modeSelect.value === 'simulation') {
    stopCamera();
  } else if (state.status !== 'idle') {
    try {
      await startCameraIfNeeded();
    } catch (err) {
      logEvent(`Aviso de câmera: ${err.message} — mantendo Modo Simulação.`, 'warn');
      els.modeSelect.value = 'simulation';
    }
  }
  updateUI();
});

els.testAlertBtn.addEventListener('click', () => {
  const alertText = 'Alerta imediato: semáforo vermelho e degrau à frente. Pare com segurança.';
  logEvent(`Teste manual de alerta: ${alertText}`, 'high');
  voiceQueue.enqueue(alertText, PRIORITY.HIGH, { force: true });
});

els.testNetErrorBtn.addEventListener('click', () => {
  state.forceNextError = true;
  logEvent('Falha de rede/API agendada para o próximo ciclo de cadência.', 'warn');
});

window.addEventListener('offline', () => {
  logEvent('Conexão de rede perdida (offline).', 'warn');
  if (state.status === 'running') {
    voiceQueue.enqueue('Sem conexão de rede no momento.', PRIORITY.NORMAL);
  }
});

window.addEventListener('online', () => {
  logEvent('Conexão de rede restabelecida.');
  visionClient.resetFailures();
});

// Inicialização visual
state.totalSeconds = Number(els.durationSelect.value || 20) * 60;
updateUI();
