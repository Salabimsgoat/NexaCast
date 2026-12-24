"use strict";
/* NexaCast — transmissão de tela WebRTC otimizada para GPUs antigas (HD 3000) e novas.
   Site estático: a sinalização (PeerJS Cloud) só apresenta host e espectadores;
   o vídeo vai direto entre os PCs, com relay TURN apenas se a rede bloquear. */

const $ = (id) => document.getElementById(id);
const els = {
  gpuChip: $("gpuChip"), statusChip: $("statusChip"), statusText: $("statusText"),
  stage: $("stage"), video: $("stageVideo"), stageEmpty: $("stageEmpty"),
  stageTitle: $("stageTitle"), stageSubtitle: $("stageSubtitle"),
  liveBadge: $("liveBadge"), liveTimer: $("liveTimer"), stageStats: $("stageStats"),
  stageControls: $("stageControls"), btnSound: $("btnSound"), btnPip: $("btnPip"), btnFullscreen: $("btnFullscreen"),
  viewHome: $("viewHome"), viewHost: $("viewHost"), viewWatch: $("viewWatch"),
  btnGoHost: $("btnGoHost"), joinInput: $("joinInput"), btnJoin: $("btnJoin"), joinHint: $("joinHint"),
  btnHostBack: $("btnHostBack"), gpuName: $("gpuName"), gpuRec: $("gpuRec"),
  presetGrid: $("presetGrid"), modeSegmented: $("modeSegmented"), modeHint: $("modeHint"),
  optSystemAudio: $("optSystemAudio"), optMic: $("optMic"),
  roomBox: $("roomBox"), roomLink: $("roomLink"), roomCode: $("roomCode"), btnCopyLink: $("btnCopyLink"),
  btnCreateRoom: $("btnCreateRoom"), btnShare: $("btnShare"), btnStop: $("btnStop"),
  viewersBox: $("viewersBox"), viewerCount: $("viewerCount"), viewerList: $("viewerList"), uploadHint: $("uploadHint"),
  btnWatchBack: $("btnWatchBack"), watchCode: $("watchCode"), viewerName: $("viewerName"),
  btnWatch: $("btnWatch"), watchControls: $("watchControls"), viewerQuality: $("viewerQuality"),
  viewerVolume: $("viewerVolume"), watchHint: $("watchHint"),
  log: $("log"), toast: $("toast"),
};

const PRESETS = [
  { id: "eco",         name: "Eco",          width: 640,  height: 360,  fps: 30, bitrate: 800_000,   note: "internet fraca" },
  { id: "liso",        name: "Liso",         width: 854,  height: 480,  fps: 30, bitrate: 1_600_000, note: "ideal HD 3000", tag: "HD 3000" },
  { id: "equilibrado", name: "Equilibrado",  width: 1280, height: 720,  fps: 30, bitrate: 3_000_000, note: "720p leve" },
  { id: "jogo60",      name: "Jogo 60",      width: 1280, height: 720,  fps: 60, bitrate: 5_000_000, note: "720p60" },
  { id: "fullhd",      name: "Full HD",      width: 1920, height: 1080, fps: 30, bitrate: 6_000_000, note: "1080p30" },
  { id: "fullhd60",    name: "Full HD 60",   width: 1920, height: 1080, fps: 60, bitrate: 10_000_000, note: "GPU nova" },
];
const presetById = (id) => PRESETS.find((p) => p.id === id) || PRESETS[1];
const fmtMbps = (bps) => (bps / 1_000_000).toFixed(bps >= 10_000_000 ? 0 : 1).replace(".", ",") + " Mbps";
const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const mm = String(m).padStart(2, "0"), sss = String(ss).padStart(2, "0");
  return h ? `${h}:${mm}:${sss}` : `${mm}:${sss}`;
};

let toastTimer = 0;
function toast(msg, ms = 3400) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, ms);
}
function log(msg, kind = "") {
  const li = document.createElement("li");
  if (kind) li.className = "is-" + kind;
  li.textContent = msg;
  els.log.prepend(li);
  while (els.log.children.length > 7) els.log.lastChild.remove();
}
function setStatus(text, kind = "") {
  els.statusText.textContent = text;
  els.statusChip.className = "chip chip-status" + (kind ? " is-" + kind : "");
}
function showView(name) {
  els.viewHome.hidden = name !== "home";
  els.viewHost.hidden = name !== "host";
  els.viewWatch.hidden = name !== "watch";
}
function setStageEmpty(title, subtitle) {
  els.stageEmpty.hidden = false;
  els.video.removeAttribute("srcObject");
  if (title) els.stageTitle.textContent = title;
  if (subtitle) els.stageSubtitle.textContent = subtitle;
}

/* ---------- detecção de GPU ---------- */
function detectGpu() {
  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
    }
  } catch (_) { /* sem WebGL: cai no padrão */ }
  const r = renderer.toLowerCase();
  const clean = renderer.replace(/^ANGLE \(|\)$/g, "").replace(/,.*$/, "").trim();
  let tier = "unknown", preset = "equilibrado", rec = "Preset Equilibrado (720p30) pra começar liso; sobe se sobrar fôlego.";
  if (/hd graphics (2000|3000|4000|2500)|hd graphics p3000|gma|ironlake|sandybridge|ivybridge/.test(r)) {
    tier = "old-intel"; preset = "liso";
    rec = "GPU antiga detectada: preset Liso (480p30) + H.264 na frente. É o ponto liso da HD 3000.";
  } else if (/uhd graphics|iris|hd graphics (5|6)\d\d|intel.*(uhd|iris)/.test(r)) {
    tier = "intel"; preset = "equilibrado";
    rec = "Intel integrada: Equilibrado (720p30) liso; Jogo 60 se o jogo for leve.";
  } else if (/geforce|radeon rx|radeon pro|quadro|arc a|apple m/.test(r)) {
    tier = "discrete"; preset = "jogo60";
    rec = "GPU forte: Jogo 60 (720p60) de saída; Full HD 60 se a internet aguentar.";
  } else if (/radeon|vega|adreno|mali/.test(r)) {
    tier = "integrated"; preset = "equilibrado";
    rec = "GPU integrada: Equilibrado (720p30) pra começar.";
  }
  return { renderer: clean || "não identificada pelo navegador", tier, preset, rec };
}
const gpu = detectGpu();
els.gpuChip.textContent = gpu.renderer;
els.gpuChip.title = "GPU detectada: " + gpu.renderer;
els.gpuName.textContent = gpu.renderer;
els.gpuRec.textContent = gpu.rec;

