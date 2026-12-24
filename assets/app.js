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
  signal: null,
  clientId: null,
  roomCode: null,
  live: false,
  liveSince: 0,
  captureStream: null,      // stream bruto do getDisplayMedia
  sendStream: null,         // stream enviado (pode ter mic mixado)
  micStream: null,
  audioCtx: null,
  viewers: new Map(),       // peerId -> {name, data, call, quality, adaptive, stats...}
  watch: { code: null, hostId: null, pc: null, joined: false, hasStream: false, helloTimer: 0, lastBytes: 0, lastAt: 0 },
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

/* ---------- transporte: WebRTC direto + sinalização no Supabase do Yuri ---------- */
const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:openrelay.metered.ca:80" },
    {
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
      // OpenRelay (Metered): relay nas portas 80/443, UDP/TCP/TLS.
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
};

/* Sinalização pelo Supabase Realtime do próprio Yuri (projeto da Bibliotheca,
   chave publicável). Só apresenta host e espectadores; o vídeo vai direto
   de PC pra PC e não passa por servidor nenhum. */
const SUPABASE_RT = "wss://hnowtlwywxrhlfwhptfz.supabase.co/realtime/v1/websocket";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhub3d0bHd5d3hyaGxmd2hwdGZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NDU4MDcsImV4cCI6MjExMzMyMTgwN30.ATwnLmEJzr-TYDGxKtXExMav-NA2yPUhAoqnpTLQHcY";

function randomId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

class Signal {
  constructor(code, onMessage, onReady) {
    this.topic = "realtime:nexacast-" + code;
    this.onMessage = onMessage;
    this.onReady = onReady;
    this.ref = 0;
    this.closed = false;
    this.ready = false;
    this.queue = [];
    this.connect();
  }
  connect() {
    if (this.closed) return;
    const ws = new WebSocket(`${SUPABASE_RT}?apikey=${SUPABASE_KEY}&vsn=1.0.0`);
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({
        topic: this.topic, event: "phx_join",
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" } }, access_token: SUPABASE_KEY },
        ref: String(++this.ref),
      }));
      this.heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++this.ref) }));
        }
      }, 25000);
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.event === "phx_reply" && msg.payload?.status === "error") {
        log("Sinalização recusou a entrada: " + JSON.stringify(msg.payload.response || {}).slice(0, 160), "error");
      }
      if (msg.event === "phx_reply" && msg.payload?.status === "ok" && !this.ready) {
        this.ready = true;
        log("Sinalização conectada.", "ok");
        for (const queued of this.queue) this.rawSend(queued);
        this.queue = [];
        this.onReady?.();
        return;
      }
      if (msg.event === "broadcast" && msg.payload?.event === "sig") {
        const data = msg.payload.payload;
        if (data && data.from !== state.clientId && (!data.to || data.to === state.clientId)) {
          this.onMessage(data);
        }
      }
    };
    ws.onclose = (ev) => {
      clearInterval(this.heartbeat);
      this.ready = false;
      if (!this.closed) {
        log(`Sinalização caiu (código ${ev.code}${ev.reason ? ": " + ev.reason : ""}); reconectando…`, "warn");
        setTimeout(() => this.connect(), 2500);
      }
    };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  }
  rawSend(data) {
    this.ws.send(JSON.stringify({
      topic: this.topic, event: "broadcast",
      payload: { type: "broadcast", event: "sig", payload: data },
      ref: String(++this.ref),
    }));
  }
  send(kind, data = {}, to = null) {
    const msg = { from: state.clientId, to, kind, ...data };
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) this.rawSend(msg);
    else this.queue.push(msg);
  }
  close() {
    this.closed = true;
    clearInterval(this.heartbeat);
    try { this.ws?.close(); } catch (_) {}
  }
}

