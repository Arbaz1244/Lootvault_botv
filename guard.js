/* ============================================================
   LOOT VAULT VIP — 15-LAYER ANTI-CHEAT & MULTI-TAB SHIELD (guard.js)
   ============================================================ */
const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  try {
    tg.expand();
    tg.ready();
  } catch (e) {}
}

const FB = "https://lootvault-79bad-default-rtdb.firebaseio.com";
const params = new URLSearchParams(window.location.search);
const uid = (params.get("uid") || "0").trim();
const tok = (params.get("tok") || "").trim();
const urlBal = params.get("bal");

const TAB_ID = "TAB_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
const TAB_KEY = "lv_active_tab_" + uid;
const LOCK_KEY = "lv_sec_lock_" + uid;

let securityLocked = false;
let isBetInFlight = false;
let cloudReady = false;
let bc = null;

// ============================================================
// GLOBAL SECURITY LOCK SCREEN & CHEAT ALERT LOGGER
// ============================================================
function lockGameForever(reason) {
  if (securityLocked) return;
  securityLocked = true;

  try {
    sessionStorage.setItem(LOCK_KEY, reason);
  } catch (e) {}

  if (uid !== "0") {
    fetch(`${FB}/users/${uid}/cheat_alerts.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(`${new Date().toISOString()} | ${reason}`)
    }).catch(() => {});
  }

  const renderLockScreen = () => {
    if (!document.body) return;
    document.body.innerHTML = `
      <div style="min-height:100vh;background:#0d0208;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:sans-serif;box-sizing:border-box;">
        <div style="font-size:58px;margin-bottom:12px;">🚫</div>
        <h2 style="color:#ff2e63;margin:0 0 10px 0;font-size:20px;letter-spacing:0.5px;">SECURITY VIOLATION DETECTED</h2>
        <p style="color:#ffd700;font-weight:bold;margin:0 0 12px 0;font-size:14px;">${reason}</p>
        <p style="color:#ccc;font-size:13px;max-width:340px;line-height:1.55;margin:0;">
          Ek hi account ko ek saath multiple tabs, split-screen ya alag browsers mein kholna strictly mana hai.
          Is session ko block kar diya gaya hai. Kripya sabhi tabs band karke bot se dobara kholein.
        </p>
      </div>
    `;
  };

  if (document.body) {
    renderLockScreen();
  } else {
    window.addEventListener("DOMContentLoaded", renderLockScreen);
  }
}

// CHECK 1 & 2: URL UID & Cryptographic Token Integrity Check
(function verifyUrlToken() {
  if (uid === "0" || !/^\d+$/.test(uid)) {
    lockGameForever("Check #1 Failed: Invalid User Session (UID Mismatch)");
    return;
  }
  try {
    const expectedTok = String((BigInt(uid) * 7919n + 4201n) % 999983n);
    if (tok !== expectedTok) {
      lockGameForever("Check #2 Failed: Tampered Session Token Detected");
    }
  } catch (e) {
    const expectedNum = String((Number(uid) * 7919 + 4201) % 999983);
    if (tok !== expectedNum) {
      lockGameForever("Check #2 Failed: Tampered Session Token Detected");
    }
  }
})();

// CHECK 3 & 4: Same-Browser BroadcastChannel Multi-Tab Detector
try {
  if ("BroadcastChannel" in window) {
    bc = new BroadcastChannel("lv_arcade_guard_" + uid);
    bc.postMessage({ type: "NEW_TAB_OPENED", tabId: TAB_ID });
    bc.onmessage = (ev) => {
      if (ev.data && ev.data.tabId && ev.data.tabId !== TAB_ID) {
        if (ev.data.type === "NEW_TAB_OPENED") {
          bc.postMessage({ type: "TAB_ALREADY_ACTIVE", tabId: TAB_ID });
          lockGameForever("Check #3 Failed: Multiple Tabs Opened in Same Browser!");
        } else if (ev.data.type === "TAB_ALREADY_ACTIVE") {
          lockGameForever("Check #4 Failed: Game Already Active in Another Tab!");
        }
      }
    };
  }
} catch (e) {}

// CHECK 5 & 6: LocalStorage Tab Lock + Real-Time Storage Conflict Listener
try {
  localStorage.setItem(TAB_KEY, TAB_ID);
  window.addEventListener("storage", (e) => {
    if (e.key === TAB_KEY && e.newValue && e.newValue !== TAB_ID) {
      lockGameForever("Check #5 Failed: Duplicate Tab Storage Conflict!");
    }
  });
} catch (e) {}

// CHECK 7: Firebase Cross-Device / Split-Browser Active Session Claim
function claimCloudTabSession() {
  if (uid === "0" || securityLocked) return;
  fetch(`${FB}/users/${uid}/active_tab.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(TAB_ID)
  }).catch(() => {});
}
claimCloudTabSession();

