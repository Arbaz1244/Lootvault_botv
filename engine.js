/* ============================================================
   LOOT VAULT VIP — GAMES & WALLET ENGINE (engine.js) — PART 1
   ============================================================ */
const GAME_VIEWS = {
  fg: "view-fg",
  rocket: "view-rocket",
  coin: "view-coin"
};

let cfgRates = { fg: 43, rocket: 44, coin: 42 };

fetch(`${FB}/config/winrate.json`)
  .then(r => r.json())
  .then(data => {
    if (data) {
      if (data.fg !== undefined) cfgRates.fg = parseFloat(data.fg);
      if (data.rocket !== undefined) cfgRates.rocket = parseFloat(data.rocket);
      if (data.coin !== undefined) cfgRates.coin = parseFloat(data.coin);
    }
  })
  .catch(() => {});

let bal = 0;
let fbHistoryCache = "";
let histWriteChain = Promise.resolve();
let bet = 1;
let netProfit = 0;
let totalPlays = 0;
let consecutiveLosses = 0;
let scalpWinStreak = 0;

function pushBalanceToFirebase(newBal) {
  if (uid === "0" || securityLocked) return;
  fetch(`${FB}/users/${uid}/bal.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(newBal)
  }).catch(() => {});
}

// Serialized history logger: purani Firebase history overwrite nahi hogi
function logGameHist(entry) {
  if (uid === "0" || securityLocked) return;
  histWriteChain = histWriteChain
    .then(() => fetch(`${FB}/users/${uid}/history.json`))
    .then(r => r.json())
    .then(oldHist => {
      const prev = oldHist ? String(oldHist) : fbHistoryCache;
      fbHistoryCache = (entry + "\n" + prev).trim().slice(0, 3200);
      return fetch(`${FB}/users/${uid}/history.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fbHistoryCache)
      });
    })
    .catch(() => {});
}

function updateBal(newVal, syncCloud = true) {
  if (isNaN(newVal) || !isFinite(newVal)) newVal = 0;
  bal = Math.max(0, Math.round(newVal * 100) / 100);
  const el = document.getElementById("balDisplay");
  if (el) el.innerText = bal;
  if (syncCloud) pushBalanceToFirebase(bal);
}

function syncFreshCloudBalance() {
  if (uid === "0" || securityLocked) return Promise.resolve(0);
  return fetch(`${FB}/users/${uid}/bal.json`)
    .then(r => r.json())
    .then(b => {
      cloudReady = true;
      if (b !== null && !isNaN(parseFloat(b))) {
        const cloudVal = Math.max(0, Math.round(parseFloat(b) * 100) / 100);
        updateBal(cloudVal, false);
        return cloudVal;
      } else if (urlBal !== null && !isNaN(parseFloat(urlBal))) {
        const initVal = Math.max(0, Math.round(parseFloat(urlBal) * 100) / 100);
        updateBal(initVal, true);
        return initVal;
      }
      return bal;
    })
    .catch(() => bal);
}

if (uid !== "0") {
  syncFreshCloudBalance();
  fetch(`${FB}/users/${uid}/history.json`)
    .then(r => r.json())
    .then(h => { if (h) fbHistoryCache = String(h); })
    .catch(() => {});
}

let audioCtx = null;
function beep(freq, dur, type = "sine") {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.07, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}

function updateBetLabels() {
  ["betLbl1", "betLbl2", "betLbl3", "betLbl4", "betLbl5"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = bet;
  });
}
updateBal(bal, false);
updateBetLabels();

function selectPreset(val, el) {
  if (securityLocked) return;
  bet = val;
  document.querySelectorAll(".bet-btn").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  const inp = document.getElementById("customBetInp");
  if (inp) inp.value = val;
  beep(520, 0.07);
  updateBetLabels();
}

function applyCustomBet() {
  if (securityLocked) return;
  const inp = document.getElementById("customBetInp");
  if (!inp) return;
  const v = parseFloat(inp.value);
  if (isNaN(v) || v < 0.5) { alert("Minimum bet 0.5 Points!"); return; }
  if (v > bal && bal > 0) { alert("Insufficient balance!"); return; }
  bet = Math.round(v * 100) / 100;
  document.querySelectorAll(".bet-btn").forEach(b => b.classList.remove("active"));
  beep(640, 0.09);
  updateBetLabels();
}

