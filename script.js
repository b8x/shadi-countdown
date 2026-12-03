const WEDDING = new Date("2027-02-15T00:00:00");

const els = {
  days: document.getElementById("days"),
  hours: document.getElementById("hours"),
  minutes: document.getElementById("minutes"),
  seconds: document.getElementById("seconds"),
  celebration: document.getElementById("celebration"),
  baraatCar: document.getElementById("baraatCar"),
  honkFx: document.getElementById("honkFx"),
  audioToggle: document.getElementById("audioToggle"),
};

const CONFETTI_COLORS = [
  "#ff9933",
  "#ff6b00",
  "#ffd700",
  "#8b1530",
  "#e84a7a",
  "#ff4d6d",
  "#fff8ef",
  "#2d8a4e",
];
const confettiState = { pieces: [], intensity: 1.2, canvas: null, ctx: null, w: 0, h: 0 };

const RSVP_PHONE = "";

const audio = {
  ctx: null,
  master: null,
  track: null,
  muted: true,
  analyser: null,
  freq: null,
  wired: false,
};

let burstPetals = () => {};
let burstConfetti = () => {};

function pad2(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function formatUnit(el, value) {
  return el.id === "days" ? String(Math.max(0, value)) : pad2(value);
}

function setDigit(el, value) {
  const next = formatUnit(el, value);
  const prev = el.dataset.value ?? el.textContent;
  if (prev === next) return;

  el.classList.remove("flip-in", "flip-out");
  el.classList.add("flip-out");

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    el.textContent = next;
    el.dataset.value = next;
    el.classList.remove("flip-out");
    el.classList.add("flip-in");
  };

  el.addEventListener("animationend", commit, { once: true });
  window.setTimeout(commit, 420);
}

function updateCountdown() {
  const now = new Date();
  const diff = WEDDING - now;

  if (diff <= 0) {
    ["days", "hours", "minutes", "seconds"].forEach((k) => {
      els[k].textContent = "00";
      els[k].dataset.value = "00";
    });
    els.celebration.classList.remove("hidden");
    document.body.classList.add("celebrating");
    setConfettiCelebration();
    return;
  }

  const totalSec = Math.floor(diff / 1000);
  setDigit(els.days, Math.floor(totalSec / 86400));
  setDigit(els.hours, Math.floor((totalSec % 86400) / 3600));
  setDigit(els.minutes, Math.floor((totalSec % 3600) / 60));
  setDigit(els.seconds, totalSec % 60);
}

document.addEventListener("DOMContentLoaded", () => {
  requestAnimationFrame(() => document.body.classList.add("loaded"));
  applyGuest();
  initPetals();
  initConfetti();
  initBaraatAnimation();
  initAudioToggle();
  initSeal();
  initTapBurst();
  initCalendar();
  initReactive();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  window.setInterval(() => {
    if (!document.body.classList.contains("unsealed")) return;
    confettiBurst(14);
  }, 8000);
});

function initAudioToggle() {
  if (!els.audioToggle) return;
  syncAudioUi();
  els.audioToggle.addEventListener("click", () => {
    if (audio.muted) startMusic();
    else stopMusic();
  });
}

function startMusic() {
  const track = ensureTrack();
  ensureAudioContext();
  wireMusic(track);
  if (audio.ctx?.state === "suspended") audio.ctx.resume();
  audio.muted = false;
  document.body.classList.add("audio-on");
  syncAudioUi();
  const played = track.play();
  if (played && typeof played.catch === "function") {
    played.catch(() => stopMusic());
  }
}

function stopMusic() {
  audio.muted = true;
  document.body.classList.remove("audio-on");
  syncAudioUi();
  clearBeats();
  if (audio.track) audio.track.pause();
}

function wireMusic(track) {
  if (!audio.ctx || audio.wired) return;
  try {
    const source = audio.ctx.createMediaElementSource(track);
    const analyser = audio.ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.4;
    source.connect(analyser);
    analyser.connect(audio.ctx.destination);
    audio.analyser = analyser;
    audio.freq = new Uint8Array(analyser.frequencyBinCount);
    audio.wired = true;
    document.body.classList.add("reactive");
  } catch {
    audio.wired = true;
  }
}

function ensureTrack() {
  if (audio.track) return audio.track;
  const track = document.getElementById("baraatTrack");
  track.volume = 0.9;
  audio.track = track;
  return track;
}

function syncAudioUi() {
  if (!els.audioToggle) return;
  els.audioToggle.setAttribute("aria-pressed", String(!audio.muted));
  const icon = els.audioToggle.querySelector(".audio-icon");
  const label = els.audioToggle.querySelector(".audio-label");
  if (icon) icon.textContent = audio.muted ? "🔇" : "🔊";
  if (label) label.textContent = audio.muted ? "Tap for music" : "Music on";
}