/* ---------- estado ---------- */
const state = {
  role: null,               // "host" | "viewer"
  presetId: gpu.preset,
  mode: "motion",           // motion | detail
  peer: null,
  roomCode: null,
  live: false,
  liveSince: 0,
  captureStream: null,      // stream bruto do getDisplayMedia
  sendStream: null,         // stream enviado (pode ter mic mixado)
  micStream: null,
  audioCtx: null,
  viewers: new Map(),       // peerId -> {name, data, call, quality, adaptive, stats...}
  watch: { code: null, data: null, call: null, retryTimer: 0, joined: false },
  statsTimer: 0,
  wakeLock: null,
};

/* ---------- presets / modo (UI) ---------- */
function renderPresets() {
  els.presetGrid.innerHTML = "";
  for (const p of PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "preset" + (p.id === state.presetId ? " is-active" : "");
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", p.id === state.presetId ? "true" : "false");
    b.innerHTML = `<span class="p-name">${p.name}${p.tag ? `<span class="p-tag">${p.tag}</span>` : ""}</span>
      <span class="p-spec">${p.width}×${p.height} · ${p.fps} fps · ${fmtMbps(p.bitrate)}</span>
      <span class="p-spec">${p.note}</span>`;
    b.addEventListener("click", () => selectPreset(p.id));
    els.presetGrid.appendChild(b);
  }
}
async function selectPreset(id) {
  if (state.presetId === id) return;
  state.presetId = id;
  renderPresets();
  const p = presetById(id);
  log(`Qualidade: ${p.name} (${p.width}×${p.height} · ${p.fps} fps · ${fmtMbps(p.bitrate)} por espectador).`);
  if (state.live && state.captureStream) {
    const track = state.captureStream.getVideoTracks()[0];
    if (track) {
      try {
        await track.applyConstraints({
          width: { ideal: p.width, max: p.width },
          height: { ideal: p.height, max: p.height },
          frameRate: { ideal: p.fps, max: p.fps },
        });
      } catch (_) { /* sender params abaixo seguram a mudança */ }
    }
    for (const v of state.viewers.values()) applySenderParams(v);
    broadcastState();
  }
}
els.modeSegmented.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-mode]");
  if (!btn) return;
  state.mode = btn.dataset.mode;
  for (const b of els.modeSegmented.querySelectorAll(".seg")) b.classList.toggle("is-active", b === btn);
  els.modeHint.textContent = state.mode === "motion"
    ? "Prioriza FPS: se apertar, a resolução cai antes do movimento travar."
    : "Prioriza nitidez: se apertar, o FPS cai antes do texto borrar.";
  const track = state.captureStream?.getVideoTracks()[0];
  if (track && "contentHint" in track) track.contentHint = state.mode;
  for (const v of state.viewers.values()) applySenderParams(v);
});

/* ---------- SDP: H.264 na frente (encode por hardware nas Intel), VP8 depois ---------- */
function preferCodecs(sdp) {
  try {
    const lines = sdp.split(/\r\n|\n/);
    const rtpmap = new Map();   // payload -> codec
    const apt = new Map();      // rtx payload -> payload original
    for (const line of lines) {
      let m = line.match(/^a=rtpmap:(\d+) ([^/]+)/);
      if (m) rtpmap.set(m[1], m[2].toUpperCase());
      m = line.match(/^a=fmtp:(\d+) .*apt=(\d+)/);
      if (m) apt.set(m[1], m[2]);
    }
    const rank = (codec) => ({ H264: 0, VP8: 1, VP9: 2, AV1: 3 }[codec] ?? 4);
    return lines.map((line) => {
      if (!line.startsWith("m=video ")) return line;
      const parts = line.split(" ");
      const head = parts.slice(0, 3);
      const payloads = parts.slice(3);
      const primaries = payloads.filter((pt) => !apt.has(pt));
      const ordered = [];
      const sorted = [...primaries].sort((a, b) => rank(rtpmap.get(a)) - rank(rtpmap.get(b)));
      for (const pt of sorted) {
        ordered.push(pt);
        for (const [rtx, orig] of apt) if (orig === pt && payloads.includes(rtx)) ordered.push(rtx);
      }
      for (const pt of payloads) if (!ordered.includes(pt)) ordered.push(pt);
      return [...head, ...ordered].join(" ");
    }).join("\r\n");
  } catch (_) {
    return sdp;
  }
}

/* ---------- código da sala ---------- */
function makeRoomCode() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
const hostPeerId = (code) => "nexacast-" + code;
const prettyCode = (code) => code.replace(/(.{4})(.{4})(.{2})/, "$1-$2-$3");
function roomLinkFor(code) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("sala", code);
  return url.toString();
}
function parseRoomInput(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const sala = url.searchParams.get("sala");
    if (sala) return sala.toLowerCase().replace(/[^a-z0-9]/g, "");
  } catch (_) { /* não é URL: tenta como código */ }
  const code = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return code.length >= 8 ? code : null;
}