function switchTab(tab, el) {
  if (securityLocked) return;
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  el.classList.add("active");
  Object.keys(GAME_VIEWS).forEach(key => {
    const v = document.getElementById(GAME_VIEWS[key]);
    if (v) v.style.display = (key === tab) ? "block" : "none";
  });
  beep(450, 0.06);
}

/* ============================================================
   PART 2 — RISK ENGINE, FORTUNE GEMS & ROCKET SETUP
   ============================================================ */
function rollOutcome(gameType, mult, wagerAmt) {
  totalPlays++;
  const wager = (wagerAmt !== undefined && wagerAmt > 0) ? wagerAmt : bet;
  const balBeforeBet = bal + wager; // All-in bug fix (wager katne se pehle ka balance)
  const isAllIn = (wager >= balBeforeBet - 0.01) && (balBeforeBet > 4);
  let baseRate = cfgRates[gameType] !== undefined ? cfgRates[gameType] : 42;
  const effectiveMult = mult > 0 ? Math.min(10.0, mult) : 2.2;

  if (gameType === "rocket") {
    if (effectiveMult <= 1.5) baseRate = Math.min(48, baseRate);
    else if (effectiveMult <= 2.2) baseRate = Math.round(baseRate * 0.85);
    else if (effectiveMult <= 3.5) baseRate = Math.round(baseRate * 0.50);
    else if (effectiveMult <= 5.5) baseRate = Math.round(baseRate * 0.25);
    else if (effectiveMult <= 8.0) baseRate = Math.round(baseRate * 0.10);
    else baseRate = 1; // 8x+ par purana 8% floor hataya
  } else if (effectiveMult >= 3) {
    baseRate = Math.round(baseRate * 0.55);
  }

  let winRate = baseRate;
  if (consecutiveLosses >= 4 && wager <= 3 && effectiveMult <= 2.5 && !isAllIn) {
    winRate = Math.max(winRate, 68);
  }
  if (isAllIn) winRate = Math.min(7, winRate);
  else if (wager > 4) winRate = Math.min(12, winRate);
  else if (netProfit >= 12 || totalPlays >= 18) winRate = Math.min(15, winRate);

  const won = (Math.random() * 100) <= winRate;
  if (won) consecutiveLosses = 0;
  else consecutiveLosses++;
  return won;
}

/* 1. JILI FORTUNE GEMS */
const gemsPool = ["🦅", "💎", "🔴", "🟢", "🔵", "👑", "🍀"];
const multPool = ["1x", "1.5x", "1.8x", "2x", "3x", "5x", "10x", "15x"];

