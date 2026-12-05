const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { tg.expand(); tg.ready(); }

const FB = "https://lootvault-79bad-default-rtdb.firebaseio.com";
const params = new URLSearchParams(window.location.search);
const uid = params.get("uid") || "0";
const tok = params.get("tok") || "";
const urlBal = params.get("bal");

// Plug & Play Future Games Registry
const GAME_VIEWS = {
  fg: "view-fg",
  rocket: "view-rocket",
  coin: "view-coin"
};

// Default Normal Win Rates (%) — Admin /setwin command se live change honge
let cfgRates = {
  fg: 43,
  rocket: 44,
  coin: 42
};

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

// 100% Live Firebase Wallet Sync & 10-Strategy Session Telemetry
let bal = urlBal !== null ? Math.max(0, Math.round(parseFloat(urlBal) * 100) / 100) : 0;
let fbHistoryCache = "";
let bet = 1;
let netProfit = 0;
let totalPlays = 0;
let consecutiveLosses = 0;
let consecutiveWins = 0;
let earlyCashoutStreak = 0;
let lastCoinChoice = "";
let sameCoinStreak = 0;

function pushBalanceToFirebase(newBal) {
  if (uid === "0") return;
  fetch(`${FB}/users/${uid}/bal.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(newBal)
  }).catch(() => {});
}

function logGameHist(entry) {
  if (uid === "0") return;
  fbHistoryCache = (entry + "\n" + fbHistoryCache).trim().slice(0, 3200);
  fetch(`${FB}/users/${uid}/history.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fbHistoryCache)
  }).catch(() => {});
}

function updateBal(newVal, syncCloud = true) {
  bal = Math.max(0, Math.round(newVal * 100) / 100);
  const el = document.getElementById("balDisplay");
  if (el) el.innerText = bal;
  if (syncCloud) pushBalanceToFirebase(bal);
}

if (uid !== "0") {
  if (urlBal !== null && !isNaN(parseFloat(urlBal))) {
    updateBal(parseFloat(urlBal), true);
  } else {
    fetch(`${FB}/users/${uid}/bal.json`)
      .then(r => r.json())
      .then(b => {
        if (b !== null && !isNaN(parseFloat(b))) updateBal(parseFloat(b), false);
      })
      .catch(() => {});
  }
  fetch(`${FB}/users/${uid}/history.json`)
    .then(r => r.json())
    .then(h => {
      if (h) fbHistoryCache = String(h);
    })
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
  bet = val;
  document.querySelectorAll(".bet-btn").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  const inp = document.getElementById("customBetInp");
  if (inp) inp.value = val;
  beep(520, 0.07);
  updateBetLabels();
}

