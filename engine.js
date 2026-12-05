const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { tg.expand(); tg.ready(); }

const FB = "https://lootvault-79bad-default-rtdb.firebaseio.com";
const params = new URLSearchParams(window.location.search);
const uid = params.get("uid") || "0";
const tok = params.get("tok") || "";
const urlBal = params.get("bal");

// Default Normal Win Rates (%) — Admin /setwin command se live change honge
let cfgRates = {
  fg: 43,      // Fortune Gems base win %
  rocket: 44,  // Rocket Crash base win % (for ~2x target)
  coin: 42     // Coin Flip base win %
};

// Firebase se live win rates fetch karein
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

// Anti-X-Close Ledger
const sessionKey = `lv_sess_${uid}_${tok}`;
const savedSess = localStorage.getItem(sessionKey);
let bal = 0;

if (savedSess !== null) {
  bal = parseFloat(savedSess);
} else if (urlBal !== null) {
  bal = parseFloat(urlBal);
  localStorage.setItem(sessionKey, bal);
}

let bet = 1;
let netProfit = 0;
let totalPlays = 0;
let consecutiveLosses = 0;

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

function updateBal(newVal) {
  bal = Math.max(0, Math.round(newVal * 100) / 100);
  localStorage.setItem(sessionKey, bal);
  document.getElementById("balDisplay").innerText = bal;
}

function updateBetLabels() {
  ["betLbl1", "betLbl2", "betLbl3", "betLbl4"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = bet;
  });
}
updateBal(bal);
updateBetLabels();

function selectPreset(val, el) {
  bet = val;
  document.querySelectorAll(".bet-btn").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  document.getElementById("customBetInp").value = val;
  beep(520, 0.07);
  updateBetLabels();
}

function applyCustomBet() {
  const v = parseFloat(document.getElementById("customBetInp").value);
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
  document.getElementById("view-fg").style.display = tab === "fg" ? "block" : "none";
  document.getElementById("view-rocket").style.display = tab === "rocket" ? "block" : "none";
  document.getElementById("view-coin").style.display = tab === "coin" ? "block" : "none";
  beep(450, 0.06);
}

// Smart House-Edge & Target Multiplier Risk Engine
function rollOutcome(gameType, mult) {
  totalPlays++;
  const isAllIn = (bet >= bal - 0.01) && (bal > 4);
  let baseRate = cfgRates[gameType] !== undefined ? cfgRates[gameType] : 42;

  // Target Multiplier Scaling (Rocket / High Multipliers)
  if (gameType === "rocket") {
    if (mult <= 1.5) baseRate = Math.min(62, baseRate + 14);
    else if (mult <= 2.2) baseRate = baseRate; // ~44%
    else if (mult <= 3.5) baseRate = Math.round(baseRate * 0.62); // ~27%
    else if (mult <= 5.5) baseRate = Math.round(baseRate * 0.45); // ~20% (4.78x zone)
    else if (mult <= 8.0) baseRate = Math.round(baseRate * 0.28); // ~12%
    else baseRate = Math.max(8, Math.round(baseRate * 0.22)); // ~9-10% (9.67x / 10x zone)
  } else if (mult >= 3) {
    baseRate = Math.round(baseRate * 0.55);
  }

  let winRate = baseRate;

  // Anti-Trust Pity Boost: Agar user lagatar 4 baar haar gaya (chhoti bet par), toh 1 realistic win do taaki fake na lage
  if (consecutiveLosses >= 4 && bet <= 3 && mult <= 2.5 && !isAllIn) {
    winRate = Math.max(winRate, 68);
  }

  // Risk Controls (High Bets / Profit Cap / All-In)
  if (isAllIn) {
    winRate = Math.min(7, winRate);
  } else if (bet > 4) {
    winRate = Math.min(12, winRate);
  } else if (netProfit >= 12 || totalPlays >= 18) {
    winRate = Math.min(15, winRate);
  }

  const won = (Math.random() * 100) <= winRate;
  if (won) consecutiveLosses = 0;
  else consecutiveLosses++;

  return won;
}

/* 1. JILI FORTUNE GEMS */
const gemsPool = ["🦅", "💎", "🔴", "🟢", "🔵", "👑", "🍀"];
const multPool = ["1x", "1.5x", "1.8x", "2x", "3x", "5x", "10x", "15x"];