async function playFortuneGems() {
  const btn = document.getElementById("spinBtn");
  if (btn.disabled || isBetInFlight) return;
  btn.disabled = true;

  const ok = await verifyBeforeBet(bet);
  if (!ok) { btn.disabled = false; return; }

  isBetInFlight = true;
  const wager = bet;
  updateBal(bal - wager, true);
  netProfit -= wager;

  const cells = document.querySelectorAll(".gem-cell");
  const mBoxes = [document.getElementById("mTop"), document.getElementById("mMid"), document.getElementById("mBot")];
  cells.forEach(c => { c.classList.remove("win-glow"); c.classList.add("spin-blur"); });
  mBoxes.forEach(m => m.classList.add("spin-blur"));

  let ticks = 0;
  const iv = setInterval(() => {
    ticks++;
    beep(240 + ticks * 22, 0.04, "triangle");
    cells.forEach(c => c.innerText = gemsPool[Math.floor(Math.random() * gemsPool.length)]);
    mBoxes.forEach(m => m.innerText = multPool[Math.floor(Math.random() * multPool.length)]);

    if (ticks >= 14) {
      clearInterval(iv);
      cells.forEach(c => c.classList.remove("spin-blur"));
      mBoxes.forEach(m => m.classList.remove("spin-blur"));

      if (securityLocked) { isBetInFlight = false; return; }

      const winMults = [1.5, 1.8, 2.0, 3.0, 5.0];
      const chosenMult = winMults[Math.floor(Math.random() * winMults.length)];
      const won = rollOutcome("fg", chosenMult, wager);

      if (won) {
        const sym = gemsPool[Math.floor(Math.random() * 4)];
        const lines = [[0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const winLine = lines[Math.floor(Math.random() * lines.length)];
        winLine.forEach(i => { cells[i].innerText = sym; cells[i].classList.add("win-glow"); });

        document.getElementById("mMid").innerText = chosenMult + "x";
        const payout = Math.round(wager * chosenMult * 100) / 100;
        updateBal(bal + payout, true);
        netProfit += payout;
        document.getElementById("fgMsg").innerHTML = `🎉 <span style="color:#00e676">WIN! ${sym}×3 × ${chosenMult}x = +${payout} Pts</span>`;
        logGameHist(`- [Fortune Gems] Bet ${wager} -> Won +${payout} Pts (${chosenMult}x) | Bal: ${bal}`);
        beep(880, 0.25);
      } else {
        const nonMatch = ["🔴", "🟢", "🔵", "💎", "👑", "🍀", "🔴", "💎", "🟢"];
        cells.forEach((c, idx) => c.innerText = nonMatch[idx]);
        document.getElementById("mMid").innerText = multPool[Math.floor(Math.random() * multPool.length)];
        document.getElementById("fgMsg").innerHTML = `💥 <span style="color:#ff2e63">No Payline Match! -${wager} Pts</span>`;
        logGameHist(`- [Fortune Gems] Bet ${wager} -> Lost -${wager} Pts | Bal: ${bal}`);
        beep(160, 0.2, "sawtooth");
      }
      isBetInFlight = false;
      btn.disabled = false;
    }
  }, 75);
}

/* 2. CONTINUOUS LIVE ROCKET CRASH */
let rPhase = "WAIT";
let rCurX = 1.00;
let rCrashPoint = 2.00;
let activeBet = 0;
let queuedBet = 0;
let autoCashTarget = 0;
let roundAutoTarget = 0; // Takeoff pe lock hoga (mid-flight change block)
let cashedOutThisRound = false;
let recentCrashes = ["2.41x", "1.34x", "4.78x", "1.82x", "9.67x"];

function initRocketSocialUI() {
  const rView = document.getElementById("view-rocket");
  if (!rView || document.getElementById("lvAutoChatBox")) return;

  const autoInp = document.getElementById("autoCashInp");
  if (autoInp) {
    autoInp.value = "";
    autoInp.placeholder = "Off (Max 10)";
    autoInp.max = "10";
  }

  const histBar = document.createElement("div");
  histBar.id = "lvCrashHist";
  histBar.style.cssText = "display:flex;gap:6px;overflow-x:auto;margin-bottom:10px;padding:4px 2px;justify-content:center;";
  rView.insertBefore(histBar, rView.children[2]);
  renderCrashHistory();

  const chatWrap = document.createElement("div");
  chatWrap.id = "lvAutoChatBox";
  chatWrap.style.cssText = "margin-top:12px;background:rgba(10,2,8,0.85);border:1px solid #5c1429;border-radius:12px;padding:8px 10px;";
  chatWrap.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-bottom:1px solid rgba(255,215,0,0.2);padding-bottom:4px;">
      <span style="font-size:11px;font-weight:900;color:#ffd700;">💬 LIVE ARENA CHAT & BETS</span>
      <span id="lvOnlineCnt" style="font-size:10px;font-weight:800;color:#00e676;">● 148 Online</span>
    </div>
    <div id="lvChatFeed" style="height:105px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;font-size:11.5px;"></div>
  `;
  rView.appendChild(chatWrap);
}

function renderCrashHistory() {
  const bar = document.getElementById("lvCrashHist");
  if (!bar) return;
  bar.innerHTML = recentCrashes.map(val => {
    const num = parseFloat(val);
    const col = num >= 5 ? "#ffd700" : (num >= 2 ? "#00e676" : "#ff6b81");
    return `<span style="background:rgba(255,255,255,0.07);border:1px solid ${col};color:${col};padding:2px 8px;border-radius:8px;font-size:11px;font-weight:900;">${val}</span>`;
  }).join("");
}

const botNames = ["Rahul_99", "AnkitKing", "SauravX", "Priya_OP", "VickyBhai", "Aryan_77", "NehaGamer", "RohanLoot", "Kabir_Pro", "Deepak_01"];
const chatLines = [
  "4.78x pe cashout mara bhai aaj 🔥",
  "9.67x gaya tha pichla round 😱",
  "Manual cashout best hai 2.5x pe niklo",
  "Arre 1.34x pe blast ho gaya 😂",
  "Next round 5x target rakha hai maine",
  "Chhoti bet se khelo profit banega 💯",
  "Bhai aaj rocket full mood mein hai 🚀",
  "4.5x miss ho gaya 4.78x pe uda 😤"
];

function pushAutoChat(htmlMsg) {
  const feed = document.getElementById("lvChatFeed");
  if (!feed) return;
  const row = document.createElement("div");
  row.style.cssText = "line-height:1.35;color:#e6d5da;";
  row.innerHTML = htmlMsg;
  feed.appendChild(row);
  while (feed.children.length > 18) feed.removeChild(feed.firstChild);
  feed.scrollTop = feed.scrollHeight;
}

setInterval(() => {
  if (securityLocked) return;
  const name = botNames[Math.floor(Math.random() * botNames.length)];
  if (rPhase === "WAIT") {
    const bAmt = [1, 2, 2, 3, 4][Math.floor(Math.random() * 5)];
    pushAutoChat(`<span style="color:#ffd700;font-weight:800;">${name}:</span> <span style="color:#aaa;">placed ${bAmt} Pts bet 🎯</span>`);
  } else if (rPhase === "FLYING" && rCurX > 1.6 && Math.random() < 0.45) {
    const cMult = rCurX.toFixed(2) + "x";
    pushAutoChat(`<span style="color:#00e676;font-weight:800;">💸 ${name} cashed out @ ${cMult}</span>`);
  } else {
    const txt = chatLines[Math.floor(Math.random() * chatLines.length)];
    pushAutoChat(`<span style="color:#ff8fa3;font-weight:800;">${name}:</span> ${txt}`);
  }
  const cnt = document.getElementById("lvOnlineCnt");
  if (cnt) cnt.innerText = `● ${135 + Math.floor(Math.random() * 32)} Online`;
}, 2400);

function setAutoCash() {
  if (securityLocked) return;
  const inp = document.getElementById("autoCashInp");
  if (!inp) return;
  const rawVal = inp.value.trim();
  if (!rawVal || parseFloat(rawVal) <= 0) {
    autoCashTarget = 0;
    inp.value = "";
    beep(420, 0.08);
    document.getElementById("rocketMsg").innerText = "🖐 Manual Cashout Mode Active (Auto OFF)";
    return;
  }
  const v = parseFloat(rawVal);
  if (!isNaN(v) && v >= 1.1 && v <= 10.0) {
    autoCashTarget = Math.round(v * 100) / 100;
    beep(620, 0.08);
    document.getElementById("rocketMsg").innerText = `🎯 Auto-Cashout set at ${autoCashTarget}x`;
  } else if (!isNaN(v) && v > 10.0) {
    autoCashTarget = 10.0;
    inp.value = "10.0";
    beep(420, 0.08);
    document.getElementById("rocketMsg").innerText = "🎯 Auto-Cashout capped at 10x (Maximum)";
    alert("Maximum Auto-Cashout limit 10x hai!");
  } else {
    alert("Minimum Auto-Cashout 1.1x rakhein (ya OFF karne ke liye 0 likhein)!");
  }
}

/* ============================================================
   PART 3 — ROCKET FLIGHT, COIN FLIP & FINAL BOT SYNC
   ============================================================ */
function generateNaturalCrashPoint(hasBet, lockedTarget, lockedBet) {
  if (!hasBet) {
    const r = Math.random();
    if (r < 0.42) return Math.round((1.05 + Math.random() * 0.65) * 100) / 100;
    if (r < 0.80) return Math.round((1.75 + Math.random() * 2.25) * 100) / 100;
    return Math.min(12.0, Math.round((4.00 + Math.random() * 5.00) * 100) / 100);
  }

  // Engine level hard cap: 400 / 509 bypass impossible
  const targetForRisk = lockedTarget >= 1.1 ? Math.min(10.0, lockedTarget) : 2.2;
  const maxLossCrash = Math.max(1.02, Math.round((targetForRisk - 0.05) * 100) / 100);

  // Anti-Scalping Click-Trap: autoCashTarget kuch bhi SET ho, 2+ lagatar wins pe chalega
  if (scalpWinStreak >= 2 && Math.random() < 0.55) {
    const trapHi = Math.min(1.18, maxLossCrash);
    return Math.round((1.01 + Math.random() * Math.max(0, trapHi - 1.01)) * 100) / 100;
  }

  // Manual Mode (Auto OFF) tight check
  if (lockedTarget < 1.1 && Math.random() < 0.45) {
    return Math.round((1.03 + Math.random() * 0.24) * 100) / 100;
  }

  const won = rollOutcome("rocket", targetForRisk, lockedBet);

  if (!won) {
    const r = Math.random();
    if (r < 0.35) {
      // 35% losses: instant/early crash (1.01x - 1.09x)
      const hi = Math.min(1.09, maxLossCrash);
      return Math.round((1.01 + Math.random() * Math.max(0, hi - 1.01)) * 100) / 100;
    } else if (r < 0.65) {
      // 30% losses: 1.10x - 1.45x (1.2x-1.3x manual cashout rokne ke liye)
      const hi = Math.min(1.45, maxLossCrash);
      const lo = Math.min(1.10, hi);
      return Math.round((lo + Math.random() * Math.max(0, hi - lo)) * 100) / 100;
    } else if (r < 0.90) {
      // 25% losses: mid crash (1.46x - 2.20x), strictly target se niche
      const hi = Math.min(2.20, maxLossCrash);
      const lo = Math.min(1.46, hi);
      return Math.round((lo + Math.random() * Math.max(0, hi - lo)) * 100) / 100;
    } else {
      // 10% losses: near-miss teaser
      const lo = Math.min(Math.max(1.15, targetForRisk * 0.55), Math.max(1.02, maxLossCrash - 0.04));
      return Math.round((lo + Math.random() * Math.max(0, maxLossCrash - lo)) * 100) / 100;
    }
  } else {
    const bonus = 0.15 + Math.random() * 0.95;
    return Math.min(12.0, Math.round((targetForRisk + bonus) * 100) / 100);
  }
}

async function handleRocketBtn() {
  if (securityLocked) return;
  if (rPhase === "FLYING" && activeBet > 0 && !cashedOutThisRound) {
    cashedOutThisRound = true;
    scalpWinStreak++;
    const payout = Math.round(activeBet * rCurX * 100) / 100;
    updateBal(bal + payout, true);
    netProfit += payout;
    document.getElementById("rocketMsg").innerHTML = `🚀 <span style="color:#00e676">CASHED OUT AT ${rCurX.toFixed(2)}x! (+${payout} Pts)</span>`;
    logGameHist(`- [Rocket] Bet ${activeBet} -> Cashed ${rCurX.toFixed(2)}x (+${payout} Pts) | Bal: ${bal}`);
    beep(920, 0.25);
    updateRocketBtnUI();
    return;
  }
  if (queuedBet > 0) {
    updateBal(bal + queuedBet, true);
    netProfit += queuedBet;
    queuedBet = 0;
    document.getElementById("rocketMsg").innerText = "Bet cancelled & refunded.";
    updateRocketBtnUI();
    return;
  }

  const ok = await verifyBeforeBet(bet);
  if (!ok || queuedBet > 0) return;

  updateBal(bal - bet, true);
  netProfit -= bet;
  queuedBet = bet;
  beep(540, 0.08);
  const modeTxt = autoCashTarget >= 1.1 ? `Auto @ ${Math.min(10.0, autoCashTarget)}x` : "Manual Cashout";
  document.getElementById("rocketMsg").innerText = `✅ ${queuedBet} Pts Locked (${modeTxt})`;
  updateRocketBtnUI();
}

function updateRocketBtnUI() {
  const btn = document.getElementById("rocketBtn");
  if (!btn) return;
  if (rPhase === "FLYING" && activeBet > 0 && !cashedOutThisRound) {
    const liveWin = Math.round(activeBet * rCurX * 100) / 100;
    btn.className = "action-btn cashout";
    btn.innerText = `💰 CASHOUT NOW (${liveWin} Pts)`;
  } else if (queuedBet > 0) {
    btn.className = "action-btn";
    btn.innerText = `⏳ BET LOCKED (${queuedBet} Pts) — TAP TO CANCEL`;
  } else {
    btn.className = "action-btn";
    btn.innerHTML = `🔥 PLACE BET (<span id="betLbl2">${bet}</span> Pts)`;
  }
}

function startLiveRocketLoop() {
  if (securityLocked) return;
  initRocketSocialUI();
  let waitSec = 4;
  rPhase = "WAIT";
  rCurX = 1.00;
  const rx = document.getElementById("rocketX");
  const rState = document.getElementById("rState");
  const ship = document.getElementById("rocketShip");
  if (!rx || !rState || !ship) return;
  rx.classList.remove("crashed");
  ship.style.transform = "translate(0, 0)";
  updateRocketBtnUI();

  const countIv = setInterval(() => {
    if (securityLocked) { clearInterval(countIv); return; }
    rState.style.color = "#ffd700";
    rState.innerText = `TAKEOFF IN ${waitSec}s...`;
    rx.innerText = "1.00x";
    waitSec--;
    if (waitSec < 0) {
      clearInterval(countIv);
      rPhase = "FLYING";
      activeBet = queuedBet;
      queuedBet = 0;
      roundAutoTarget = autoCashTarget >= 1.1 ? Math.min(10.0, autoCashTarget) : 0;
      cashedOutThisRound = false;
      rCrashPoint = generateNaturalCrashPoint(activeBet > 0, roundAutoTarget, activeBet);
      rState.style.color = "#00e676";
      rState.innerText = "FLIGHT IN PROGRESS...";
      updateRocketBtnUI();

      const flyIv = setInterval(() => {
        if (securityLocked) { clearInterval(flyIv); return; }
        const step = rCurX < 2 ? 0.03 : (rCurX < 5 ? 0.07 : 0.16);
        rCurX = Math.round((rCurX + step) * 100) / 100;
        const move = Math.min(185, (rCurX - 1) * 42);
        ship.style.transform = `translate(${move}px, -${move * 0.62}px)`;

        // Crash check PEHLE karein taaki boundary round pe galat auto-cashout na ho
        if (rCurX >= rCrashPoint) {
          clearInterval(flyIv);
          rPhase = "CRASHED";
          const finalStr = rCrashPoint.toFixed(2) + "x";
          rx.innerText = finalStr;
          rx.classList.add("crashed");
          rState.style.color = "#ff1e42";
          rState.innerText = "💥 FLEW AWAY / CRASHED!";

          recentCrashes.unshift(finalStr);
          if (recentCrashes.length > 6) recentCrashes.pop();
          renderCrashHistory();
          pushAutoChat(`<span style="color:#ff1e42;font-weight:900;">💥 Rocket crashed at ${finalStr}!</span>`);

          if (activeBet > 0 && !cashedOutThisRound) {
            scalpWinStreak = 0;
            document.getElementById("rocketMsg").innerHTML = `💥 <span style="color:#ff2e63">Crashed at ${finalStr}! Lost ${activeBet} Pts</span>`;
            logGameHist(`- [Rocket] Bet ${activeBet} -> Crashed ${finalStr} (-${activeBet} Pts) | Bal: ${bal}`);
            beep(150, 0.25, "sawtooth");
          }
          activeBet = 0;
          updateRocketBtnUI();
          setTimeout(startLiveRocketLoop, 2500);
          return;
        }

        rx.innerText = rCurX.toFixed(2) + "x";

        if (activeBet > 0 && !cashedOutThisRound && roundAutoTarget >= 1.1 && rCurX >= roundAutoTarget) {
          cashedOutThisRound = true;
          scalpWinStreak++;
          const payout = Math.round(activeBet * roundAutoTarget * 100) / 100;
          updateBal(bal + payout, true);
          netProfit += payout;
          document.getElementById("rocketMsg").innerHTML = `🎯 <span style="color:#00e676">AUTO CASHED OUT AT ${roundAutoTarget}x! (+${payout} Pts)</span>`;
          logGameHist(`- [Rocket] Bet ${activeBet} -> Auto ${roundAutoTarget}x (+${payout} Pts) | Bal: ${bal}`);
          beep(920, 0.25);
        }

        updateRocketBtnUI();
      }, 90);
    }
  }, 900);
}
startLiveRocketLoop();

/* 3. 3D SPINNING COIN FLIP */
async function flipCoin(choice) {
  const b1 = document.getElementById("btnHeads");
  const b2 = document.getElementById("btnTails");
  if (b1.disabled || b2.disabled || isBetInFlight) return;
  b1.disabled = true; b2.disabled = true;

  const ok = await verifyBeforeBet(bet);
  if (!ok) { b1.disabled = false; b2.disabled = false; return; }

  isBetInFlight = true;
  const wager = bet;
  const coin = document.getElementById("coin3D");

  updateBal(bal - wager, true);
  netProfit -= wager;
  coin.classList.add("coin-flipping");

  let ticks = 0;
  const iv = setInterval(() => {
    ticks++;
    beep(380 + ticks * 30, 0.04);
    const isH = ticks % 2 === 0;
    document.getElementById("coinIcon").innerText = isH ? "👑" : "🦅";
    document.getElementById("coinText").innerText = isH ? "HEADS" : "TAILS";

    if (ticks >= 12) {
      clearInterval(iv);
      coin.classList.remove("coin-flipping");

      if (securityLocked) { isBetInFlight = false; return; }

      const won = rollOutcome("coin", 1.8, wager);
      const landed = won ? choice : (choice === "HEADS" ? "TAILS" : "HEADS");
      document.getElementById("coinIcon").innerText = landed === "HEADS" ? "👑" : "🦅";
      document.getElementById("coinText").innerText = landed;

      if (won) {
        const payout = Math.round(wager * 1.8 * 100) / 100;
        updateBal(bal + payout, true);
        netProfit += payout;
        document.getElementById("coinMsg").innerHTML = `🎉 <span style="color:#00e676">IT'S ${landed}! WON +${payout} Pts</span>`;
        logGameHist(`- [Coin ${choice}] Bet ${wager} -> Won +${payout} Pts | Bal: ${bal}`);
        beep(880, 0.25);
      } else {
        document.getElementById("coinMsg").innerHTML = `💥 <span style="color:#ff1e42">IT'S ${landed}! LOST -${wager} Pts</span>`;
        logGameHist(`- [Coin ${choice}] Bet ${wager} -> Lost -${wager} Pts | Bal: ${bal}`);
        beep(150, 0.22, "sawtooth");
      }
      isBetInFlight = false;
      b1.disabled = false; b2.disabled = false;
    }
  }, 85);
}

/* FINAL CLOUD SYNC & MULTI-TAB CHECK BEFORE SENDING TO BOT */
async function syncAndClose() {
  if (securityLocked) return;
  try {
    const [tabRes, balRes] = await Promise.all([
      fetch(`${FB}/users/${uid}/active_tab.json`).then(r => r.json()),
      fetch(`${FB}/users/${uid}/bal.json`).then(r => r.json())
    ]);
    if (tabRes && tabRes !== TAB_ID) {
      lockGameForever("Check #14 Failed: Multi-Tab Sync Blocked!");
      return;
    }
    if (balRes !== null && !isNaN(parseFloat(balRes))) {
      const cloudBal = Math.max(0, Math.round(parseFloat(balRes) * 100) / 100);
      bal = Math.min(bal, cloudBal);
    }
  } catch (e) {}

  pushBalanceToFirebase(bal);
  if (tg && uid !== "0" && tok) {
    tg.sendData(`LVSYNC|${uid}|${bal}|${tok}`);
  } else {
    alert("Updated Balance: " + bal + " Pts");
  }
}
