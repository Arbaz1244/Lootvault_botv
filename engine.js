const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { tg.expand(); tg.ready(); }

const FB_URL = "https://lootvault-79bad-default-rtdb.firebaseio.com";
const params = new URLSearchParams(window.location.search);
const uid = params.get("uid") || "0";
const tok = params.get("tok") || "";
const urlBal = parseFloat(params.get("bal") || "0");

let bal = urlBal;
let bet = 1;
let netProfit = 0;
let totalPlays = 0;

// Load Live Balance from Firebase immediately on open
async function initLiveBalance() {
  if (uid === "0") return;
  try {
    const res = await fetch(`${FB_URL}/users/${uid}/bal.json`);
    const fbBal = await res.json();
    if (fbBal !== null && !isNaN(fbBal)) {
      bal = Math.max(0, Math.round(parseFloat(fbBal) * 100) / 100);
    } else {
      await fetch(`${FB_URL}/users/${uid}/bal.json`, {
        method: "PUT",
        body: JSON.stringify(bal)
      });
    }
    document.getElementById("balDisplay").innerText = bal;
  } catch (e) {
    document.getElementById("balDisplay").innerText = bal;
  }
}

// Instant Real-Time Sync + Transaction History Logger (No Save Button Needed)
async function syncLiveAction(newVal, logEntry) {
  bal = Math.max(0, Math.round(newVal * 100) / 100);
  document.getElementById("balDisplay").innerText = bal;
  if (uid === "0") return;

  try {
    await fetch(`${FB_URL}/users/${uid}/bal.json`, {
      method: "PUT",
      body: JSON.stringify(bal)
    });

    if (logEntry) {
      const hRes = await fetch(`${FB_URL}/users/${uid}/history.json`);
      const oldHist = (await hRes.json()) || "";
      const updatedHist = (`• ${logEntry} (Bal: ${bal})\n` + oldHist).trim().slice(0, 3500);
      await fetch(`${FB_URL}/users/${uid}/history.json`, {
        method: "PUT",
        body: JSON.stringify(updatedHist)
      });
    }
  } catch (e) {}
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
  ["betLbl1", "betLbl2", "betLbl3", "betLbl4"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = bet;
  });
}
document.getElementById("balDisplay").innerText = bal;
updateBetLabels();
initLiveBalance();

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

function rollOutcome(mult) {
  totalPlays++;
  const isAllIn = (bet >= bal - 0.01) && (bal > 4);
  let winRate = 43;
  if (isAllIn) winRate = 7;
  else if (bet > 4) winRate = 12;
  else if (netProfit >= 10 || totalPlays >= 16) winRate = 14;
  else if (mult >= 3) winRate = 24;
  return (Math.random() * 100) <= winRate;
}

/* 1. JILI FORTUNE GEMS */
const gemsPool = ["🦅", "💎", "🔴", "🟢", "🔵", "👑", "🍀"];
const multPool = ["1x", "1.5x", "1.8x", "2x", "3x", "5x", "10x", "15x"];

