(() => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const btnVoice = document.getElementById("btnVoiceCommand");
  const statusVoice = document.getElementById("voiceStatusText");

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "pt-BR";
    utter.rate = 1.02;

    if (recognition && listening) {
      try {
        pausedBySpeech = true;
        recognition.stop();
      } catch (_) {}
    }

    utter.onend = () => {
      pausedBySpeech = false;
      if (listening && recognition) {
        try {
          recognition.start();
        } catch (_) {}
      }
    };

    window.speechSynthesis.speak(utter);
  }

  function setStatus(msg) {
    if (statusVoice) statusVoice.textContent = msg;
  }

  function findSelectByHint(hints) {
    const selects = Array.from(document.querySelectorAll("select"));
    for (const sel of selects) {
      const labelText = (
        sel.getAttribute("aria-label") ||
        sel.closest("label")?.textContent ||
        sel.parentElement?.textContent ||
        sel.id ||
        sel.name ||
        ""
      ).toLowerCase();
      if (hints.some((h) => labelText.includes(h))) return sel;
    }
    return null;
  }

  function findButtonByHint(hints) {
    const buttons = Array.from(
      document.querySelectorAll("button, [role='button']")
    );
    for (const btn of buttons) {
      if (btn.id === "btnVoiceCommand") continue;
      const txt = (
        btn.getAttribute("aria-label") ||
        btn.textContent ||
        btn.id ||
        ""
      ).toLowerCase();
      if (hints.some((h) => txt.includes(h))) return btn;
    }
    return null;
  }

  function selectOptionByNumberOrText(selectEl, targetValue, fallbackKeywords = []) {
    if (!selectEl) return false;
    const options = Array.from(selectEl.options);

    if (targetValue !== null && targetValue !== undefined) {
      const numMatch = options.find((opt) => {
        const combined = `${opt.value} ${opt.textContent}`.toLowerCase();
        const digits = combined.match(/\d+/);
        return digits && Number(digits[0]) === Number(targetValue);
      });
      if (numMatch) {
        selectEl.value = numMatch.value;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    if (fallbackKeywords.length > 0) {
      const kwMatch = options.find((opt) => {
        const txt = `${opt.value} ${opt.textContent}`.toLowerCase();
        return fallbackKeywords.some((k) => txt.includes(k));
      });
      if (kwMatch) {
        selectEl.value = kwMatch.value;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
    return false;
  }

  function executeVoiceCommand(rawTranscript) {
    const cmd = rawTranscript.toLowerCase().trim();
    setStatus(`Ouvido: "${rawTranscript}"`);

    const numMatch = cmd.match(/\b(\d+)\b/);
    const num = numMatch ? Number(numMatch[1]) : null;

    // 1. Duração da sessão
    if (cmd.includes("duração") || cmd.includes("duracao") || cmd.includes("minutos") || cmd.includes("minuto")) {
      const selDuracao = findSelectByHint(["duração", "duracao", "minuto"]);
      if (selectOptionByNumberOrText(selDuracao, num)) {
        speak(`Duração ajustada${num ? ` para ${num} minutos` : ""}.`);
        return;
      }
    }

    // 2. Cadência de relato
    if (cmd.includes("cadência") || cmd.includes("cadencia") || cmd.includes("segundos") || cmd.includes("segundo")) {
      const selCadencia = findSelectByHint(["cadência", "cadencia", "segundo"]);
      if (selectOptionByNumberOrText(selCadencia, num)) {
        speak(`Cadência ajustada${num ? ` para ${num} segundos` : ""}.`);
        return;
      }
    }

    // 3. Modo de operação
    if (cmd.includes("modo")) {
      const selModo = findSelectByHint(["modo", "operação", "operacao"]);
      if (cmd.includes("simula")) {
        selectOptionByNumberOrText(selModo, null, ["simula"]);
        speak("Modo simulação selecionado.");
        return;
      }
      if (cmd.includes("câmera") || cmd.includes("camera") || cmd.includes("api")) {
        selectOptionByNumberOrText(selModo, null, ["câmera", "camera", "api"]);
        speak("Modo câmera e API selecionado.");
        return;
      }
    }

    // 4. Velocidade da simulação
    if (cmd.includes("velocidade") || /\b[1-9]\s*x\b/.test(cmd)) {
      const xMatch = cmd.match(/\b([1-9])\s*x\b/);
      const velNum = xMatch ? Number(xMatch[1]) : num;
      const selVel = findSelectByHint(["velocidade"]);
      if (selectOptionByNumberOrText(selVel, velNum)) {
        speak(`Velocidade ajustada${velNum ? ` para ${velNum}x` : ""}.`);
        return;
      }
    }

    // 5. Alerta crítico
    if (cmd.includes("alerta") || cmd.includes("semáforo") || cmd.includes("semaforo") || cmd.includes("degrau")) {
      const btnAlerta = findButtonByHint(["alerta", "crítico", "critico", "semáforo", "degrau"]);
      if (btnAlerta) {
        btnAlerta.click();
        return;
      }
    }

    // 6. Iniciar sessão
    if (cmd.includes("iniciar") || cmd.includes("começar") || cmd.includes("comecar")) {
      const btnIniciar = findButtonByHint(["iniciar", "começar", "comecar"]);
      if (btnIniciar) {
        btnIniciar.click();
        speak("Sessão iniciada.");
        return;
      }
    }

    // 7. Pausar / Retomar
    if (cmd.includes("pausar") || cmd.includes("pausa")) {
      const btnPausar = findButtonByHint(["pausar", "retomar", "continuar"]);
      if (btnPausar) {
        btnPausar.click();
        speak("Comando de pausa executado.");
        return;
      }
    }

    // 8. Encerrar / Parar
    if (cmd.includes("encerrar") || cmd.includes("finalizar") || cmd.includes("parar sessão") || cmd.includes("parar sessao")) {
      const btnEncerrar = findButtonByHint(["encerrar", "finalizar"]);
      if (btnEncerrar) {
        btnEncerrar.click();
        speak("Sessão encerrada.");
        return;
      }
    }

    speak(`Comando não reconhecido: ${rawTranscript}. Diga iniciar sessão, duração, cadência, velocidade ou alerta crítico.`);
  }

  let recognition = null;
  let listening = false;
  let pausedBySpeech = false;

  if (!SpeechRecognition) {
    if (btnVoice) {
      btnVoice.disabled = true;
      btnVoice.textContent = "Voz indisponível neste navegador";
    }
    setStatus("Reconhecimento de voz não suportado neste navegador.");
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "pt-BR";
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onstart = () => {
    listening = true;
    if (btnVoice) {
      btnVoice.classList.add("voice-active");
      btnVoice.setAttribute("aria-pressed", "true");
      btnVoice.textContent = "🎙️ Ouvindo (fale um comando)";
    }
    setStatus("Microfone ativo em português.");
  };

  recognition.onresult = (event) => {
    const lastResult = event.results[event.results.length - 1];
    if (lastResult && lastResult.isFinal) {
      executeVoiceCommand(lastResult[0].transcript);
    }
  };

  recognition.onerror = (event) => {
    if (pausedBySpeech) return;
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      listening = false;
      if (btnVoice) {
        btnVoice.classList.remove("voice-active");
        btnVoice.setAttribute("aria-pressed", "false");
        btnVoice.textContent = "🎙️ Ativar Comando por Voz";
      }
      setStatus("Permissão de microfone negada.");
      speak("Permissão de microfone negada. Libere o microfone no navegador.");
    } else if (event.error !== "no-speech") {
      setStatus(`Aviso de voz: ${event.error}`);
    }
  };

  recognition.onend = () => {
    if (listening && !pausedBySpeech) {
      try {
        recognition.start();
      } catch (_) {}
    } else if (!listening) {
      if (btnVoice) {
        btnVoice.classList.remove("voice-active");
        btnVoice.setAttribute("aria-pressed", "false");
        btnVoice.textContent = "🎙️ Ativar Comando por Voz";
      }
      setStatus("Comando por voz desligado.");
    }
  };

  if (btnVoice) {
    btnVoice.addEventListener("click", () => {
      if (!listening) {
        listening = true;
        try {
          recognition.start();
          speak("Comando por voz ativado.");
        } catch (err) {
          listening = false;
          setStatus("Não foi possível iniciar o microfone.");
        }
      } else {
        listening = false;
        try {
          recognition.stop();
        } catch (_) {}
        speak("Comando por voz desativado.");
      }
    });
  }
})();