function playFortuneGems() {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const btn = document.getElementById("spinBtn");
  btn.disabled = true;

  updateBal(bal - bet);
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

      const winMults = [1.5, 1.8, 2.0, 3.0, 5.0];
      const chosenMult = winMults[Math.floor(Math.random() * winMults.length)];
      const won = rollOutcome("fg", chosenMult);

      if (won) {
        const sym = gemsPool[Math.floor(Math.random() * 4)];
        const lines = [[0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const winLine = lines[Math.floor(Math.random() * lines.length)];
        winLine.forEach(i => { cells[i].innerText = sym; cells[i].classList.add("win-glow"); });

        document.getElementById("mMid").innerText = chosenMult + "x";
        const payout = Math.round(bet * chosenMult * 100) / 100;
        updateBal(bal + payout);
        netProfit += payout;
        document.getElementById("fgMsg").innerHTML = `🎉 <span style="color:#00e676">WIN! ${sym}×3 × ${chosenMult}x = +${payout} Pts</span>`;
        beep(880, 0.25);
      } else {
        const nonMatch = ["🔴", "🟢", "🔵", "💎", "👑", "🍀", "🔴", "💎", "🟢"];
        cells.forEach((c, idx) => c.innerText = nonMatch[idx]);
        document.getElementById("mMid").innerText = multPool[Math.floor(Math.random() * multPool.length)];
        document.getElementById("fgMsg").innerHTML = `💥 <span style="color:#ff2e63">No Payline Match! -${bet} Pts</span>`;
        beep(160, 0.2, "sawtooth");
      }
      btn.disabled = false;
    }
  }, 75);
}

/* 2. CONTINUOUS LIVE ROCKET CRASH + AUTO CHAT & RISK CONTROL */
let rPhase = "WAIT";
let rCurX = 1.00;
let rCrashPoint = 2.00;
let activeBet = 0;
let queuedBet = 0;
let autoCashTarget = 2.0;
let cashedOutThisRound = false;
let recentCrashes = ["2.41x", "1.34x", "4.78x", "1.82x", "9.67x"];

// Auto-Inject Realistic Crash History Bar + Live Auto Chat Box inside Rocket View
function initRocketSocialUI() {
  const rView = document.getElementById("view-rocket");
  if (!rView || document.getElementById("lvAutoChatBox")) return;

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
  "2x auto cashout safe rehta hai bro",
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
  const v = parseFloat(document.getElementById("autoCashInp").value);
  if (!isNaN(v) && v >= 1.1) {
    autoCashTarget = Math.round(v * 100) / 100;
    beep(620, 0.08);
    document.getElementById("rocketMsg").innerText = `🎯 Auto-Cashout set at ${autoCashTarget}x`;
  }
}

// Realistic Crash Generator (Same organic curve whether bet is placed or not!)
function generateNaturalCrashPoint(hasBet) {
  const organicPool = [
    1.12, 1.24, 1.34, 1.48, 1.67, 1.89, 2.14, 2.45,
    2.87, 3.32, 3.91, 4.78, 5.64, 7.12, 9.67, 12.45
  ];

  if (!hasBet) {
    // Free observation round: Realistic mix of low, medium (4.78x), and high (9.67x)
    const r = Math.random();
    if (r < 0.36) return Math.round((1.08 + Math.random() * 0.75) * 100) / 100; // 1.08x - 1.83x
    if (r < 0.72) return Math.round((1.85 + Math.random() * 2.95) * 100) / 100; // 1.85x - 4.80x (includes 4.78x)
    if (r < 0.92) return Math.round((4.80 + Math.random() * 5.00) * 100) / 100; // 4.80x - 9.80x (includes 9.67x)
    return Math.round((10.0 + Math.random() * 6.5) * 100) / 100;
  }

  // Active Bet Round: Controlled by rollOutcome("rocket", autoCashTarget)
  const won = rollOutcome("rocket", autoCashTarget);
  if (!won) {
    // Natural-looking crash below target (not always 0.01x below, looks completely organic)
    if (autoCashTarget <= 1.5) {
      return Math.round((1.04 + Math.random() * (autoCashTarget - 1.06)) * 100) / 100;
    }
    const r = Math.random();
    if (r < 0.45) {
      // Early natural crash (1.10x - 1.65x)
      return Math.round((1.10 + Math.random() * Math.min(0.55, autoCashTarget - 1.15)) * 100) / 100;
    } else {
      // Near-miss crash (e.g. 4.78x when aiming 5x, or 1.84x when aiming 2x)
      const lowBound = Math.max(1.25, autoCashTarget * 0.65);
      const highBound = Math.max(lowBound + 0.05, autoCashTarget - 0.05);
      return Math.round((lowBound + Math.random() * (highBound - lowBound)) * 100) / 100;
    }
  } else {
    // User wins! Rocket flies past autoCashTarget to a realistic peak (e.g. 4.78x or 9.67x)
    const bonus = Math.random() < 0.7 ? (0.18 + Math.random() * 1.45) : (1.5 + Math.random() * 4.5);
    return Math.round((autoCashTarget + bonus) * 100) / 100;
  }
}