/* ---------- SDP: H.264 na frente (encode por hardware nas Intel), VP8 depois ---------- */
function preferCodecs(sdp) {
  try {
    const lines = sdp.split(/\r\n/);
    const mIndex = lines.findIndex((l) => l.startsWith("m=video "));
    if (mIndex < 0) return sdp;
    const payloads = lines[mIndex].split(" ").slice(3);
    const codecOf = {};
    for (const line of lines) {
      const m = line.match(/^a=rtpmap:(\d+) ([A-Za-z0-9-]+)\//);
      if (m) codecOf[m[1]] = m[2].toUpperCase();
    }
    const rank = { H264: 0, VP8: 1, VP9: 2, AV1: 3 };
    const isRtx = (pt) => codecOf[pt] === "RTX";
    const aptOf = {};
    for (const line of lines) {
      const m = line.match(/^a=fmtp:(\d+) apt=(\d+)/);
      if (m) aptOf[m[1]] = m[2];
    }
    const primaries = payloads.filter((pt) => !isRtx(pt));
    primaries.sort((a, b) => (rank[codecOf[a]] ?? 4) - (rank[codecOf[b]] ?? 4));
    const ordered = [];
    for (const pt of primaries) {
      ordered.push(pt);
      for (const rtx of payloads.filter((x) => isRtx(x) && aptOf[x] === pt)) ordered.push(rtx);
    }
    for (const pt of payloads) if (!ordered.includes(pt)) ordered.push(pt);
    lines[mIndex] = lines[mIndex].split(" ").slice(0, 3).join(" ") + " " + ordered.join(" ");
    return lines.join("\r\n");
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
function createRoom() {
  if (state.signal) return;
  state.role = "host";
  state.clientId = randomId();
  els.btnCreateRoom.disabled = true;
  els.btnCreateRoom.textContent = "Criando sala…";
  setStatus("criando sala…");
  const code = makeRoomCode();
  state.roomCode = code;
  state.signal = new Signal(code, onHostSignal, () => broadcastState());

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
}

function onHostSignal(msg) {
  if (msg.kind === "hello") {
    const viewer = ensureViewer(msg.from);
    const isNew = viewer.name === "espectador" && !viewer.greeted;
    viewer.greeted = true;
    viewer.name = String(msg.name || "espectador").slice(0, 24) || "espectador";
    if (["auto", "alta", "media", "baixa"].includes(msg.quality)) viewer.quality = msg.quality;
    if (isNew) log(`${viewer.name} entrou na sala.`);
    renderViewers();
    broadcastState(msg.from);
    if (state.live) sendStreamToViewer(viewer);
  } else if (msg.kind === "quality") {
    const viewer = ensureViewer(msg.from);
    viewer.quality = ["auto", "alta", "media", "baixa"].includes(msg.q) ? msg.q : "auto";
    applySenderParams(viewer);
    log(`${viewer.name} pediu qualidade ${viewer.quality}.`);
  } else if (msg.kind === "answer") {
    const viewer = state.viewers.get(msg.from);
    viewer?.pc?.setRemoteDescription({ type: "answer", sdp: msg.sdp }).catch(() => {});
  } else if (msg.kind === "ice") {
    const viewer = state.viewers.get(msg.from);
    if (viewer?.pc && msg.candidate) viewer.pc.addIceCandidate(msg.candidate).catch(() => {});
  } else if (msg.kind === "bye") {
    const viewer = state.viewers.get(msg.from);
    if (viewer && state.viewers.delete(msg.from)) {
      try { viewer.pc?.close(); } catch (_) {}
      log(`${viewer.name} saiu.`);
      renderViewers();
    }
  }
}

function ensureViewer(peerId) {
  let viewer = state.viewers.get(peerId);
  if (!viewer) {
    viewer = {
      id: peerId, name: "espectador", quality: "auto", pc: null, greeted: false,
      adaptive: 0, cpuStreak: 0, calmStreak: 0, bwLevel: 0,
      lastBytes: 0, lastAt: 0, bitrate: 0, fps: 0, width: 0, height: 0,
      codec: "", encoder: "", hwEncoder: null, limitation: "none", rttMs: null,
    };
    state.viewers.set(peerId, viewer);
  }
  return viewer;
}

function watchIce(pc, label) {
  if (!pc || pc.__nexacastIceWatched) return;
  pc.__nexacastIceWatched = true;
  pc.addEventListener("iceconnectionstatechange", () => {
    const s = pc.iceConnectionState;
    if (s === "failed") log(`${label}: a rede bloqueou a conexão direta e o relay não respondeu (ICE failed).`, "error");
    else if (s === "disconnected") log(`${label}: conexão instável (ICE disconnected), tentando recuperar…`, "warn");
    else if (s === "connected" || s === "completed") log(`${label}: conectado.`, "ok");
  });
}

function broadcastState(targetPeerId, extra = {}) {
  const msg = { live: state.live, preset: presetById(state.presetId).name, ...extra };
  state.signal?.send("state", msg, targetPeerId || null);
}

async function sendStreamToViewer(viewer) {
  if (!state.live || !state.sendStream || !state.signal || viewer.pc) return;
  const pc = new RTCPeerConnection(ICE_CONFIG);
  viewer.pc = pc;
  watchIce(pc, viewer.name);
  for (const track of state.sendStream.getTracks()) pc.addTrack(track, state.sendStream);
  pc.onicecandidate = (ev) => {
    if (ev.candidate) state.signal?.send("ice", { candidate: ev.candidate.toJSON() }, viewer.id);
  };
  pc.onconnectionstatechange = () => {
    if (["failed", "closed"].includes(pc.connectionState) && viewer.pc === pc) {
      viewer.pc = null;
      renderViewers();
    }
  };
  try {
    const offer = await pc.createOffer();
    offer.sdp = preferCodecs(offer.sdp);
    await pc.setLocalDescription(offer);
    applySenderParams(viewer);
    state.signal.send("offer", { sdp: pc.localDescription.sdp }, viewer.id);
    log(`Enviando a tela pra ${viewer.name}…`);
  } catch (err) {
    log(`Não consegui ligar pra ${viewer.name}: ${err.message}`, "error");
    viewer.pc = null;
    try { pc.close(); } catch (_) {}
  }
  renderViewers();
}

/* Parâmetros do encoder por espectador: teto de bitrate/FPS, escala e prioridade.
   É aqui que a HD 3000 respira: nada de fila acumulando, quadro atrasado é descartado. */
function applySenderParams(viewer) {
  const pc = viewer.pc;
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
  if (!state.signal || state.live) return;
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
  for (const v of state.viewers.values()) sendStreamToViewer(v);
  startStatsLoop();
  requestWakeLock();
  renderViewers();
}

function stopSharing(reason) {
  if (!state.live && !state.captureStream) return;
  state.live = false;
  broadcastState(null, { ended: true });
  for (const v of state.viewers.values()) {
    try { v.pc?.close(); } catch (_) {}
    v.pc = null;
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
  state.signal?.send("bye");
  state.signal?.close();
  state.signal = null;
  state.viewers.clear();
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
    const meta = v.pc
      ? `${v.width ? v.width + "×" + v.height + " · " : ""}${v.fps ? Math.round(v.fps) + " fps · " : ""}${v.bitrate ? fmtMbps(v.bitrate) : "conectando…"}`
      : "na espera";
    li.innerHTML = `<span class="v-name"></span><span class="v-meta"></span>`;
    li.querySelector(".v-name").textContent = v.name;
    li.querySelector(".v-meta").textContent = meta;
    els.viewerList.appendChild(li);
  }
  const p = presetById(state.presetId);
  const total = list.filter((v) => v.pc).reduce((sum, v) => sum + (v.bitrate || p.bitrate), 0);
  els.uploadHint.textContent = state.live
    ? `Upload da transmissão: ~${fmtMbps(total)} (${list.filter((v) => v.pc).length} assistindo × até ${fmtMbps(p.bitrate)}). Cada espectador é uma conexão direta do seu PC.`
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
  if (!code || state.signal) return;
  state.clientId = randomId();
  els.btnWatch.disabled = true;
  els.btnWatch.textContent = "Conectando…";
  setStatus("conectando na sala…");
  const name = els.viewerName.value.trim() || "espectador";
  const sayHello = () => state.signal?.send("hello", { name, quality: els.viewerQuality.value });
  state.signal = new Signal(code, onViewerSignal, sayHello);
  sayHello();
  let tries = 0;
  state.watch.helloTimer = setInterval(() => {
    tries++;
    if (state.watch.joined || state.role !== "viewer" || !state.signal) {
      clearInterval(state.watch.helloTimer);
      return;
    }
    if (tries === 8) {
      log("Ainda não achei o host: ele pode não ter criado a sala ainda, ou o link está errado. Continuo tentando…", "warn");
      setStatus("aguardando o host…");
    }
    sayHello();
  }, 4000);
}

async function onViewerSignal(msg) {
  if (msg.kind === "state") {
    state.watch.hostId = msg.from;
    if (!state.watch.joined) {
      state.watch.joined = true;
      els.btnWatch.hidden = true;
      els.watchControls.hidden = false;
      log("Você entrou na sala.", "ok");
    }
    if (msg.ended) {
      state.watch.hasStream = false;
      try { state.watch.pc?.close(); } catch (_) {}
      state.watch.pc = null;
      log("O host encerrou a transmissão. Você continua na sala.", "warn");
      setStatus("na sala — host fora do ar", "ok");
      setStageEmpty("Transmissão encerrada", "Se o host voltar, a tela reaparece aqui sem recarregar.");
      els.stageStats.hidden = true;
      els.liveBadge.hidden = true;
    } else if (msg.live) {
      setStatus("ao vivo", "live");
      if (!state.watch.hasStream) log(`Host ao vivo (${msg.preset || ""}). Conectando o vídeo…`);
    } else if (!state.watch.hasStream) {
      setStatus("na sala — aguardando a tela", "ok");
      setStageEmpty("Você está na sala", "Assim que o host compartilhar a tela, ela aparece aqui automaticamente.");
    }
  } else if (msg.kind === "offer") {
    state.watch.hostId = msg.from;
    try { state.watch.pc?.close(); } catch (_) {}
    const pc = new RTCPeerConnection(ICE_CONFIG);
    state.watch.pc = pc;
    watchIce(pc, "Vídeo");
    pc.onicecandidate = (ev) => {
      if (ev.candidate) state.signal?.send("ice", { candidate: ev.candidate.toJSON() }, msg.from);
    };
    pc.ontrack = (ev) => showRemoteStream(ev.streams[0] || new MediaStream([ev.track]));
    await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
    const answer = await pc.createAnswer();
    answer.sdp = preferCodecs(answer.sdp);
    await pc.setLocalDescription(answer);
    state.signal.send("answer", { sdp: pc.localDescription.sdp }, msg.from);
  } else if (msg.kind === "ice") {
    if (state.watch.pc && msg.candidate) {
      state.watch.pc.addIceCandidate(msg.candidate).catch(() => {});
    }
  } else if (msg.kind === "bye") {
    if (msg.from === state.watch.hostId) {
      state.watch.hostId = null;
      state.watch.hasStream = false;
      try { state.watch.pc?.close(); } catch (_) {}
      state.watch.pc = null;
      log("O host saiu da sala. Se ele voltar com o mesmo link, a tela reaparece.", "warn");
      setStatus("aguardando o host…");
      setStageEmpty("Host saiu", "Você continua na sala esperando ele voltar.");
      els.liveBadge.hidden = true;
      els.stageStats.hidden = true;
    }
  }
}

function showRemoteStream(remote) {
  if (!remote) return;
  state.watch.hasStream = true;
  state.watch.joined = true;
  els.btnWatch.hidden = true;
  els.watchControls.hidden = false;
  if (els.video.srcObject !== remote) els.video.srcObject = remote;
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
    els.video.muted = true;
    els.btnSound.hidden = false;
    els.video.play().catch(() => {});
    log("Vídeo entrou mudo (regra do navegador). Aperta “Ativar som”.", "warn");
  });
  setStatus("assistindo ao vivo", "live");
  document.title = "● Assistindo — NexaCast";
  startStatsLoop();
}

function leaveWatch() {
  clearInterval(state.watch.helloTimer);
  state.signal?.send("bye");
  state.signal?.close();
  state.signal = null;
  try { state.watch.pc?.close(); } catch (_) {}
  state.watch = { code: null, hostId: null, pc: null, joined: false, hasStream: false, helloTimer: 0, lastBytes: 0, lastAt: 0 };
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
      const pc = v.pc;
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
  if (state.role === "viewer" && state.watch.pc) {
    const pc = state.watch.pc;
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
  if (!v.pc) return;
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
  state.signal?.send("quality", { q: els.viewerQuality.value }, state.watch.hostId);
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
  state.signal?.send("bye");
  state.signal?.close();
});

/* ---------- início ---------- */
renderPresets();
log(`GPU: ${gpu.renderer}.`);
log(gpu.rec);
if (!window.RTCPeerConnection) {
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
if (new URLSearchParams(location.search).get("teste") === "1") {
  setStatus("autoteste de conexão…");
  log("Autoteste: procurando caminhos de rede (direto e relay)…");
  const pc = new RTCPeerConnection(ICE_CONFIG);
  const found = new Set();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    const list = [...found].join(", ") || "nenhum";
    const ok = found.has("srflx") || found.has("relay");
    log(
      ok
        ? `Autoteste OK: caminhos encontrados (${list}). A transmissão tem por onde passar nesta rede.`
        : `Autoteste: só caminho local (${list}). Esta rede pode bloquear a transmissão pra fora dela.`,
      ok ? "ok" : "error"
    );
    setStatus(ok ? "autoteste OK" : "autoteste falhou", ok ? "ok" : "live");
    document.title = (ok ? "AUTOTESTE OK" : "AUTOTESTE FALHOU") + " — NexaCast";
    try { pc.close(); } catch (_) {}
  };
  pc.onicecandidate = (ev) => {
    if (!ev.candidate) { finish(); return; }
    if (!found.has(ev.candidate.type)) {
      found.add(ev.candidate.type);
      log("Autoteste: candidato " + ev.candidate.type + "/" + ev.candidate.protocol + " encontrado.");
    }
  };
  pc.createDataChannel("teste");
  pc.createOffer()
    .then((offer) => pc.setLocalDescription(offer))
    .catch((err) => log("Autoteste: erro ao iniciar (" + err.message + ").", "error"));
  setTimeout(finish, 10000);
  state.clientId = randomId();
  const diag = new Signal("diagnostico", () => {}, () => {
    log("Autoteste: sinalização alcançável.", "ok");
    diag.close();
  });
  setTimeout(() => {
    if (!diag.ready) log("Autoteste: sinalização não respondeu em 8 s.", "error");
    diag.close();
  }, 8000);
  const probes = [
    ["broker HiveMQ", "wss://broker.hivemq.com:8884/mqtt", "mqtt"],
    ["broker EMQX", "wss://broker.emqx.io:8084/mqtt", "mqtt"],
    ["relay Nostr", "wss://relay.damus.io", null],
    ["PeerJS", "wss://0.peerjs.com/peerjs?key=peerjs&id=nexacast-diag-" + randomId() + "&token=" + randomId(), null],
  ];
  for (const [label, url, proto] of probes) {
    try {
      const ws = proto ? new WebSocket(url, proto) : new WebSocket(url);
      const timer = setTimeout(() => { log(`Autoteste: ${label} sem resposta.`, "warn"); try { ws.close(); } catch (_) {} }, 8000);
      ws.onopen = () => { clearTimeout(timer); log(`Autoteste: ${label} alcançável.`, "ok"); try { ws.close(); } catch (_) {} };
      ws.onerror = () => { clearTimeout(timer); log(`Autoteste: ${label} bloqueado.`, "error"); };
    } catch (err) {
      log(`Autoteste: ${label} bloqueado (${err.message}).`, "error");
    }
  }
}