/* ---------- HOST ---------- */
function newPeer(id) {
  // Mesmo STUN/TURN padrão do PeerJS Cloud, com pool de candidatos ICE pra
  // conexão abrir mais rápido e bundle único pra não negociar canais à toa.
  const options = {
    debug: 1,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
        { urls: "stun:openrelay.metered.ca:80" },
        {
          // Relay público do PeerJS (UDP e TCP).
          urls: [
            "turn:eu-0.turn.peerjs.com:3478",
            "turn:us-0.turn.peerjs.com:3478",
            "turn:eu-0.turn.peerjs.com:3478?transport=tcp",
            "turn:us-0.turn.peerjs.com:3478?transport=tcp",
          ],
          username: "peerjs",
          credential: "peerjsp",
        },
        {
          // OpenRelay (Metered): relay nas portas 80/443, UDP/TCP/TLS —
          // atravessa rede que bloqueia UDP e porta 3478.
          urls: [
            "turn:openrelay.metered.ca:80",
            "turn:openrelay.metered.ca:443",
            "turn:openrelay.metered.ca:80?transport=tcp",
            "turn:openrelay.metered.ca:443?transport=tcp",
            "turns:openrelay.metered.ca:443?transport=tcp",
          ],
          username: "openrelayproject",
          credential: "openrelayproject",
        },
      ],
      iceCandidatePoolSize: 4,
      bundlePolicy: "max-bundle",
      rtcpMuxPolicy: "require",
    },
  };
  return id ? new Peer(id, options) : new Peer(options);
}

function createRoom() {
  if (state.peer) return;
  state.role = "host";
  els.btnCreateRoom.disabled = true;
  els.btnCreateRoom.textContent = "Criando sala…";
  setStatus("criando sala…");
  const code = makeRoomCode();
  const peer = newPeer(hostPeerId(code));
  state.peer = peer;
  state.roomCode = code;

  peer.on("open", () => {
    els.roomBox.hidden = false;
    els.roomLink.value = roomLinkFor(code);
    els.roomCode.textContent = prettyCode(code);
    els.btnCreateRoom.hidden = true;
    els.btnShare.hidden = false;
    els.viewersBox.hidden = false;
    renderViewers();
    setStatus("sala aberta — aguardando você compartilhar", "ok");
    log("Sala criada. Manda o link pra quem vai assistir.", "ok");
    toast("Sala criada — copia o link e manda pra galera");
  });
  peer.on("connection", (data) => onViewerData(data));
  peer.on("call", (call) => { try { call.close(); } catch (_) {} }); // host nunca recebe mídia
  peer.on("disconnected", () => {
    log("Sinalização caiu; tentando reconectar (quem já assiste não cai).", "warn");
    setTimeout(() => { try { peer.reconnect(); } catch (_) {} }, 1500);
  });
  peer.on("error", (err) => {
    if (err.type === "unavailable-id") {
      log("Código colidiu com outra sala; gerando outro…", "warn");
      try { peer.destroy(); } catch (_) {}
      state.peer = null;
      els.btnCreateRoom.disabled = false;
      createRoom();
      return;
    }
    log("Erro de conexão: " + err.type + ". Confere a internet e tenta de novo.", "error");
    setStatus("erro de conexão", "live");
    els.btnCreateRoom.disabled = false;
    els.btnCreateRoom.textContent = "1 · Criar sala e gerar link";
  });
}

function onViewerData(data) {
  const id = data.peer;
  let viewer = state.viewers.get(id);
  if (!viewer) {
    viewer = {
      id, name: "espectador", data: null, call: null,
      quality: "auto", adaptive: 0, cpuStreak: 0, calmStreak: 0, bwLevel: 0,
      lastBytes: 0, lastAt: 0, bitrate: 0, fps: 0, width: 0, height: 0,
      codec: "", encoder: "", hwEncoder: null, limitation: "none", rttMs: null, pingAt: 0,
    };
    state.viewers.set(id, viewer);
  }
  viewer.data = data;
  data.on("open", () => watchIce(data.peerConnection, "Espectador"));
  data.on("data", (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "watch") {
      viewer.name = String(msg.name || "espectador").slice(0, 24) || "espectador";
      log(`${viewer.name} entrou na sala.`);
      renderViewers();
      sendToViewer(viewer, { t: "state", live: state.live, preset: presetById(state.presetId).name });
      if (state.live) callViewer(viewer);
    } else if (msg.t === "quality") {
      viewer.quality = ["auto", "alta", "media", "baixa"].includes(msg.q) ? msg.q : "auto";
      applySenderParams(viewer);
      log(`${viewer.name} pediu qualidade ${viewer.quality}.`);
    } else if (msg.t === "pong") {
      if (viewer.pingAt) viewer.rttMs = Math.round(performance.now() - viewer.pingAt);
    }
  });
  const drop = () => {
    if (viewer.call) { try { viewer.call.close(); } catch (_) {} viewer.call = null; }
    if (state.viewers.delete(id)) {
      log(`${viewer.name} saiu.`);
      renderViewers();
    }
  };
  data.on("close", drop);
  data.on("error", drop);
}

function watchIce(pc, label) {
  if (!pc || pc.__nexacastIceWatched) return;
  pc.__nexacastIceWatched = true;
  pc.addEventListener("iceconnectionstatechange", () => {
    const s = pc.iceConnectionState;
    if (s === "failed") log(`${label}: a rede bloqueou a conexão direta e o relay não respondeu (ICE failed).`, "error");
    else if (s === "disconnected") log(`${label}: conexão instável (ICE disconnected), tentando recuperar…`, "warn");
  });
}

function sendToViewer(viewer, msg) {
  try { if (viewer.data && viewer.data.open) viewer.data.send(msg); } catch (_) {}
}
function broadcastState() {
  for (const v of state.viewers.values()) {
    sendToViewer(v, { t: "state", live: state.live, preset: presetById(state.presetId).name });
  }
}

function callViewer(viewer) {
  if (!state.live || !state.sendStream || viewer.call) return;
  const call = state.peer.call(viewer.id, state.sendStream, {
    metadata: { app: "nexacast", preset: state.presetId },
    sdpTransform: preferCodecs,
  });
  if (!call) return;
  viewer.call = call;
  const tune = () => applySenderParams(viewer);
  tune();
  setTimeout(tune, 600);
  setTimeout(tune, 2000);
  call.on("close", () => { if (viewer.call === call) viewer.call = null; renderViewers(); });
  call.on("error", () => { if (viewer.call === call) viewer.call = null; renderViewers(); });
  renderViewers();
}