function playFortuneGems() {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const btn = document.getElementById("spinBtn");
  btn.disabled = true;

  const curBet = bet;
  syncLiveAction(bal - curBet, `🦅 Fortune Gems Bet: -${curBet} Pts`);
  netProfit -= curBet;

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
      const won = rollOutcome(chosenMult);

      if (won) {
        const sym = gemsPool[Math.floor(Math.random() * 4)];
        const lines = [[0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const winLine = lines[Math.floor(Math.random() * lines.length)];
        winLine.forEach(i => { cells[i].innerText = sym; cells[i].classList.add("win-glow"); });

        document.getElementById("mMid").innerText = chosenMult + "x";
        const payout = Math.round(curBet * chosenMult * 100) / 100;
        syncLiveAction(bal + payout, `🎉 Fortune Gems Win (${chosenMult}x): +${payout} Pts`);
        netProfit += payout;
        document.getElementById("fgMsg").innerHTML = `🎉 <span style="color:#00e676">WIN! ${sym}×3 × ${chosenMult}x = +${payout} Pts</span>`;
        beep(880, 0.25);
      } else {
        const nonMatch = ["🔴", "🟢", "🔵", "💎", "👑", "🍀", "🔴", "💎", "🟢"];
        cells.forEach((c, idx) => c.innerText = nonMatch[idx]);
        document.getElementById("mMid").innerText = multPool[Math.floor(Math.random() * multPool.length)];
        document.getElementById("fgMsg").innerHTML = `💥 <span style="color:#ff2e63">No Payline Match! -${curBet} Pts</span>`;
        beep(160, 0.2, "sawtooth");
      }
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
let autoCashTarget = 2.0;
let cashedOutThisRound = false;

function setAutoCash() {
  const v = parseFloat(document.getElementById("autoCashInp").value);
  if (!isNaN(v) && v >= 1.1) {
    autoCashTarget = Math.round(v * 100) / 100;
    beep(620, 0.08);
    document.getElementById("rocketMsg").innerText = `🎯 Auto-Cashout set at ${autoCashTarget}x`;
  }
}

function generateNaturalCrashPoint(hasBet) {
  const r = Math.random();
  if (hasBet && !rollOutcome(autoCashTarget)) {
    const maxCrash = Math.max(1.05, autoCashTarget - 0.06);
    return Math.round((1.03 + Math.random() * (maxCrash - 1.03)) * 100) / 100;
  }
  if (r < 0.24) return Math.round((1.03 + Math.random() * 0.45) * 100) / 100;
  if (r < 0.74) return Math.round((1.50 + Math.random() * 2.50) * 100) / 100;
  return Math.round((4.00 + Math.random() * 12.0) * 100) / 100;
}

function handleRocketBtn() {
  if (rPhase === "FLYING" && activeBet > 0 && !cashedOutThisRound) {
    cashedOutThisRound = true;
    const payout = Math.round(activeBet * rCurX * 100) / 100;
    syncLiveAction(bal + payout, `🚀 Rocket Crash Win (${rCurX.toFixed(2)}x): +${payout} Pts`);
    netProfit += payout;
    document.getElementById("rocketMsg").innerHTML = `🚀 <span style="color:#00e676">CASHED OUT AT ${rCurX.toFixed(2)}x! (+${payout} Pts)</span>`;
    beep(920, 0.25);
    updateRocketBtnUI();
    return;
  }
  if (queuedBet > 0) {
    syncLiveAction(bal + queuedBet, `↩️ Rocket Bet Refund: +${queuedBet} Pts`);
    netProfit += queuedBet;
    queuedBet = 0;
    document.getElementById("rocketMsg").innerText = "Bet cancelled & refunded.";
    updateRocketBtnUI();
    return;
  }
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  queuedBet = bet;
  syncLiveAction(bal - queuedBet, `🚀 Rocket Crash Bet: -${queuedBet} Pts`);
  netProfit -= queuedBet;
  beep(540, 0.08);
  document.getElementById("rocketMsg").innerText = `✅ ${queuedBet} Pts Bet Locked for Takeoff!`;
  updateRocketBtnUI();
}

function updateRocketBtnUI() {
  const btn = document.getElementById("rocketBtn");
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
        const step = rCurX < 2 ? 0.03 : (rCurX < 5 ? 0.07 : 0.18);
        rCurX = Math.round((rCurX + step) * 100) / 100;
        rx.innerText = rCurX.toFixed(2) + "x";
        const move = Math.min(185, (rCurX - 1) * 42);
        ship.style.transform = `translate(${move}px, -${move * 0.62}px)`;

        if (activeBet > 0 && !cashedOutThisRound && rCurX >= autoCashTarget) {
          cashedOutThisRound = true;
          const payout = Math.round(activeBet * autoCashTarget * 100) / 100;
          syncLiveAction(bal + payout, `🎯 Rocket Auto-Cashout (${autoCashTarget}x): +${payout} Pts`);
          netProfit += payout;
          document.getElementById("rocketMsg").innerHTML = `🎯 <span style="color:#00e676">AUTO CASHED OUT AT ${autoCashTarget}x! (+${payout} Pts)</span>`;
          beep(920, 0.25);
        }

        updateRocketBtnUI();

        if (rCurX >= rCrashPoint) {
          clearInterval(flyIv);
          rPhase = "CRASHED";
          rx.innerText = rCrashPoint.toFixed(2) + "x";
          rx.classList.add("crashed");
          rState.style.color = "#ff1e42";
          rState.innerText = "💥 FLEW AWAY / CRASHED!";
          if (activeBet > 0 && !cashedOutThisRound) {
            document.getElementById("rocketMsg").innerHTML = `💥 <span style="color:#ff1e42">Crashed at ${rCrashPoint.toFixed(2)}x! Lost ${activeBet} Pts</span>`;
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

/* 3. 3D ROYAL COIN FLIP */
function flipCoin(choice) {
  if (bal < bet || bet <= 0) { alert("Insufficient Points!"); return; }
  const b1 = document.getElementById("btnHeads");
  const b2 = document.getElementById("btnTails");
  const coin = document.getElementById("coin3D");
  b1.disabled = true; b2.disabled = true;

  const curBet = bet;
  syncLiveAction(bal - curBet, `🪙 Coin Flip (${choice}) Bet: -${curBet} Pts`);
  netProfit -= curBet;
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
      const won = rollOutcome(1.8);
      const landed = won ? choice : (choice === "HEADS" ? "TAILS" : "HEADS");
      document.getElementById("coinIcon").innerText = landed === "HEADS" ? "👑" : "🦅";
      document.getElementById("coinText").innerText = landed;

      if (won) {
        const payout = Math.round(curBet * 1.8 * 100) / 100;
        syncLiveAction(bal + payout, `🎉 Coin Flip Win (${landed}): +${payout} Pts`);
        netProfit += payout;
        document.getElementById("coinMsg").innerHTML = `🎉 <span style="color:#00e676">IT'S ${landed}! WON +${payout} Pts</span>`;
        beep(880, 0.25);
      } else {
        document.getElementById("coinMsg").innerHTML = `💥 <span style="color:#ff1e42">IT'S ${landed}! LOST -${curBet} Pts</span>`;
        beep(150, 0.25, "sawtooth");
      }
      b1.disabled = false; b2.disabled = false;
    }
  }, 85);
}

function syncAndClose() {
  if (tg) tg.close();
}