function ensureAudioContext() {
  if (audio.ctx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio.ctx = new Ctx();
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = 0.22;
  audio.master.connect(audio.ctx.destination);
}

function playHonk() {
  if (!audio.muted) {
    ensureAudioContext();
    if (audio.ctx?.state === "suspended") audio.ctx.resume();
  }

  const t = audio.ctx?.currentTime ?? 0;
  if (audio.ctx && audio.master && !audio.muted) {
    [420, 520].forEach((freq, i) => {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.12, t + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.18);
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.2);
    });
  }

  if (els.honkFx && window.gsap) {
    gsap.fromTo(
      els.honkFx,
      { opacity: 0, scale: 0.5 },
      {
        opacity: 1,
        scale: 1,
        duration: 0.15,
        ease: "back.out(2)",
        onComplete: () => {
          gsap.to(els.honkFx, { opacity: 0, scale: 0.8, duration: 0.35, delay: 0.35 });
        },
      }
    );
    gsap.fromTo(
      els.honkFx.querySelectorAll(".honk-wave"),
      { scale: 0.3, opacity: 0.8 },
      { scale: 2.2, opacity: 0, duration: 0.6, stagger: 0.08, ease: "power2.out" }
    );
  }
}

function initBaraatAnimation() {
  if (!els.baraatCar || !window.gsap) return;

  const lane = els.baraatCar.parentElement;

  function positions() {
    const carW = els.baraatCar.offsetWidth;
    const laneW = lane.offsetWidth;
    return {
      start: -carW - 24,
      center: Math.max(8, (laneW - carW) / 2),
      end: laneW + 24,
    };
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const { center } = positions();
    gsap.set(els.baraatCar, { x: center, y: 0, xPercent: 0 });
    return;
  }

  const play = () => {
    const { start, center, end } = positions();
    gsap.set(els.baraatCar, { x: start, y: 0, xPercent: 0 });
    const tl = gsap.timeline();
    tl.to(els.baraatCar, { x: center, duration: 11, ease: "none" })
      .to(els.baraatCar, {
        y: -12,
        duration: 0.35,
        ease: "sine.inOut",
        yoyo: true,
        repeat: 3,
      })
      .add(() => playHonk())
      .to(els.baraatCar, { y: 0, duration: 0.25 })
      .to({}, { duration: 1.4 })
      .to(els.baraatCar, { x: end, duration: 10, ease: "none" })
      .call(play);
  };

  play();

  window.addEventListener("resize", () => {
    gsap.killTweensOf(els.baraatCar);
    play();
  });
}

function initPetals() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("petals");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const petals = [];
  const colors = ["#e84a7a", "#ff6b8a", "#ff9933", "#ffb347", "#ffd700"];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function spawn(n) {
    for (let i = 0; i < n; i++) {
      petals.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,
        r: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.04,
        vy: 18 + Math.random() * 32,
        vx: (Math.random() - 0.5) * 20,
        sway: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  let last = performance.now();

  function drawPetal(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.burst ? Math.max(0.15, p.life / 2) : 0.75;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  burstPetals = (x, y) => {
    if (petals.length > 240) return;
    for (let i = 0; i < 16; i++) {
      const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const speed = 140 + Math.random() * 200;
      petals.push({
        x,
        y,
        r: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.18,
        vy: Math.sin(angle) * speed,
        vx: Math.cos(angle) * speed,
        sway: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        burst: true,
        life: 1.5 + Math.random() * 0.6,
      });
    }
  };

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (petals.length < (canvas.width < 520 ? 35 : 55)) spawn(3);

    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];
      p.sway += dt * 2;
      if (p.burst) {
        p.vy += 160 * dt;
        p.life -= dt;
        if (p.life <= 0 || p.y > canvas.height + 30) {
          petals.splice(i, 1);
          continue;
        }
      }
      p.x += (p.vx + Math.sin(p.sway) * 12) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr;
      if (!p.burst && p.y > canvas.height + 20) {
        p.y = -20;
        p.x = Math.random() * canvas.width;
      }
      drawPetal(p);
    }
    requestAnimationFrame(loop);
  }

  resize();
  spawn(40);
  window.addEventListener("resize", resize);
  requestAnimationFrame(loop);
}