/* Parâmetros do encoder por espectador: teto de bitrate/FPS, escala e prioridade.
   É aqui que a HD 3000 respira: nada de fila acumulando, quadro atrasado é descartado. */
function applySenderParams(viewer) {
  const pc = viewer.call?.peerConnection;
  if (!pc || !state.sendStream) return;
  const p = presetById(state.presetId);
  const track = state.sendStream.getVideoTracks()[0];
  const settings = track?.getSettings?.() || {};
  const capW = settings.width || p.width;

  let scale = Math.max(1, capW / p.width);
  let bitrate = p.bitrate;
  let fps = p.fps;
  if (viewer.quality === "media") { scale *= 1.5; bitrate *= 0.55; }
  if (viewer.quality === "baixa") { scale *= 2.2; bitrate *= 0.3; fps = Math.min(fps, 24); }
  // Adaptação automática (CPU/banda): degraus suaves, sem renegociar.
  const adaptScale = [1, 1.25, 1.6, 2][viewer.adaptive] || 1;
  const adaptBitrate = [1, 0.8, 0.62, 0.45][viewer.adaptive] || 1;
  const bwBitrate = [1, 0.75, 0.55, 0.4][viewer.bwLevel] || 1;
  scale *= adaptScale;
  bitrate *= adaptBitrate * bwBitrate;
  if (viewer.adaptive >= 2 && state.mode === "motion") fps = Math.min(fps, 30);
  if (viewer.adaptive >= 3) fps = Math.min(fps, 24);

  for (const sender of pc.getSenders()) {
    if (!sender.track) continue;
    try {
      if (sender.track.kind === "video") {
        if ("degradationPreference" in sender) {
          sender.degradationPreference = state.mode === "motion" ? "maintain-framerate" : "maintain-resolution";
        }
        const params = sender.getParameters();
        if (!params.encodings?.length) params.encodings = [{}];
        Object.assign(params.encodings[0], {
          maxBitrate: Math.round(bitrate),
          maxFramerate: fps,
          scaleResolutionDownBy: Math.round(scale * 100) / 100,
          priority: "high",
          networkPriority: "high",
        });
        sender.setParameters(params).catch(() => {});
      } else if (sender.track.kind === "audio") {
        const params = sender.getParameters();
        if (!params.encodings?.length) params.encodings = [{}];
        params.encodings[0].maxBitrate = 64_000;
        params.encodings[0].priority = "high";
        sender.setParameters(params).catch(() => {});
      }
    } catch (_) { /* navegador sem suporte a algum parâmetro: segue com o resto */ }
  }
}

async function startSharing() {
  if (!state.peer || state.live) return;
  const p = presetById(state.presetId);
  els.btnShare.disabled = true;
  els.btnShare.textContent = "Escolhe a tela/janela…";
  let capture;
  try {
    capture = await navigator.mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: p.width, max: p.width },
        height: { ideal: p.height, max: p.height },
        frameRate: { ideal: p.fps, max: p.fps },
        cursor: "always",
      },
      audio: els.optSystemAudio.checked
        ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        : false,
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
      systemAudio: "include",
      monitorTypeSurfaces: "include",
    });
  } catch (err) {
    els.btnShare.disabled = false;
    els.btnShare.textContent = "2 · Compartilhar tela e entrar ao vivo";
    if (err && err.name === "NotAllowedError") log("Compartilhamento cancelado. A sala continua aberta.", "warn");
    else log("Não consegui capturar a tela: " + (err?.message || err), "error");
    return;
  }

  state.captureStream = capture;
  const vTrack = capture.getVideoTracks()[0];
  if (vTrack && "contentHint" in vTrack) vTrack.contentHint = state.mode;
  vTrack?.addEventListener("ended", () => stopSharing("Você parou o compartilhamento pelo navegador."));

  let sendStream = capture;
  const hasSystemAudio = capture.getAudioTracks().length > 0;
  if (els.optMic.checked) {
    try {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      state.micStream = mic;
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      state.audioCtx = ctx;
      const dest = ctx.createMediaStreamDestination();
      if (hasSystemAudio) ctx.createMediaStreamSource(new MediaStream(capture.getAudioTracks())).connect(dest);
      ctx.createMediaStreamSource(mic).connect(dest);
      sendStream = new MediaStream([vTrack, ...dest.stream.getAudioTracks()]);
      log("Microfone mixado com o áudio da tela.");
    } catch (_) {
      log("Microfone negado/indisponível; transmitindo sem ele.", "warn");
    }
  }
  if (els.optSystemAudio.checked && !hasSystemAudio && !state.micStream) {
    log("Sem áudio da tela: no Linux o portal costuma não entregar o som do sistema. Compartilhar uma aba no Chrome/Edge traz o áudio dela; ou liga o microfone.", "warn");
  }
  state.sendStream = sendStream;

  els.video.muted = true;
  els.video.srcObject = capture;
  els.video.play().catch(() => {});
  els.stageEmpty.hidden = true;
  els.stageControls.hidden = false;
  els.btnSound.hidden = true;
  els.liveBadge.hidden = false;
  els.stageStats.hidden = false;
  els.btnShare.hidden = true;
  els.btnStop.hidden = false;
  state.live = true;
  state.liveSince = Date.now();
  setStatus("ao vivo", "live");
  document.title = "● AO VIVO — NexaCast";
  const s = vTrack?.getSettings?.() || {};
  log(`Ao vivo: captura ${s.width || p.width}×${s.height || p.height} @ ${Math.round(s.frameRate || p.fps)} fps, preset ${p.name}.`, "ok");
  if (gpu.tier === "old-intel") log("HD 3000: 1–3 espectadores é o ponto liso; cada um usa seu upload e um encode.");
  broadcastState();
  for (const v of state.viewers.values()) callViewer(v);
  startStatsLoop();
  requestWakeLock();
  renderViewers();
}