// CHECK 8 & 9: Continuous 2-Second Live Heartbeat Monitor
setInterval(() => {
  if (securityLocked || uid === "0") return;

  try {
    if (localStorage.getItem(TAB_KEY) !== TAB_ID) {
      lockGameForever("Check #8 Failed: Local Tab Hijack Detected!");
      return;
    }
  } catch (e) {}

  fetch(`${FB}/users/${uid}/active_tab.json`)
    .then(r => r.json())
    .then(cloudTab => {
      if (cloudTab && cloudTab !== TAB_ID) {
        lockGameForever("Check #9 Failed: Account Opened in Another Browser / Device!");
      }
    })
    .catch(() => {});
}, 2000);

// CHECK 10: Tab Switch / Split-Screen Focus Return Re-Verification
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !securityLocked && uid !== "0") {
    try {
      if (localStorage.getItem(TAB_KEY) !== TAB_ID) {
        lockGameForever("Check #10 Failed: Tab Session Replaced While Hidden!");
        return;
      }
    } catch (e) {}

    if (typeof syncFreshCloudBalance === "function") {
      syncFreshCloudBalance();
    }
  }
});

// CHECK 11: Window Focus Re-Verification
window.addEventListener("focus", () => {
  if (!securityLocked && uid !== "0") {
    try {
      if (localStorage.getItem(TAB_KEY) !== TAB_ID) {
        lockGameForever("Check #11 Failed: Concurrent Window Detected!");
        return;
      }
    } catch (e) {}

    if (typeof syncFreshCloudBalance === "function") {
      syncFreshCloudBalance();
    }
  }
});

// CHECK 12–15: Pre-Bet Atomic Cloud + Multi-Tab Gatekeeper
async function verifyBeforeBet(wager) {
  if (securityLocked) return false;
  if (isBetInFlight) return false;

  if (!cloudReady) {
    alert("⏳ Wallet syncing with server, please wait 1 second...");
    return false;
  }

  if (isNaN(wager) || !isFinite(wager) || wager < 0.5) {
    alert("Minimum bet 0.5 Points!");
    return false;
  }

  // Check #12: Local Storage Multi-Tab Check
  try {
    if (localStorage.getItem(TAB_KEY) !== TAB_ID) {
      lockGameForever("Check #12 Failed: Multi-Tab Bet Blocked!");
      return false;
    }
  } catch (e) {}

  // Check #13, #14 & #15: Live Cloud Active Tab + Real-Time Balance Verification
  try {
    const [tabRes, balRes] = await Promise.all([
      fetch(`${FB}/users/${uid}/active_tab.json`).then(r => r.json()),
      fetch(`${FB}/users/${uid}/bal.json`).then(r => r.json())
    ]);

    if (tabRes && tabRes !== TAB_ID) {
      lockGameForever("Check #13 Failed: Concurrent Tab/Device Bet Blocked!");
      return false;
    }

    if (balRes !== null && !isNaN(parseFloat(balRes))) {
      const liveCloudBal = Math.max(0, Math.round(parseFloat(balRes) * 100) / 100);
      if (typeof updateBal === "function" && liveCloudBal < bal) {
        updateBal(liveCloudBal, false);
      }
      if (liveCloudBal < wager) {
        if (typeof updateBal === "function") updateBal(liveCloudBal, false);
        alert("Insufficient Points! Balance updated from server.");
        return false;
      }
    }
  } catch (e) {
    if (typeof bal !== "undefined" && bal < wager) {
      alert("Insufficient Points!");
      return false;
    }
  }

  return true;
}