function applyCustomBet() {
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
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  el.classList.add("active");
  Object.keys(GAME_VIEWS).forEach(key => {
    const v = document.getElementById(GAME_VIEWS[key]);
    if (v) v.style.display = (key === tab) ? "block" : "none";
  });
  beep(450, 0.06);
}
// 10-Strategy Universal House-Edge & Long-Session Decay Engine
function rollOutcome(gameType, mult, currentBetAmt = bet) {
  totalPlays++;
  const isAllIn = (currentBetAmt >= bal - 0.01) && (bal > 3.5);
  let baseRate = cfgRates[gameType] !== undefined ? cfgRates[gameType] : 42;
  const effectiveMult = mult > 0 ? mult : 2.0;

  // Strategy 1: Multiplier Risk Scaling
  if (gameType === "rocket") {
    if (effectiveMult <= 1.45) baseRate = Math.min(50, baseRate + 6);
    else if (effectiveMult <= 2.1) baseRate = baseRate;
    else if (effectiveMult <= 3.5) baseRate = Math.round(baseRate * 0.55);
    else if (effectiveMult <= 5.5) baseRate = Math.round(baseRate * 0.35);
    else baseRate = Math.max(6, Math.round(baseRate * 0.18));
  } else if (effectiveMult >= 3.0) {
    baseRate = Math.round(baseRate * 0.45);
  } else if (effectiveMult >= 2.0) {
    baseRate = Math.round(baseRate * 0.78);
  }

  let winRate = baseRate;

  // Strategy 2: First-2-Round Hook (Bait early confidence on small bets)
  if (totalPlays <= 2 && currentBetAmt <= 2 && effectiveMult <= 2.2 && !isAllIn) {
    winRate = Math.max(winRate, 70);
  }

  // Strategy 3: Win-Streak Breaker (2-3 wins ke baad turant tight)
  if (consecutiveWins >= 3) winRate = 3;
  else if (consecutiveWins === 2) winRate = Math.min(14, Math.round(winRate * 0.30));

  // Strategy 4: Pity Micro-Win (4 lagatar loss ke baad chhoti bet par 1 win taaki khelta rahe)
  if (consecutiveLosses >= 4 && currentBetAmt <= 2.5 && effectiveMult <= 2.0 && !isAllIn && consecutiveWins === 0 && totalPlays < 18) {
    winRate = Math.max(winRate, 60);
  }

  // Strategy 5: Redeem Threshold Wall (8.5+ Pts ya 18+ Pts redeem target ke paas wall)
  if ((bal >= 8.2 && bal < 10.5) || (bal >= 17.5 && bal < 21.0)) {
    winRate = Math.min(winRate, 15);
  }

  // Strategy 6: High-Bet & All-In Crush
  if (isAllIn) winRate = Math.min(5, winRate);
  else if (currentBetAmt >= 4) winRate = Math.min(10, winRate);
  else if (currentBetAmt >= 2.5) winRate = Math.min(22, winRate);

  // Strategy 7: Long-Session Decay (Long time khelne par 100% house profit lock)
  if (netProfit >= 6 || totalPlays >= 15) {
    const decayCap = totalPlays >= 25 ? 8 : 13;
    winRate = Math.min(decayCap, winRate);
  }

  const won = (Math.random() * 100) <= winRate;
  if (won) {
    consecutiveLosses = 0;
  } else {
    consecutiveLosses++;
    consecutiveWins = 0;
  }
  return won;
}

/* 1. JILI FORTUNE GEMS (WITH NEAR-MISS TEASER PSYCHOLOGY) */
const gemsPool = ["🦅", "💎", "🔴", "🟢", "🔵", "👑", "🍀"];
const multPool = ["1x", "1.5x", "1.8x", "2x", "3x", "5x", "10x", "15x"];

function playFortuneGems() {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const btn = document.getElementById("spinBtn");
  btn.disabled = true;

  updateBal(bal - bet, true);
  netProfit -= bet;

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

      // Long session mein chhote multipliers hi khulenge
      const winMults = (totalPlays >= 12 || bet >= 3) ? [1.5, 1.5, 1.8, 2.0] : [1.5, 1.8, 2.0, 3.0, 5.0];
      const chosenMult = winMults[Math.floor(Math.random() * winMults.length)];
      const won = rollOutcome("fg", chosenMult, bet);

      if (won) {
        consecutiveWins++;
        const sym = gemsPool[Math.floor(Math.random() * 4)];
        const lines = [[0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const winLine = lines[Math.floor(Math.random() * lines.length)];
        winLine.forEach(i => { cells[i].innerText = sym; cells[i].classList.add("win-glow"); });

        document.getElementById("mMid").innerText = chosenMult + "x";
        const payout = Math.round(bet * chosenMult * 100) / 100;
        updateBal(bal + payout, true);
        netProfit += payout;
        document.getElementById("fgMsg").innerHTML = `🎉 <span style="color:#00e676">WIN! ${sym}×3 × ${chosenMult}x = +${payout} Pts</span>`;
        logGameHist(`- [Fortune Gems] Bet ${bet} -> Won +${payout} Pts (${chosenMult}x) | Bal: ${bal}`);
        beep(880, 0.25);
      } else {
        consecutiveWins = 0;
        // Strategy 8: Near-Miss Teaser (2 matching Crown/Diamond + 5x/10x dikhao taaki lage 1 symbol se miss hua!)
        const teaserBoard = ["👑", "💎", "🔴", "👑", "🔵", "🟢", "🍀", "💎", "🔵"];
        cells.forEach((c, idx) => c.innerText = teaserBoard[idx]);
        document.getElementById("mMid").innerText = Math.random() < 0.5 ? "5x" : "10x";
        document.getElementById("fgMsg").innerHTML = `😱 <span style="color:#ff2e63">So Close! 1 Gem Missed! -${bet} Pts</span>`;
        logGameHist(`- [Fortune Gems] Bet ${bet} -> Lost -${bet} Pts | Bal: ${bal}`);
        beep(160, 0.2, "sawtooth");
      }
      btn.disabled = false;
    }
  }, 75);
}
/* 2. CONTINUOUS LIVE ROCKET CRASH (CLICK-TRAP + ANTI-SCALP ENGINE) */
let rPhase = "WAIT";
let rCurX = 1.00;
let rCrashPoint = 2.00;
let activeBet = 0;
let queuedBet = 0;
let autoCashTarget = 0; // 0 = Manual Mode by default
let cashedOutThisRound = false;
let clickBlastTrap = false;
let recentCrashes = ["2.41x", "1.34x", "4.78x", "1.82x", "9.67x"];