function stopSharing(reason) {
  if (!state.live && !state.captureStream) return;
  state.live = false;
  for (const v of state.viewers.values()) {
    sendToViewer(v, { t: "ended" });
    if (v.call) { try { v.call.close(); } catch (_) {} v.call = null; }
  }
  for (const stream of [state.captureStream, state.micStream]) {
    stream?.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
  }
  state.captureStream = null;
  state.sendStream = null;
  state.micStream = null;
  if (state.audioCtx) { state.audioCtx.close().catch(() => {}); state.audioCtx = null; }
  els.liveBadge.hidden = true;
  els.stageStats.hidden = true;
  els.stageControls.hidden = true;
  els.btnStop.hidden = true;
  els.btnShare.hidden = false;
  els.btnShare.disabled = false;
  els.btnShare.textContent = "2 · Compartilhar tela e entrar ao vivo";
  setStageEmpty("Transmissão encerrada", "A sala continua aberta com o mesmo link. Compartilha a tela de novo quando quiser voltar.");
  setStatus("sala aberta — fora do ar", "ok");
  document.title = "NexaCast — transmitir tela liso, até em HD 3000";
  releaseWakeLock();
  broadcastState();
  renderViewers();
  if (reason) log(reason);
}

function closeRoom() {
  stopSharing();
  for (const v of state.viewers.values()) {
    try { v.data?.close(); } catch (_) {}
  }
  state.viewers.clear();
  try { state.peer?.destroy(); } catch (_) {}
  state.peer = null;
  state.roomCode = null;
  state.role = null;
  els.roomBox.hidden = true;
  els.viewersBox.hidden = true;
  els.btnShare.hidden = true;
  els.btnStop.hidden = true;
  els.btnCreateRoom.hidden = false;
  els.btnCreateRoom.disabled = false;
  els.btnCreateRoom.textContent = "1 · Criar sala e gerar link";
  setStatus("pronto");
}

function renderViewers() {
  const list = [...state.viewers.values()];
  els.viewerCount.textContent = String(list.length);
  els.viewerList.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "v-empty";
    li.textContent = state.live ? "ninguém ainda — manda o link" : "aguardando espectadores";
    els.viewerList.appendChild(li);
  }
  for (const v of list) {
    const li = document.createElement("li");
    const meta = v.call
      ? `${v.width ? v.width + "×" + v.height + " · " : ""}${v.fps ? Math.round(v.fps) + " fps · " : ""}${v.bitrate ? fmtMbps(v.bitrate) : "conectando…"}`
      : "na espera";
    li.innerHTML = `<span class="v-name"></span><span class="v-meta"></span>`;
    li.querySelector(".v-name").textContent = v.name;
    li.querySelector(".v-meta").textContent = meta;
    els.viewerList.appendChild(li);
  }
  const p = presetById(state.presetId);
  const total = list.filter((v) => v.call).reduce((sum, v) => sum + (v.bitrate || p.bitrate), 0);
  els.uploadHint.textContent = state.live
    ? `Upload da transmissão: ~${fmtMbps(total)} (${list.filter((v) => v.call).length} assistindo × até ${fmtMbps(p.bitrate)}). Cada espectador é uma conexão direta do seu PC.`
    : `Cada espectador usa até ${fmtMbps(p.bitrate)} do seu upload no preset ${p.name}.`;
}

async function requestWakeLock() {
  try { state.wakeLock = await navigator.wakeLock?.request("screen"); } catch (_) {}
}
function releaseWakeLock() {
  try { state.wakeLock?.release(); } catch (_) {}
  state.wakeLock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.live && state.role === "host") requestWakeLock();
});

/* ---------- ESPECTADOR ---------- */
function openWatch(code) {
  state.role = "viewer";
  state.watch.code = code;
  els.watchCode.textContent = prettyCode(code);
  showView("watch");
  setStageEmpty("Sala encontrada", "Aperta “Assistir agora”. Se o host ainda não entrou ao vivo, você espera aqui e a tela aparece sozinha.");
  setStatus("sala " + prettyCode(code));
  history.replaceState(null, "", roomLinkFor(code));
}

function startWatching() {
  const code = state.watch.code;
  if (!code || state.watch.joined) return;
  if (!state.peer) {
    state.peer = newPeer();
    state.peer.on("call", onIncomingCall);
    state.peer.on("disconnected", () => {
      log("Sinalização caiu; reconectando…", "warn");
      setTimeout(() => { try { state.peer?.reconnect(); } catch (_) {} }, 1500);
    });
    state.peer.on("error", (err) => {
      if (err.type === "peer-unavailable") {
        log("Host não encontrado: a sala pode ter fechado ou o link está errado. Tentando de novo em 5 s…", "warn");
        setStatus("aguardando o host…");
        scheduleWatchRetry();
      } else {
        log("Erro de conexão: " + err.type + ".", "error");
      }
    });
    state.peer.on("open", () => connectToHost());
    setTimeout(() => {
      if (state.role === "viewer" && state.peer && !state.peer.open && !state.watch.joined) {
        log("A sinalização demorou pra responder. Recarrega a página se não entrar em alguns segundos.", "warn");
      }
    }, 15000);
  } else {
    connectToHost();
  }
  els.btnWatch.disabled = true;
  els.btnWatch.textContent = "Conectando…";
}

function scheduleWatchRetry() {
  clearTimeout(state.watch.retryTimer);
  state.watch.retryTimer = setTimeout(() => {
    if (state.role === "viewer" && !state.watch.data?.open) connectToHost();
  }, 5000);
}

