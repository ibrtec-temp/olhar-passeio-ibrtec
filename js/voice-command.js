(() => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const btnVoice = document.getElementById("btnVoiceCommand");
  const statusVoice = document.getElementById("voiceStatusText");

  let recognition = null;
  let isListening = false;
  let isSpeaking = false;
  let lastCommandText = "";
  let lastCommandTime = 0;
  let lastSpokenText = "";
  let lastSpokenTime = 0;

  function speakOnce(text) {
    if (!("speechSynthesis" in window) || !text) return;
    const now = Date.now();
    if (text === lastSpokenText && now - lastSpokenTime < 4000) return;

    lastSpokenText = text;
    lastSpokenTime = now;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "pt-BR";
      utter.rate = 1.02;

      isSpeaking = true;
      if (recognition && isListening) {
        try {
          recognition.abort();
        } catch (_) {}
      }

      utter.onend = () => {
        isSpeaking = false;
      };
      utter.onerror = () => {
        isSpeaking = false;
      };

      window.speechSynthesis.speak(utter);
    } catch (_) {
      isSpeaking = false;
    }
  }

  function setStatus(msg) {
    if (statusVoice) statusVoice.textContent = msg;
  }

  function setButtonState(listening) {
    isListening = listening;
    if (!btnVoice) return;
    btnVoice.classList.toggle("voice-active", listening);
    btnVoice.setAttribute("aria-pressed", String(listening));
    btnVoice.textContent = listening ? "🎙️ Ouvindo..." : "🎙️ Comando por Voz";
  }

  function selectByNumber(selectEl, num) {
    if (!selectEl || num === null || Number.isNaN(num)) return false;
    const match = Array.from(selectEl.options).find((opt) => {
      const m = `${opt.value} ${opt.textContent}`.match(/\d+/);
      return m && Number(m[0]) === Number(num);
    });
    if (!match) return false;
    selectEl.value = match.value;
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function selectByKeyword(selectEl, keywords) {
    if (!selectEl) return false;
    const match = Array.from(selectEl.options).find((opt) => {
      const txt = `${opt.value} ${opt.textContent}`.toLowerCase();
      return keywords.some((k) => txt.includes(k));
    });
    if (!match) return false;
    selectEl.value = match.value;
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function handleCommand(rawText) {
    const cleaned = (rawText || "").toLowerCase().trim();
    if (!cleaned) return;

    const now = Date.now();
    if (cleaned === lastCommandText && now - lastCommandTime < 3500) {
      return;
    }
    lastCommandText = cleaned;
    lastCommandTime = now;

    setStatus(`Comando: "${rawText.trim()}"`);

    const numMatch = cleaned.match(/\b(\d+)\b/);
    const num = numMatch ? Number(numMatch[1]) : null;

    if (cleaned.includes("duração") || cleaned.includes("duracao") || cleaned.includes("minuto")) {
      const sel = document.getElementById("durationSelect");
      if (selectByNumber(sel, num)) {
        speakOnce(`Duração ${num} minutos.`);
        return;
      }
    }

    if (cleaned.includes("cadência") || cleaned.includes("cadencia") || cleaned.includes("segundo")) {
      const sel = document.getElementById("cadenceSelect");
      if (selectByNumber(sel, num)) {
        speakOnce(`Cadência ${num} segundos.`);
        return;
      }
    }

    if (cleaned.includes("velocidade") || /\b[1-9]\s*x\b/.test(cleaned)) {
      const xMatch = cleaned.match(/\b([1-9])\s*x\b/);
      const vel = xMatch ? Number(xMatch[1]) : num;
      const sel = document.getElementById("speedSelect");
      if (selectByNumber(sel, vel)) {
        speakOnce(`Velocidade ${vel}x.`);
        return;
      }
    }

    if (cleaned.includes("simula")) {
      const sel = document.getElementById("modeSelect");
      if (selectByKeyword(sel, ["simula"])) {
        speakOnce("Modo simulação.");
        return;
      }
    }

    if (cleaned.includes("câmera") || cleaned.includes("camera") || cleaned.includes("api")) {
      const sel = document.getElementById("modeSelect");
      if (selectByKeyword(sel, ["camera", "câmera", "api"])) {
        speakOnce("Modo câmera e API.");
        return;
      }
    }

    if (cleaned.includes("detalh")) {
      const btn = document.getElementById("btnDetailMore");
      if (btn) {
        btn.click();
        return;
      }
    }

    if (cleaned.includes("repet")) {
      const btn = document.getElementById("btnRepeatVoice");
      if (btn) {
        btn.click();
        return;
      }
    }
    if (cleaned.includes("alerta") || cleaned.includes("semáforo") || cleaned.includes("semaforo") || cleaned.includes("degrau")) {
      const btn = document.getElementById("btnCriticalAlert");
      if (btn) {
        btn.click();
        speakOnce("Alerta crítico disparado.");
        return;
      }
    }

    if (cleaned.includes("iniciar") || cleaned.includes("começar") || cleaned.includes("comecar")) {
      const btn = document.getElementById("btnStart");
      if (btn && !btn.disabled) {
        btn.click();
        speakOnce("Sessão iniciada.");
        return;
      }
    }

    if (cleaned.includes("pausar") || cleaned.includes("pausa")) {
      const btn = document.getElementById("btnPause");
      if (btn && !btn.disabled) {
        btn.click();
        speakOnce("Pausado.");
        return;
      }
    }

    if (cleaned.includes("encerrar") || cleaned.includes("parar")) {
      const btn = document.getElementById("btnStop");
      if (btn && !btn.disabled) {
        btn.click();
        speakOnce("Sessão encerrada.");
        return;
      }
    }

    setStatus(`Não reconhecido: "${rawText.trim()}"`);
    speakOnce("Comando não reconhecido.");
  }

  if (!SpeechRecognition) {
    if (btnVoice) {
      btnVoice.disabled = true;
      btnVoice.textContent = "Voz indisponível";
    }
    setStatus("Voz não suportada neste navegador.");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "pt-BR";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    setButtonState(true);
    setStatus("Ouvindo um comando...");
  };

  recognition.onresult = (event) => {
    const res = event.results && event.results[0] && event.results[0][0];
    if (res && res.transcript) {
      handleCommand(res.transcript);
    }
  };

  recognition.onerror = (event) => {
    setButtonState(false);
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      setStatus("Permissão de microfone negada.");
      speakOnce("Permissão de microfone negada.");
    } else if (event.error === "no-speech") {
      setStatus("Nenhuma fala detectada. Toque para tentar de novo.");
    } else {
      setStatus(`Voz encerrada (${event.error}). Toque novamente.`);
    }
  };

  recognition.onend = () => {
    setButtonState(false);
    if (!isSpeaking && statusVoice && statusVoice.textContent.startsWith("Ouvindo")) {
      setStatus("Pronto. Toque para falar um comando.");
    }
  };

  if (btnVoice) {
    btnVoice.addEventListener("click", () => {
      if (isListening) {
        try {
          recognition.stop();
        } catch (_) {}
        setButtonState(false);
        setStatus("Microfone parado.");
        return;
      }

      try {
        recognition.start();
      } catch (_) {
        setButtonState(false);
        setStatus("Toque novamente para ativar o microfone.");
      }
    });
  }
})();