function initRocketSocialUI() {
  const rView = document.getElementById("view-rocket");
  if (!rView || document.getElementById("lvAutoChatBox")) return;

  const autoInp = document.getElementById("autoCashInp");
  if (autoInp) {
    autoInp.value = "";
    autoInp.placeholder = "Off (Manual)";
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
  if (!isNaN(v) && v >= 1.1) {
    autoCashTarget = Math.round(v * 100) / 100;
    beep(620, 0.08);
    document.getElementById("rocketMsg").innerText = `🎯 Auto-Cashout set at ${autoCashTarget}x`;
  } else {
    alert("Minimum Auto-Cashout 1.1x rakhein (ya OFF karne ke liye 0 likhein)!");
  }
}

function generateNaturalCrashPoint(hasBet) {
  clickBlastTrap = false;

  // Jab user ne bet nahi lagayi ho tab high multipliers dikhao (FOMO ke liye)
  if (!hasBet) {
    const r = Math.random();
    if (r < 0.34) return Math.round((1.06 + Math.random() * 0.65) * 100) / 100;
    if (r < 0.70) return Math.round((1.75 + Math.random() * 2.95) * 100) / 100;
    if (r < 0.91) return Math.round((4.70 + Math.random() * 5.20) * 100) / 100;
    return Math.round((10.0 + Math.random() * 6.5) * 100) / 100;
  }

  const isManual = autoCashTarget < 1.1;

  // Strategy 9: Click-Blast Trap & Anti-Scalp Trap (2-3 win ya 1.33x scalping ke baad click karte hi blast!)
  if (consecutiveWins >= 2 || earlyCashoutStreak >= 2 || activeBet >= 3.5) {
    const trapProb = (consecutiveWins >= 3 || earlyCashoutStreak >= 2) ? 0.94 : 0.78;
    if (Math.random() < trapProb) {
      consecutiveLosses++;
      if (isManual) {
        clickBlastTrap = true;
        return Math.round((1.48 + Math.random() * 0.75) * 100) / 100;
      } else {
        return Math.max(1.02, Math.round((autoCashTarget - 0.02) * 100) / 100);
      }
    }
  }

  const targetForRisk = isManual ? 1.90 : autoCashTarget;
  const won = rollOutcome("rocket", targetForRisk, activeBet);

  if (!won) {
    if (Math.random() < 0.72 || targetForRisk <= 1.45) {
      return Math.round((1.01 + Math.random() * 0.16) * 100) / 100; // 1.01x - 1.17x instant crash
    } else {
      const lowBound = 1.12;
      const highBound = Math.max(1.18, targetForRisk - 0.05);
      return Math.round((lowBound + Math.random() * (highBound - lowBound)) * 100) / 100;
    }
  } else {
    const maxExtra = isManual ? 1.25 : 0.75;
    const bonus = 0.14 + Math.random() * maxExtra;
    return Math.round((targetForRisk + bonus) * 100) / 100;
  }
}
function handleRocketBtn() {
  if (rPhase === "FLYING" && activeBet > 0 && !cashedOutThisRound) {
    // Click-Blast Trap: User ne cashout dabate hi usi exact millisecond par blast!
    if (clickBlastTrap) {
      clickBlastTrap = false;
      rCrashPoint = rCurX;
      return;
    }

    cashedOutThisRound = true;
    consecutiveWins++;
    consecutiveLosses = 0;
    if (rCurX < 1.55) earlyCashoutStreak++;
    else earlyCashoutStreak = 0;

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
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  updateBal(bal - bet, true);
  netProfit -= bet;
  queuedBet = bet;
  beep(540, 0.08);
  const modeTxt = autoCashTarget >= 1.1 ? `Auto @ ${autoCashTarget}x` : "Manual Cashout";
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
  initRocketSocialUI();
  let waitSec = 4;
  rPhase = "WAIT";
  rCurX = 1.00;
  const rx = document.getElementById("rocketX");
  const rState = document.getElementById("rState");
  const ship = document.getElementById("rocketShip");
  rx.classList.remove("crashed");
  ship.style.transform = "translate(0, 0)";
  updateRocketBtnUI();

  const countIv = setInterval(() => {
    rState.style.color = "#ffd700";
    rState.innerText = `TAKEOFF IN ${waitSec}s...`;
    rx.innerText = "1.00x";
    waitSec--;
    if (waitSec < 0) {
      clearInterval(countIv);
      rPhase = "FLYING";
      activeBet = queuedBet;
      queuedBet = 0;
      cashedOutThisRound = false;
      rCrashPoint = generateNaturalCrashPoint(activeBet > 0);
      rState.style.color = "#00e676";
      rState.innerText = "FLIGHT IN PROGRESS...";
      updateRocketBtnUI();

      const flyIv = setInterval(() => {
        if (rCurX >= rCrashPoint) {
          clearInterval(flyIv);
          rPhase = "CRASHED";
          const finalStr = rCurX.toFixed(2) + "x";
          rx.innerText = finalStr;
          rx.classList.add("crashed");
          rState.style.color = "#ff1e42";
          rState.innerText = "💥 FLEW AWAY / CRASHED!";

          recentCrashes.unshift(finalStr);
          if (recentCrashes.length > 6) recentCrashes.pop();
          renderCrashHistory();
          pushAutoChat(`<span style="color:#ff1e42;font-weight:900;">💥 Rocket crashed at ${finalStr}!</span>`);

          if (activeBet > 0 && !cashedOutThisRound) {
            consecutiveWins = 0;
            earlyCashoutStreak = 0;
            document.getElementById("rocketMsg").innerHTML = `💥 <span style="color:#ff2e63">Crashed at ${finalStr}! Lost ${activeBet} Pts</span>`;
            logGameHist(`- [Rocket] Bet ${activeBet} -> Crashed ${finalStr} (-${activeBet} Pts) | Bal: ${bal}`);
            beep(150, 0.25, "sawtooth");
          }
          activeBet = 0;
          clickBlastTrap = false;
          updateRocketBtnUI();
          setTimeout(startLiveRocketLoop, 2500);
          return;
        }

        const step = rCurX < 2 ? 0.03 : (rCurX < 5 ? 0.07 : 0.16);
        rCurX = Math.round((rCurX + step) * 100) / 100;
        rx.innerText = rCurX.toFixed(2) + "x";
        const move = Math.min(185, (rCurX - 1) * 42);
        ship.style.transform = `translate(${move}px, -${move * 0.62}px)`;

        if (activeBet > 0 && !cashedOutThisRound && autoCashTarget >= 1.1 && rCurX >= autoCashTarget && rCurX < rCrashPoint) {
          cashedOutThisRound = true;
          consecutiveWins++;
          consecutiveLosses = 0;
          if (autoCashTarget < 1.55) earlyCashoutStreak++;
          else earlyCashoutStreak = 0;

          const payout = Math.round(activeBet * autoCashTarget * 100) / 100;
          updateBal(bal + payout, true);
          netProfit += payout;
          document.getElementById("rocketMsg").innerHTML = `🎯 <span style="color:#00e676">AUTO CASHED OUT AT ${autoCashTarget}x! (+${payout} Pts)</span>`;
          logGameHist(`- [Rocket] Bet ${activeBet} -> Auto ${autoCashTarget}x (+${payout} Pts) | Bal: ${bal}`);
          beep(920, 0.25);
        }

        updateRocketBtnUI();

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
            consecutiveWins = 0;
            earlyCashoutStreak = 0;
            document.getElementById("rocketMsg").innerHTML = `💥 <span style="color:#ff2e63">Crashed at ${finalStr}! Lost ${activeBet} Pts</span>`;
            logGameHist(`- [Rocket] Bet ${activeBet} -> Crashed ${finalStr} (-${activeBet} Pts) | Bal: ${bal}`);
            beep(150, 0.25, "sawtooth");
          }
          activeBet = 0;
          clickBlastTrap = false;
          updateRocketBtnUI();
          setTimeout(startLiveRocketLoop, 2500);
        }
      }, 90);
    }
  }, 900);
}
startLiveRocketLoop();