function connectToHost() {
  if (!state.peer?.open || state.watch.data?.open) return;
  const data = state.peer.connect(hostPeerId(state.watch.code), { reliable: true });
  state.watch.data = data;
  // Se o canal não abrir (NAT/rede segurando), não fica preso em "Conectando…":
  // fecha e tenta de novo sozinho.
  clearTimeout(state.watch.connectTimer);
  state.watch.connectTimer = setTimeout(() => {
    if (state.watch.data === data && !data.open && state.role === "viewer") {
      const ice = data.peerConnection?.iceConnectionState || "sem ICE";
      state.watch.attempts = (state.watch.attempts || 0) + 1;
      log(`A conexão com a sala demorou (ICE: ${ice}). Tentando de novo…`, "warn");
      try { data.close(); } catch (_) {}
      if (state.watch.data === data) state.watch.data = null;
      if (state.watch.attempts >= 2 && state.peer) {
        // Reconectar no mesmo peer pode repetir o mesmo caminho morto:
        // destrói e nasce um peer novo, com candidatos frescos.
        log("Recriando a conexão do zero…");
        try { state.peer.destroy(); } catch (_) {}
        state.peer = null;
        state.watch.attempts = 0;
        els.btnWatch.disabled = false;
        startWatching();
        return;
      }
      scheduleWatchRetry();
    }
  }, 15000);
  data.on("open", () => {
    clearTimeout(state.watch.connectTimer);
    state.watch.joined = true;
    const name = els.viewerName.value.trim() || "espectador";
    data.send({ t: "watch", name });
    data.send({ t: "quality", q: els.viewerQuality.value });
    els.btnWatch.hidden = true;
    els.watchControls.hidden = false;
    setStatus("na sala — aguardando a tela", "ok");
    log("Você entrou na sala. Aguardando o host compartilhar a tela…", "ok");
    setStageEmpty("Você está na sala", "Assim que o host compartilhar a tela, ela aparece aqui automaticamente.");
  });
  data.on("data", (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "state") {
      if (msg.live) {
        setStatus("ao vivo", "live");
        if (!state.watch.call) log(`Host ao vivo (${msg.preset || ""}). Conectando o vídeo…`);
      } else if (!state.watch.call) {
        setStatus("na sala — host fora do ar", "ok");
        setStageEmpty("Host fora do ar", "Você continua na sala: quando ele compartilhar a tela de novo, aparece aqui sozinho.");
      }
    } else if (msg.t === "ended") {
      log("O host encerrou a transmissão. Você continua na sala.", "warn");
      setStatus("na sala — host fora do ar", "ok");
      setStageEmpty("Transmissão encerrada", "Se o host voltar, a tela reaparece aqui sem recarregar.");
      els.stageStats.hidden = true;
      els.liveBadge.hidden = true;
    } else if (msg.t === "ping") {
      try { data.send({ t: "pong" }); } catch (_) {}
    }
  });
  const drop = () => {
    if (state.watch.data !== data) return;
    state.watch.data = null;
    state.watch.joined = false;
    if (state.role === "viewer") {
      log("Conexão com a sala caiu; tentando voltar…", "warn");
      scheduleWatchRetry();
    }
  };
  data.on("close", drop);
  data.on("error", drop);
}

function onIncomingCall(call) {
  if (state.watch.call) { try { state.watch.call.close(); } catch (_) {} }
  state.watch.call = call;
  call.answer(undefined, { sdpTransform: preferCodecs });
  setTimeout(() => watchIce(call.peerConnection, "Vídeo"), 800);
  call.on("stream", (remote) => {
    els.video.srcObject = remote;
    els.video.muted = false;
    els.video.volume = Number(els.viewerVolume.value) / 100;
    els.stageEmpty.hidden = true;
    els.stageControls.hidden = false;
    els.liveBadge.hidden = false;
    els.stageStats.hidden = false;
    state.liveSince = Date.now();
    els.video.play().then(() => {
      els.btnSound.hidden = true;
      log("Assistindo. Bom jogo!", "ok");
    }).catch(() => {
      // Autoplay com som bloqueado: entra mudo e oferece o botão.
      els.video.muted = true;
      els.btnSound.hidden = false;
      els.video.play().catch(() => {});
      log("Vídeo entrou mudo (regra do navegador). Aperta “Ativar som”.", "warn");
    });
    setStatus("assistindo ao vivo", "live");
    document.title = "● Assistindo — NexaCast";
    startStatsLoop();
  });
  const drop = () => {
    if (state.watch.call === call) state.watch.call = null;
  };
  call.on("close", drop);
  call.on("error", drop);
}

function leaveWatch() {
  clearTimeout(state.watch.retryTimer);
  try { state.watch.call?.close(); } catch (_) {}
  try { state.watch.data?.close(); } catch (_) {}
  try { state.peer?.destroy(); } catch (_) {}
  state.watch = { code: null, data: null, call: null, retryTimer: 0, joined: false };
  state.peer = null;
  state.role = null;
  els.btnWatch.hidden = false;
  els.btnWatch.disabled = false;
  els.btnWatch.textContent = "Assistir agora";
  els.watchControls.hidden = true;
  els.liveBadge.hidden = true;
  els.stageStats.hidden = true;
  els.stageControls.hidden = true;
  document.title = "NexaCast — transmitir tela liso, até em HD 3000";
  setStatus("pronto");
  const url = new URL(location.href);
  url.search = "";
  history.replaceState(null, "", url.toString());
}

/* ---------- estatísticas + adaptação ---------- */
function startStatsLoop() {
  if (state.statsTimer) return;
  state.statsTimer = setInterval(tickStats, 2000);
  tickStats();
}