function createConfettiPiece(w, h, burst = false) {
  const shape = Math.random() > 0.6 ? "circle" : "rect";
  return {
    x: burst ? w * 0.5 + (Math.random() - 0.5) * w * 0.5 : Math.random() * w,
    y: burst ? -30 - Math.random() * 100 : -Math.random() * h,
    w: 4 + Math.random() * 7,
    h: 3 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 2.5,
    vy: 24 + Math.random() * 36,
    vx: (Math.random() - 0.5) * 26,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 1 + Math.random() * 1.6,
    swayAmp: 10 + Math.random() * 22,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    shape,
    opacity: 0.55 + Math.random() * 0.45,
  };
}

function confettiBurst(count = 30) {
  if (!confettiState.ctx) return;
  const { w, h } = confettiState;
  for (let i = 0; i < count; i++) {
    confettiState.pieces.push(createConfettiPiece(w, h, true));
  }
}

function setConfettiCelebration() {
  confettiState.intensity = 3;
  confettiBurst(120);
}

function drawConfettiPiece(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.globalAlpha = p.opacity;
  ctx.fillStyle = p.color;
  if (p.shape === "circle") {
    ctx.beginPath();
    ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
  }
  ctx.restore();
}

function initConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("confetti");
  if (!canvas) return;

  confettiState.canvas = canvas;
  confettiState.ctx = canvas.getContext("2d");
  let last = performance.now();

  function resize() {
    confettiState.w = canvas.width = window.innerWidth;
    confettiState.h = canvas.height = window.innerHeight;
    const base = confettiState.w < 520 ? 55 : 95;
    while (confettiState.pieces.length < base * confettiState.intensity) {
      confettiState.pieces.push(createConfettiPiece(confettiState.w, confettiState.h));
    }
  }

  function respawn(p) {
    p.x = Math.random() * confettiState.w;
    p.y = -20;
  }

  function loop(now) {
    const { ctx, pieces, w, h, intensity } = confettiState;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const target = Math.floor((w < 520 ? 55 : 95) * intensity);
    while (pieces.length < target) pieces.push(createConfettiPiece(w, h));

    ctx.clearRect(0, 0, w, h);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.life != null) {
        p.vy += p.gravity * dt;
        p.life -= dt;
        p.opacity = Math.max(0, p.life / (p.lifeMax || 0.9));
        if (p.life <= 0 || p.y > h + 50) {
          pieces.splice(i, 1);
          continue;
        }
      }
      p.swayPhase += p.swaySpeed * dt;
      p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp * 0.3) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.life == null && p.y > h + 40) respawn(p);
      drawConfettiPiece(ctx, p);
    }
    requestAnimationFrame(loop);
  }

  burstConfetti = (x, y) => {
    if (confettiState.pieces.length > 420) return;
    const n = 28;
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n + Math.random() * 0.25;
      const speed = 240 + Math.random() * 360;
      confettiState.pieces.push({
        x,
        y,
        w: i % 3 === 0 ? 3 + Math.random() * 3 : 2 + Math.random() * 2,
        h: i % 3 === 0 ? 3 + Math.random() * 3 : 7 + Math.random() * 8,
        rot: angle,
        vr: (Math.random() - 0.5) * 8,
        vy: Math.sin(angle) * speed,
        vx: Math.cos(angle) * speed,
        gravity: 520,
        swayPhase: 0,
        swaySpeed: 0,
        swayAmp: 0,
        color: i % 2 ? "#ffd56a" : "#ff3b30",
        shape: i % 3 === 0 ? "circle" : "rect",
        opacity: 1,
        life: 0.55 + Math.random() * 0.35,
        lifeMax: 0.9,
      });
    }
  };

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(loop);
}

function readGuestName() {
  let raw = "";
  try {
    raw = new URLSearchParams(window.location.search).get("for") || "";
  } catch {
    return "";
  }
  const name = raw.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(name)) return "";
  return name;
}

const guestName = readGuestName();

function invitePhrase() {
  return guestName ? `${guestName}, you're invited` : "You're invited";
}