/* 3. 3D SPINNING COIN FLIP (WITH STREAK-BREAKER) */
function flipCoin(choice) {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const b1 = document.getElementById("btnHeads");
  const b2 = document.getElementById("btnTails");
  const coin = document.getElementById("coin3D");
  b1.disabled = true; b2.disabled = true;

  if (choice === lastCoinChoice) sameCoinStreak++;
  else { lastCoinChoice = choice; sameCoinStreak = 1; }

  updateBal(bal - bet, true);
  netProfit -= bet;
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

      // Strategy 10: Coin Flip Same-Side Streak Breaker
      let won = rollOutcome("coin", 1.8, bet);
      if (won && sameCoinStreak >= 3 && Math.random() < 0.85) {
        won = false;
        consecutiveWins = 0;
        consecutiveLosses++;
      }

      const landed = won ? choice : (choice === "HEADS" ? "TAILS" : "HEADS");
      document.getElementById("coinIcon").innerText = landed === "HEADS" ? "👑" : "🦅";
      document.getElementById("coinText").innerText = landed;

      if (won) {
        consecutiveWins++;
        const payout = Math.round(bet * 1.8 * 100) / 100;
        updateBal(bal + payout, true);
        netProfit += payout;
        document.getElementById("coinMsg").innerHTML = `🎉 <span style="color:#00e676">IT'S ${landed}! WON +${payout} Pts</span>`;
        logGameHist(`- [Coin ${choice}] Bet ${bet} -> Won +${payout} Pts | Bal: ${bal}`);
        beep(880, 0.25);
      } else {
        consecutiveWins = 0;
        document.getElementById("coinMsg").innerHTML = `💥 <span style="color:#ff1e42">IT'S ${landed}! LOST -${bet} Pts</span>`;
        logGameHist(`- [Coin ${choice}] Bet ${bet} -> Lost -${bet} Pts | Bal: ${bal}`);
        beep(150, 0.22, "sawtooth");
      }
      b1.disabled = false; b2.disabled = false;
    }
  }, 85);
}

function syncAndClose() {
  pushBalanceToFirebase(bal);
  if (tg && uid !== "0" && tok) {
    tg.sendData(`LVSYNC|${uid}|${bal}|${tok}`);
  } else {
    alert("Updated Balance: " + bal + " Pts");
  }
}