async function tickStats() {
  // relógio ao vivo
  if (!els.liveBadge.hidden && state.liveSince) {
    els.liveTimer.textContent = fmtTime((Date.now() - state.liveSince) / 1000);
  }
  if (state.role === "host" && state.live) {
    let totalBitrate = 0, main = null;
    for (const v of state.viewers.values()) {
      if (v.data?.open) { v.pingAt = performance.now(); sendToViewer(v, { t: "ping" }); }
      const pc = v.call?.peerConnection;
      if (!pc) continue;
      try {
        const stats = await pc.getStats();
        const codecs = new Map();
        stats.forEach((r) => { if (r.type === "codec") codecs.set(r.id, r.mimeType || ""); });
        stats.forEach((r) => {
          if (r.type === "outbound-rtp" && r.kind === "video") {
            const now = performance.now();
            if (v.lastAt && r.bytesSent >= v.lastBytes) {
              v.bitrate = Math.round(((r.bytesSent - v.lastBytes) * 8 * 1000) / (now - v.lastAt));
            }
            v.lastBytes = r.bytesSent; v.lastAt = now;
            v.fps = r.framesPerSecond || 0;
            v.width = r.frameWidth || 0; v.height = r.frameHeight || 0;
            v.limitation = r.qualityLimitationReason || "none";
            v.encoder = r.encoderImplementation || "";
            v.hwEncoder = typeof r.powerEfficientEncoder === "boolean" ? r.powerEfficientEncoder : null;
            if (r.codecId && codecs.has(r.codecId)) v.codec = codecs.get(r.codecId).replace("video/", "");
          }
          if (r.type === "candidate-pair" && r.state === "succeeded" && r.currentRoundTripTime != null) {
            v.rttMs = Math.round(r.currentRoundTripTime * 1000);
          }
        });
      } catch (_) {}
      totalBitrate += v.bitrate || 0;
      if (!main) main = v;
      adaptViewer(v);
    }
    if (main) {
      const enc = main.hwEncoder === true ? "encode por hardware" : main.hwEncoder === false ? "encode por software" : "encode do navegador";
      els.stageStats.innerHTML =
        `<strong>${main.width}×${main.height} · ${Math.round(main.fps)} fps</strong> · ${main.codec || "—"} · ${enc}` +
        `<br>upload total <strong>${fmtMbps(totalBitrate)}</strong> · ${state.viewers.size} na sala` +
        (main.limitation !== "none" ? `<br>limitado por: <strong>${main.limitation === "cpu" ? "CPU/GPU (adaptando)" : main.limitation === "bandwidth" ? "internet (adaptando)" : main.limitation}</strong>` : "");
    } else {
      els.stageStats.innerHTML = `<strong>Ao vivo</strong> · aguardando espectadores entrarem pelo link`;
    }
    renderViewers();
  }
  if (state.role === "viewer" && state.watch.call?.peerConnection) {
    const pc = state.watch.call.peerConnection;
    try {
      const stats = await pc.getStats();
      const codecs = new Map();
      let inbound = null, rtt = null;
      stats.forEach((r) => {
        if (r.type === "codec") codecs.set(r.id, r.mimeType || "");
        if (r.type === "inbound-rtp" && r.kind === "video") inbound = r;
        if (r.type === "candidate-pair" && r.state === "succeeded" && r.currentRoundTripTime != null) rtt = Math.round(r.currentRoundTripTime * 1000);
      });
      if (inbound) {
        const now = performance.now();
        const w = state.watch;
        let bitrate = 0;
        if (w.lastAt && inbound.bytesReceived >= (w.lastBytes || 0)) {
          bitrate = Math.round(((inbound.bytesReceived - w.lastBytes) * 8 * 1000) / (now - w.lastAt));
        }
        w.lastBytes = inbound.bytesReceived; w.lastAt = now;
        const codec = (codecs.get(inbound.codecId) || "").replace("video/", "");
        els.stageStats.innerHTML =
          `<strong>${inbound.frameWidth || "—"}×${inbound.frameHeight || "—"} · ${Math.round(inbound.framesPerSecond || 0)} fps</strong> · ${codec || "—"} · ${fmtMbps(bitrate)}` +
          `<br>ping ${rtt != null ? rtt + " ms" : "—"} · jitter ${Math.round((inbound.jitter || 0) * 1000)} ms · pacotes perdidos ${inbound.packetsLost || 0}`;
      }
    } catch (_) {}
  }
}

/* Se a CPU/GPU ou a internet apertarem por alguns segundos, desce um degrau
   (escala/bitrate) sem renegociar; quando folga por ~30 s, sobe de volta. */
function adaptViewer(v) {
  if (!v.call) return;
  if (v.limitation === "cpu") {
    v.cpuStreak++; v.calmStreak = 0;
    if (v.cpuStreak >= 3 && v.adaptive < 3) {
      v.adaptive++; v.cpuStreak = 0;
      applySenderParams(v);
      log(`CPU/GPU apertou pra ${v.name}: baixei um degrau pra manter liso (nível ${v.adaptive}/3).`, "warn");
      toast("Adaptando pra manter liso na sua GPU");
    }
  } else if (v.limitation === "bandwidth") {
    v.calmStreak = 0;
    if (v.bwLevel < 3) { v.bwLevel++; applySenderParams(v); }
  } else {
    v.cpuStreak = 0;
    v.calmStreak++;
    if (v.calmStreak >= 15 && (v.adaptive > 0 || v.bwLevel > 0)) {
      if (v.adaptive > 0) v.adaptive--;
      if (v.bwLevel > 0) v.bwLevel--;
      v.calmStreak = 0;
      applySenderParams(v);
      log(`Folga de novo pra ${v.name}: qualidade subiu um degrau.`);
    }
  }
}

/* ---------- controles da tela ---------- */
els.btnFullscreen.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else els.stage.requestFullscreen?.().catch(() => toast("Tela cheia não disponível aqui"));
});
els.btnPip.addEventListener("click", async () => {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await els.video.requestPictureInPicture();
  } catch (_) { toast("Mini janela não disponível neste navegador"); }
});
els.btnSound.addEventListener("click", () => {
  els.video.muted = false;
  els.video.volume = Number(els.viewerVolume.value) / 100;
  els.video.play().catch(() => {});
  els.btnSound.hidden = true;
});
els.viewerVolume.addEventListener("input", () => {
  els.video.volume = Number(els.viewerVolume.value) / 100;
  if (els.video.volume > 0) { els.video.muted = false; els.btnSound.hidden = true; }
});
els.viewerQuality.addEventListener("change", () => {
  try { state.watch.data?.send({ t: "quality", q: els.viewerQuality.value }); } catch (_) {}
  log("Qualidade pedida: " + els.viewerQuality.selectedOptions[0].textContent + ".");
});