function rsvpUrl() {
  const lines = [
    "शुभ विवाह — I'll be there!",
    "Wedding Squad · 15 February 2027",
    "Pune → Gwalior",
  ];
  if (guestName) lines.push(`— ${guestName}`);
  const text = encodeURIComponent(lines.join("\n"));
  const phone = RSVP_PHONE.replace(/\D/g, "");
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

function applyGuest() {
  const sealFor = document.getElementById("sealFor");
  if (sealFor) sealFor.textContent = invitePhrase();
  const line = document.getElementById("guestLine");
  if (line) {
    if (guestName) {
      line.textContent = invitePhrase();
      line.hidden = false;
    } else {
      line.textContent = "";
      line.hidden = true;
    }
  }
  const rsvp = document.getElementById("rsvpLink");
  if (rsvp) rsvp.href = rsvpUrl();
  if (guestName) document.title = `${guestName} · शुभ विवाह · 15 Feb 2027`;
}

function revealPage() {
  document.querySelector(".page")?.removeAttribute("aria-hidden");
  document.querySelector(".wishes")?.removeAttribute("aria-hidden");
  els.audioToggle?.removeAttribute("aria-hidden");
}

function openInvitation() {
  const first = !document.body.classList.contains("unsealed");
  startMusic();
  document.body.classList.remove("sealed");
  document.body.classList.add("unsealed", "invite-open");
  revealPage();
  document.getElementById("sealGate")?.remove();
  if (first) confettiBurst(36);
  window.dispatchEvent(new CustomEvent("shadi-invite-open"));
}

function initSeal() {
  const gate = document.getElementById("sealGate");
  const open = document.getElementById("openInvite");
  if (!gate || !open) {
    document.body.classList.remove("sealed");
    document.body.classList.add("unsealed");
    revealPage();
    return;
  }

  open.addEventListener("click", () => {
    if (open.disabled) return;
    open.disabled = true;
    startMusic();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gate.classList.add("is-opening");
    window.setTimeout(() => {
      document.body.classList.remove("sealed");
      document.body.classList.add("unsealed");
      revealPage();
      gate.remove();
      confettiBurst(50);
    }, reduce ? 0 : 980);
  });
}

function initTapBurst() {
  let last = 0;
  document.addEventListener("pointerdown", (event) => {
    if (!document.body.classList.contains("unsealed")) return;
    if (event.target.closest("a, button, .invite-actions, .audio-toggle, .celebration, .seal-gate")) return;
    const now = performance.now();
    if (now - last < 220) return;
    last = now;
    burstPetals(event.clientX, event.clientY);
    burstConfetti(event.clientX, event.clientY);
    flashCracker(event.clientX, event.clientY);
    playCrack();
  });
}

function flashCracker(x, y) {
  const el = document.createElement("span");
  el.className = "tap-cracker";
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.setAttribute("aria-hidden", "true");
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 720);
}

function playCrack() {
  ensureAudioContext();
  const ctx = audio.ctx;
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();
  const duration = 0.12;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 1200;
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0.16, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(t);
  source.stop(t + duration);
}

function icsEscape(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function calendarIcs() {
  const desc = [
    "Wedding Squad",
    "15 February 2027",
    "Baraat from Pune to Gwalior.",
    guestName ? `Guest: ${guestName}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wedding Squad//Save the Date//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:wedding-squad-20270215@shadi",
    `DTSTAMP:${stamp}`,
    "DTSTART;VALUE=DATE:20270215",
    "DTEND;VALUE=DATE:20270216",
    `SUMMARY:${icsEscape("Wedding Squad — शुभ विवाह")}`,
    `DESCRIPTION:${icsEscape(desc)}`,
    "LOCATION:Gwalior",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

function downloadCalendar() {
  const blob = new Blob([calendarIcs()], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "wedding-squad-15-feb-2027.ics";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function initCalendar() {
  const button = document.getElementById("addCal");
  if (!button) return;
  button.addEventListener("click", downloadCalendar);
}

function clearBeats() {
  document.querySelectorAll(".bulb, .fairy-strand").forEach((el) => {
    el.style.removeProperty("--beat");
  });
  els.baraatCar?.style.removeProperty("--beat");
}

function initReactive() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bulbs = [...document.querySelectorAll(".bulb")];
  const strand = document.querySelector(".fairy-strand");
  let bassAvg = 0;

  function frame() {
    requestAnimationFrame(frame);
    if (!audio.analyser || audio.muted || !audio.freq) return;
    audio.analyser.getByteFrequencyData(audio.freq);
    const bins = audio.freq;
    let sum = 0;
    for (let i = 0; i < bulbs.length; i++) {
      const idx = Math.min(bins.length - 1, 2 + i * 2);
      const level = bins[idx] / 255;
      sum += level;
      bulbs[i].style.setProperty("--beat", level.toFixed(3));
    }
    const bass = ((bins[1] || 0) + (bins[2] || 0) + (bins[3] || 0)) / (3 * 255);
    bassAvg += (bass - bassAvg) * 0.08;
    const punch = Math.min(1, Math.max(0, bass - bassAvg) * 6);
    els.baraatCar?.style.setProperty("--beat", punch.toFixed(3));
    if (strand && bulbs.length) strand.style.setProperty("--beat", (sum / bulbs.length).toFixed(3));
  }

  requestAnimationFrame(frame);
}

applyGuest();

window.shadi = {
  guestName,
  phrase: invitePhrase(),
  startMusic,
  openInvitation,
};