function handleRocketBtn() {
  if (rPhase === "FLYING" && activeBet > 0 && !cashedOutThisRound) {
    cashedOutThisRound = true;
    const payout = Math.round(activeBet * rCurX * 100) / 100;
    updateBal(bal + payout);
    netProfit += payout;
    document.getElementById("rocketMsg").innerHTML = `🚀 <span style="color:#00e676">CASHED OUT AT ${rCurX.toFixed(2)}x! (+${payout} Pts)</span>`;
    beep(920, 0.25);
    updateRocketBtnUI();
    return;
  }
  if (queuedBet > 0) {
    updateBal(bal + queuedBet);
    netProfit += queuedBet;
    queuedBet = 0;
    document.getElementById("rocketMsg").innerText = "Bet cancelled & refunded.";
    updateRocketBtnUI();
    return;
  }
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  updateBal(bal - bet);
  netProfit -= bet;
  queuedBet = bet;
  beep(540, 0.08);
  document.getElementById("rocketMsg").innerText = `✅ ${queuedBet} Pts Bet Locked for Takeoff!`;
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
        const step = rCurX < 2 ? 0.03 : (rCurX < 5 ? 0.07 : 0.16);
        rCurX = Math.round((rCurX + step) * 100) / 100;
        rx.innerText = rCurX.toFixed(2) + "x";
        const move = Math.min(185, (rCurX - 1) * 42);
        ship.style.transform = `translate(${move}px, -${move * 0.62}px)`;

        if (activeBet > 0 && !cashedOutThisRound && rCurX >= autoCashTarget) {
          cashedOutThisRound = true;
          const payout = Math.round(activeBet * autoCashTarget * 100) / 100;
          updateBal(bal + payout);
          netProfit += payout;
          document.getElementById("rocketMsg").innerHTML = `🎯 <span style="color:#00e676">AUTO CASHED OUT AT ${autoCashTarget}x! (+${payout} Pts)</span>`;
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
            document.getElementById("rocketMsg").innerHTML = `💥 <span style="color:#ff2e63">Crashed at ${finalStr}! Lost ${activeBet} Pts</span>`;
            beep(150, 0.25, "sawtooth");
          }
          activeBet = 0;
          updateRocketBtnUI();
          setTimeout(startLiveRocketLoop, 2500);
        }
      }, 90);
    }
  }, 900);
}
startLiveRocketLoop();

/* 3. 3D SPINNING COIN FLIP */
function flipCoin(choice) {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const b1 = document.getElementById("btnHeads");
  const b2 = document.getElementById("btnTails");
  const coin = document.getElementById("coin3D");
  b1.disabled = true; b2.disabled = true;

  updateBal(bal - bet);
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
      const won = rollOutcome("coin", 1.8);
      const landed = won ? choice : (choice === "HEADS" ? "TAILS" : "HEADS");
      document.getElementById("coinIcon").innerText = landed === "HEADS" ? "👑" : "🦅";
      document.getElementById("coinText").innerText = landed;

      if (won) {
        const payout = Math.round(bet * 1.8 * 100) / 100;
        updateBal(bal + payout);
        netProfit += payout;
        document.getElementById("coinMsg").innerHTML = `🎉 <span style="color:#00e676">IT'S ${landed}! WON +${payout} Pts</span>`;
        beep(880, 0.25);
      } else {
        document.getElementById("coinMsg").innerHTML = `💥 <span style="color:#ff1e42">IT'S ${landed}! LOST -${bet} Pts</span>`;
        beep(150, 0.22, "sawtooth");
      }
      b1.disabled = false; b2.disabled = false;
    }
  }, 85);
}

function syncAndClose() {
  localStorage.removeItem(sessionKey);
  if (tg && uid !== "0" && tok) {
    tg.sendData(`LVSYNC|${uid}|${bal}|${tok}`);
  } else {
    alert("Updated Balance: " + bal + " Pts");
  }
}