/* ---------- navegação ---------- */
$("navHost").addEventListener("click", () => els.btnGoHost.click());
$("navWatch").addEventListener("click", () => {
  if (state.role === "host") closeRoom();
  if (state.role === "viewer") leaveWatch();
  showView("home");
  setStageEmpty("Assistir a uma sala", "Cola o link que te mandaram no painel ao lado e entra — sem conta.");
  setStatus("pronto");
  els.joinInput.focus();
});
els.btnGoHost.addEventListener("click", () => {
  showView("host");
  setStageEmpty("Pronto pra transmitir", "Escolhe a qualidade (já deixei a recomendada pra sua GPU), cria a sala, manda o link e compartilha a tela.");
  setStatus("configurando transmissão");
});
els.btnJoin.addEventListener("click", () => {
  const code = parseRoomInput(els.joinInput.value);
  if (!code) {
    els.joinHint.textContent = "Não reconheci esse link/código. Cola o link inteiro que te mandaram.";
    toast("Link ou código inválido");
    return;
  }
  openWatch(code);
});
els.joinInput.addEventListener("keydown", (ev) => { if (ev.key === "Enter") els.btnJoin.click(); });
els.btnHostBack.addEventListener("click", () => {
  closeRoom();
  showView("home");
  setStageEmpty("Sua tela, lisa em qualquer GPU", "Crie uma sala, compartilhe o link e transmita direto do seu PC — sem conta, sem instalar nada, sem servidor de vídeo no meio.");
});
els.btnWatchBack.addEventListener("click", () => {
  leaveWatch();
  showView("home");
  setStageEmpty("Sua tela, lisa em qualquer GPU", "Crie uma sala, compartilhe o link e transmita direto do seu PC — sem conta, sem instalar nada, sem servidor de vídeo no meio.");
});
els.btnCreateRoom.addEventListener("click", createRoom);
els.btnShare.addEventListener("click", startSharing);
els.btnStop.addEventListener("click", () => stopSharing("Transmissão parada por você. A sala continua aberta."));
els.btnWatch.addEventListener("click", startWatching);
els.btnCopyLink.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.roomLink.value);
    toast("Link copiado — manda pra galera");
    log("Link da sala copiado.", "ok");
  } catch (_) {
    els.roomLink.select();
    document.execCommand?.("copy");
    toast("Link selecionado — Ctrl+C pra copiar");
  }
});
window.addEventListener("beforeunload", () => {
  try { state.peer?.destroy(); } catch (_) {}
});

/* ---------- início ---------- */
renderPresets();
log(`GPU: ${gpu.renderer}.`);
log(gpu.rec);
if (!window.Peer) {
  log("A biblioteca de conexão não carregou. Recarrega a página.", "error");
  setStatus("erro ao carregar", "live");
}
if (!navigator.mediaDevices?.getDisplayMedia) {
  log("Este navegador não captura tela (no celular, assistir funciona; transmitir pede PC com Chrome/Edge/Firefox).", "warn");
}
const salaParam = new URLSearchParams(location.search).get("sala");
if (salaParam) {
  const code = parseRoomInput(salaParam);
  if (code) openWatch(code);
}

/* Autoteste (?teste=1): dois peers nesta aba trocam uma mensagem pela mesma
   sinalização/rede da transmissão. Separa "rede bloqueia WebRTC" de bug do site. */
if (new URLSearchParams(location.search).get("teste") === "1" && window.Peer) {
  setStatus("autoteste de conexão…");
  log("Autoteste: criando host e espectador de teste nesta aba…");
  const diagId = "nexacast-diag-" + makeRoomCode();
  const diagHost = newPeer(diagId);
  let diagDone = false;
  const diagFinish = (ok, msg) => {
    if (diagDone) return;
    diagDone = true;
    log(msg, ok ? "ok" : "error");
    setStatus(ok ? "autoteste OK" : "autoteste falhou", ok ? "ok" : "live");
    document.title = (ok ? "AUTOTESTE OK" : "AUTOTESTE FALHOU") + " — NexaCast";
    try { diagHost.destroy(); } catch (_) {}
  };
  diagHost.on("error", (e) => diagFinish(false, "Autoteste: erro no host de teste (" + e.type + ")."));
  diagHost.on("connection", (conn) => {
    log("Autoteste: host recebeu a conexão do espectador.");
    conn.on("data", (m) => { if (m === "ping") conn.send("pong"); });
  });
  diagHost.on("open", () => {
    log("Autoteste: host de teste registrado na sinalização.");
    const diagViewer = newPeer();
    diagViewer.on("error", (e) => diagFinish(false, "Autoteste: erro no espectador de teste (" + e.type + ")."));
    diagViewer.on("open", () => {
      log("Autoteste: espectador de teste registrado; conectando…");
      const conn = diagViewer.connect(diagId, { reliable: true });
      const seenCand = new Set();
      const candTimer = setInterval(() => {
        const pc = conn.peerConnection;
        if (!pc) return;
        pc.onicecandidate = (ev) => {
          if (!ev.candidate) return;
          const key = ev.candidate.type + "/" + ev.candidate.protocol;
          if (!seenCand.has(key)) {
            seenCand.add(key);
            log("Autoteste: candidato " + key + " encontrado.");
          }
        };
        clearInterval(candTimer);
      }, 300);
      conn.on("open", () => {
        log("Autoteste: canal aberto (ICE " + (conn.peerConnection?.iceConnectionState || "?") + "); mandando ping…");
        conn.send("ping");
      });
      conn.on("data", (m) => {
        if (m === "pong") {
          diagFinish(true, "Autoteste OK: sinalização + canal direto funcionando neste navegador/rede.");
          try { diagViewer.destroy(); } catch (_) {}
        }
      });
      setTimeout(() => {
        if (!diagDone) diagFinish(false, "Autoteste: canal não abriu em 25 s (ICE " + (conn.peerConnection?.iceConnectionState || "?") + "). Esta rede/navegador pode bloquear WebRTC.");
      }, 25000);
    });
  });
}
