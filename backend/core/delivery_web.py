"""
ShopX Delivery Partner Modern Premium Portal (/delivery/)
Matches the locked Royal Blue (#0B2A8F -> #1565FF) + Gold (#FACC15) + Crisp White 8-screen design:
  1. Branded Login & Create Delivery/Staff ID (strictly blocks ADMIN signup)
  2. Home Dashboard (Namaste greeting, Online toggle, Today's Earnings card, 3 KPI cards, Progress bar, Recent)
  3. New Delivery Request (Seller Pickup + Customer Address + Distance + Earnings + Reject/Accept)
  4. Gate 1: Seller Pickup Pending (4-Digit Pickup OTP + QR Verify -> Package Handed Over)
  5. Gate 2: Out for Delivery (Live GPS + Maps + Call + COD Cash Confirm + Customer 4-Digit Delivery OTP + 8 Problems)
  6. My Earnings (Weekly Bar Chart + Pending COD Settlement + Motivational Banner)
  7. Order History (All / Delivered / Cancelled / Failed)
  8. Partner Profile + Bottom 5-Item Nav Bar with Floating Center QR Button
"""
from django.http import HttpResponse


DELIVERY_PORTAL_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>ShopX Delivery Partner</title>
<style>
  :root {
    --navy: #0B257A;
    --blue: #1565FF;
    --blue2: #2563EB;
    --gold: #FACC15;
    --bg: #EEF4FF;
    --card: #FFFFFF;
    --txt: #0F172A;
    --mut: #64748B;
    --ok: #16A34A;
    --err: #EF4444;
    --warn: #D97706;
  }
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  body { margin: 0; background: var(--bg); color: var(--txt); padding-bottom: 86px; }
  .shell { max-width: 480px; margin: 0 auto; min-height: 100vh; position: relative; }
  @media (min-width: 820px) { .shell { max-width: 540px; box-shadow: 0 20px 60px rgba(11,37,122,0.14); background: var(--bg); } }

  /* Login Hero */
  .login-hero {
    min-height: 100vh;
    background: linear-gradient(170deg, #061A5C 0%, #0E34A0 48%, #1565FF 100%);
    color: #fff;
    padding: 28px 20px 36px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .brand-center { text-align: center; margin-top: 12px; }
  .brand-center img { width: 156px; height: 54px; object-fit: contain; background: #fff; border-radius: 16px; padding: 6px 14px; box-shadow: 0 10px 26px rgba(0,0,0,0.22); }
  .brand-sub { font-size: 13px; color: #DBEAFE; font-weight: 700; margin-top: 8px; letter-spacing: 0.4px; }
  .login-card {
    background: rgba(255,255,255,0.98);
    color: var(--txt);
    border-radius: 24px;
    padding: 20px;
    box-shadow: 0 18px 40px rgba(0,0,0,0.25);
    margin-top: 20px;
  }
  .seg { display: flex; background: #EFF6FF; padding: 4px; border-radius: 14px; margin-bottom: 14px; }
  .seg button { flex: 1; border: none; background: transparent; padding: 10px; border-radius: 11px; font-weight: 800; color: #1E3A8A; cursor: pointer; font-size: 13px; }
  .seg button.active { background: var(--blue); color: #fff; box-shadow: 0 4px 10px rgba(21,101,255,0.25); }
  .inp { width: 100%; padding: 12px 14px; border-radius: 13px; border: 1.5px solid #DBEAFE; font-size: 14px; margin-bottom: 10px; outline: none; background: #F8FAFF; }
  .inp:focus { border-color: var(--blue); background: #fff; }
  .btn-gold { width: 100%; background: var(--gold); color: #0F172A; border: none; padding: 14px; border-radius: 14px; font-weight: 900; font-size: 15px; cursor: pointer; box-shadow: 0 8px 18px rgba(250,204,21,0.35); }
  .btn-blue { width: 100%; background: linear-gradient(135deg, #1565FF, #0E3FB8); color: #fff; border: none; padding: 13px; border-radius: 14px; font-weight: 800; font-size: 14px; cursor: pointer; }
  .btn-red { width: 100%; background: #EF4444; color: #fff; border: none; padding: 13px; border-radius: 14px; font-weight: 800; font-size: 14px; cursor: pointer; }
  .btn-green { width: 100%; background: #16A34A; color: #fff; border: none; padding: 13px; border-radius: 14px; font-weight: 800; font-size: 14px; cursor: pointer; }
  .btn-soft { background: #EFF6FF; color: #1565FF; border: 1px solid #BFDBFE; padding: 9px 12px; border-radius: 11px; font-weight: 800; font-size: 12px; text-decoration: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }

  /* Top App Bar */
  .topbar {
    background: linear-gradient(145deg, #09206D 0%, #1565FF 100%);
    color: #fff;
    padding: 16px 16px 56px;
    border-bottom-left-radius: 28px;
    border-bottom-right-radius: 28px;
  }
  .top-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .avatar { width: 42px; height: 42px; border-radius: 50%; background: var(--gold); color: #0F172A; font-weight: 900; display: flex; align-items: center; justify-content: center; font-size: 17px; border: 2px solid #fff; }
  .online-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 99px; font-size: 12px; font-weight: 800; cursor: pointer; border: none; }
  .online-pill.on { background: #22C55E; color: #fff; }
  .online-pill.off { background: #475569; color: #E2E8F0; }

  .content { padding: 0 14px; margin-top: -42px; }
  .earn-hero {
    background: linear-gradient(135deg, #0E34A0 0%, #1D4ED8 60%, #2563EB 100%);
    color: #fff;
    border-radius: 22px;
    padding: 18px 20px;
    box-shadow: 0 14px 28px rgba(21,101,255,0.28);
    border: 1px solid rgba(255,255,255,0.22);
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .earn-amt { font-size: 32px; font-weight: 900; letter-spacing: -0.5px; margin: 4px 0; }
  .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px; }
  .kpi-card { background: var(--card); border-radius: 18px; padding: 14px 10px; text-align: center; box-shadow: 0 6px 18px rgba(15,23,42,0.06); }
  .kpi-num { font-size: 22px; font-weight: 900; color: var(--txt); margin-top: 6px; }
  .kpi-lbl { font-size: 11px; color: var(--mut); font-weight: 700; margin-top: 2px; }

  .card { background: var(--card); border-radius: 20px; padding: 16px; margin-top: 14px; box-shadow: 0 8px 22px rgba(15,23,42,0.06); }
  .prog-track { height: 10px; border-radius: 99px; background: #E2E8F0; overflow: hidden; margin-top: 10px; }
  .prog-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, #1565FF, #22C55E); }

  .pill-gold { display: inline-block; background: var(--gold); color: #0F172A; font-weight: 900; font-size: 11px; padding: 5px 12px; border-radius: 99px; }
  .pill-blue { display: inline-block; background: #DBEAFE; color: #1D4ED8; font-weight: 900; font-size: 11px; padding: 5px 11px; border-radius: 99px; }
  .pill-ok { display: inline-block; background: #DCFCE7; color: #15803D; font-weight: 900; font-size: 11px; padding: 5px 11px; border-radius: 99px; }

  .stop-box { background: #F8FAFF; border: 1px solid #DBEAFE; border-radius: 15px; padding: 12px; margin-top: 10px; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
  .otp-box { width: 100%; padding: 13px; border-radius: 13px; border: 2px solid #93C5FD; font-size: 20px; font-weight: 900; text-align: center; letter-spacing: 8px; margin: 8px 0; outline: none; }
  .otp-box:focus { border-color: var(--blue); }

  /* Bar Chart */
  .bars { display: flex; align-items: flex-end; justify-content: space-between; height: 120px; gap: 8px; padding-top: 12px; }
  .bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .bar-stick { width: 100%; max-width: 28px; border-radius: 8px 8px 4px 4px; background: linear-gradient(180deg, #1565FF, #93C5FD); }
  .bar-lbl { font-size: 11px; font-weight: 700; color: var(--mut); }

  /* Bottom Nav */
  .bnav {
    position: fixed;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 100%;
    max-width: 540px;
    background: #fff;
    border-top: 1px solid #E2E8F0;
    display: flex;
    align-items: center;
    justify-content: space-around;
    padding: 8px 6px 12px;
    z-index: 99;
    box-shadow: 0 -6px 24px rgba(15,23,42,0.08);
  }
  .bnav button { border: none; background: transparent; color: var(--mut); font-size: 11px; font-weight: 800; display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer; padding: 4px 10px; }
  .bnav button.active { color: var(--blue); }
  .qr-fab {
    width: 54px; height: 54px; border-radius: 50%;
    background: linear-gradient(135deg, #1565FF, #0B257A);
    color: #fff !important;
    margin-top: -28px;
    border: 4px solid #fff !important;
    box-shadow: 0 8px 20px rgba(21,101,255,0.42);
    justify-content: center;
  }
  .hidden { display: none !important; }
  .err-msg { color: #DC2626; font-size: 12.5px; font-weight: 700; margin-bottom: 8px; }
</style>
</head>
<body>
<div class="shell">
  <!-- SCREEN 1: BRANDED LOGIN & SIGNUP -->
  <div id="authScreen" class="login-hero">
    <div>
      <div class="brand-center">
        <img src="/static/core/shopx_logo.png" alt="ShopX" onerror="this.style.display='none'" />
        <div style="font-size:24px;font-weight:900;margin-top:8px">ShopX <span style="color:var(--gold)">Delivery Partner</span></div>
        <div class="brand-sub">Deliver Happiness across Motihari &amp; Bijulpur</div>
      </div>

      <div class="login-card">
        <div class="seg">
          <button id="mLogin" class="active" onclick="setAuthMode('login')">Partner Login</button>
          <button id="mSignup" onclick="setAuthMode('signup')">Create Partner ID</button>
        </div>
        <div id="authErr" class="err-msg hidden"></div>

        <div id="signupFields" class="hidden">
          <input id="suName" class="inp" placeholder="Full Name (e.g. Rahul Kumar)" />
          <input id="suPhone" class="inp" placeholder="Mobile Number (10 digits)" />
          <input id="suBlock" class="inp" placeholder="Area / Block (e.g. Motihari / Bijulpur)" />
        </div>
        <input id="authUser" autocomplete="off" class="inp" type="email" autocomplete="email" placeholder="Gmail Address (e.g. partner@gmail.com)" />
        <input id="authPass" autocomplete="new-password" class="inp" type="password" placeholder="Password" />
        <button id="authBtn" class="btn-gold" onclick="submitAuth()">Login as Delivery Partner &#8594;</button>
        <div style="text-align:center;margin-top:12px;font-size:12px;color:var(--mut)">
          ShopX Super Admin? <a href="/admin-portal/" style="color:var(--blue);font-weight:800;text-decoration:none">Open Admin Login &#8594;</a>
        </div>
      </div>
    </div>
    <div style="text-align:center;font-size:11.5px;color:#BFDBFE">ShopX Delivery v5.0 &middot; PIXORA TECHNOLOGY</div>
  </div>

  <!-- MAIN PARTNER APP -->
  <div id="appScreen" class="hidden">
    <div class="topbar">
      <div class="top-row">
        <div style="display:flex;align-items:center;gap:10px">
          <div id="pAvatar" class="avatar">R</div>
          <div>
            <div id="pHello" style="font-size:16px;font-weight:900">Namaste, Partner</div>
            <div style="font-size:11.5px;color:#BFDBFE">ShopX Delivery Partner &middot; Motihari</div>
          </div>
        </div>
        <button id="onlineBtn" class="online-pill on" onclick="toggleOnline()">&#9679; Online</button>
      </div>
    </div>

    <div class="content">
      <!-- TAB: HOME -->
      <div id="tabHome">
        <div class="earn-hero">
          <div>
            <div style="font-size:12px;color:#DBEAFE;font-weight:700">Aaj ki Kul Kamai (Total Earnings)</div>
            <div id="hEarn" class="earn-amt">&#8377;0.00</div>
            <div id="hDone" style="font-size:12px;color:#FACC15;font-weight:800">0 Deliveries Completed</div>
          </div>
          <div style="width:54px;height:54px;border-radius:16px;background:rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:900;color:var(--gold)">&#8377;</div>
        </div>

        <div class="kpi-row">
          <div class="kpi-card" onclick="switchTab('orders')">
            <div style="color:#D97706;font-weight:900;font-size:12px">NEW</div>
            <div id="kNew" class="kpi-num">0</div>
            <div class="kpi-lbl">New Requests</div>
          </div>
          <div class="kpi-card" onclick="switchTab('orders')">
            <div style="color:#1565FF;font-weight:900;font-size:12px">ACTIVE</div>
            <div id="kAct" class="kpi-num">0</div>
            <div class="kpi-lbl">Active Orders</div>
          </div>
          <div class="kpi-card" onclick="switchTab('earnings')">
            <div style="color:#16A34A;font-weight:900;font-size:12px">CASH</div>
            <div id="kCod" class="kpi-num">&#8377;0</div>
            <div class="kpi-lbl">COD in Hand</div>
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-weight:900;font-size:14.5px">Today's Delivery Progress</div>
              <div id="progTxt" style="font-size:12px;color:var(--mut);margin-top:2px">Completed: 0 / 10 target</div>
            </div>
            <div id="progPct" style="font-size:18px;font-weight:900;color:var(--blue)">0%</div>
          </div>
          <div class="prog-track"><div id="progBar" class="prog-fill" style="width:0%"></div></div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <div style="font-weight:900;font-size:15px">Recent Deliveries</div>
            <button class="btn-soft" onclick="switchTab('orders')">View All &#8594;</button>
          </div>
          <div id="homeRecent"></div>
        </div>
      </div>

      <!-- TAB: ORDERS (NEW REQUESTS + GATE 1 PICKUP + GATE 2 DELIVERY + HISTORY) -->
      <div id="tabOrders" class="hidden">
        <div class="card" style="padding:10px">
          <div class="seg" style="margin:0">
            <button id="fActive" class="active" onclick="setOrderFilter('ACTIVE')">Active &amp; New</button>
            <button id="fDone" onclick="setOrderFilter('DONE')">Delivered</button>
          </div>
        </div>
        <div id="ordersList"></div>
      </div>

      <!-- TAB: EARNINGS -->
      <div id="tabEarnings" class="hidden">
        <div class="earn-hero">
          <div>
            <div style="font-size:12px;color:#DBEAFE;font-weight:700">My Earnings Summary</div>
            <div id="eTotal" class="earn-amt">&#8377;0.00</div>
            <div id="eCod" style="font-size:12px;color:#FACC15;font-weight:800">COD Cash to Deposit: &#8377;0</div>
          </div>
          <button class="btn-soft" style="background:#fff" onclick="loadDashboard()">Refresh</button>
        </div>
        <div class="card">
          <div style="font-weight:900;font-size:15px;margin-bottom:6px">Weekly Payout Overview</div>
          <div class="bars">
            <div class="bar-col"><div class="bar-stick" style="height:40px"></div><div class="bar-lbl">Mon</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:55px"></div><div class="bar-lbl">Tue</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:48px"></div><div class="bar-lbl">Wed</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:72px"></div><div class="bar-lbl">Thu</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:64px"></div><div class="bar-lbl">Fri</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:88px"></div><div class="bar-lbl">Sat</div></div>
            <div class="bar-col"><div class="bar-stick" style="height:98px;background:linear-gradient(180deg,#FACC15,#1565FF)"></div><div class="bar-lbl">Sun</div></div>
          </div>
        </div>
        <div class="card" style="background:linear-gradient(135deg,#FEF08A,#FACC15);color:#0F172A">
          <div style="font-weight:900;font-size:15px">Keep Delivering! Earn &#8377;35+ per Verified Order</div>
          <div style="font-size:12px;margin-top:4px;font-weight:600">Complete both Seller Pickup OTP and Customer Delivery OTP for instant payout credit.</div>
        </div>
      </div>

      <!-- TAB: PROFILE -->
      <div id="tabProfile" class="hidden">
        <div class="card" style="text-align:center">
          <div id="prAvatar" class="avatar" style="width:68px;height:68px;font-size:26px;margin:0 auto">R</div>
          <div id="prName" style="font-size:18px;font-weight:900;margin-top:10px">Delivery Partner</div>
          <div id="prPhone" style="font-size:13px;color:var(--mut);margin-top:2px">Motihari Express</div>
          <div class="kpi-row" style="margin-top:14px">
            <div class="stop-box" style="margin:0;text-align:center"><div style="font-weight:900;font-size:12px;color:var(--blue)">Vehicle</div><div style="font-size:11px;color:var(--mut)">Bike / Scooter</div></div>
            <div class="stop-box" style="margin:0;text-align:center"><div style="font-weight:900;font-size:12px;color:var(--ok)">Documents</div><div style="font-size:11px;color:var(--mut)">Verified</div></div>
            <div class="stop-box" style="margin:0;text-align:center"><div style="font-weight:900;font-size:12px;color:var(--blue)">Payout</div><div style="font-size:11px;color:var(--mut)">Active</div></div>
          </div>
        </div>
        <div class="card">
          <button class="btn-soft" style="width:100%;justify-content:space-between;margin-bottom:8px;padding:12px" onclick="switchTab('earnings')"><span>My Earnings &amp; COD Settlement</span><span>&#8594;</span></button>
          <button class="btn-soft" style="width:100%;justify-content:space-between;margin-bottom:8px;padding:12px" onclick="switchTab('orders')"><span>Order History</span><span>&#8594;</span></button>
          <a class="btn-soft" style="width:100%;justify-content:space-between;margin-bottom:12px;padding:12px" href="/admin-portal/"><span>ShopX Super Admin Portal</span><span>&#8594;</span></a>
          <button class="btn-red" onclick="logout()">Logout Partner Account</button>
        </div>
      </div>
    </div>

    <!-- FIXED BOTTOM NAVIGATION -->
    <div class="bnav">
      <button id="nHome" class="active" onclick="switchTab('home')"><span>&#9635;</span><span>Home</span></button>
      <button id="nOrders" onclick="switchTab('orders')"><span>&#9776;</span><span>Orders</span></button>
      <button class="qr-fab" onclick="switchTab('orders')" title="Verify Pickup / Delivery OTP & QR"><span style="font-size:13px;font-weight:900">OTP/QR</span></button>
      <button id="nEarnings" onclick="switchTab('earnings')"><span>&#8377;</span><span>Earnings</span></button>
      <button id="nProfile" onclick="switchTab('profile')"><span>&#9786;</span><span>Profile</span></button>
    </div>
  </div>
</div>

<script>
let TOKEN = localStorage.getItem("shopx_del_token") || "";
let USER = JSON.parse(localStorage.getItem("shopx_del_user") || "null");
let AUTH_MODE = "login";
let TAB = "home";
let ORDER_FILTER = "ACTIVE";
let ONLINE = true;
let STATE = { orders: [], total_earnings: 0, cash_in_hand: 0, delivered_count: 0 };

function setAuthMode(m) {
  AUTH_MODE = m;
  document.getElementById("mLogin").classList.toggle("active", m === "login");
  document.getElementById("mSignup").classList.toggle("active", m === "signup");
  document.getElementById("signupFields").classList.toggle("hidden", m !== "signup");
  document.getElementById("authBtn").innerHTML = m === "login" ? "Login as Delivery Partner &#8594;" : "Create Delivery Partner ID &#8594;";
}

async function submitAuth() {
  const errEl = document.getElementById("authErr");
  errEl.classList.add("hidden");
  const username = document.getElementById("authUser").value.trim().toLowerCase();
  const password = document.getElementById("authPass").value;
  if (!username || !password) { errEl.textContent = "Enter username/phone and password."; errEl.classList.remove("hidden"); return; }

  const url = AUTH_MODE === "login" ? "/api/auth/login/" : "/api/auth/register/";
  const body = AUTH_MODE === "login"
    ? { email: username, username, password }
    : {
        username,
        email: username.includes("@") ? username : "",
        phone: document.getElementById("suPhone").value.trim() || username,
        full_name: document.getElementById("suName").value.trim() || "Delivery Partner",
        assigned_block: document.getElementById("suBlock").value.trim() || "Motihari",
        password,
        role: "DELIVERY",
      };
  const btn = document.getElementById("authBtn");
  const prevTxt = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.textContent = AUTH_MODE === "login" ? "Signing in..." : "Creating Partner ID..."; }
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await r.text();
    let d = {};
    try { d = JSON.parse(raw); } catch(_) { d = { error: "Server returned HTTP " + r.status + ". Please try again." }; }
    if (!r.ok) { errEl.textContent = d.error || "Authentication failed."; errEl.classList.remove("hidden"); return; }
    if (d.user && d.user.role !== "DELIVERY" && d.user.role !== "ADMIN") { errEl.textContent = "This portal is only for Delivery Partners. Use Create Partner ID with your Gmail."; errEl.classList.remove("hidden"); return; }
    TOKEN = d.access;
    USER = d.user;
    localStorage.setItem("shopx_del_token", TOKEN);
    localStorage.setItem("shopx_del_user", JSON.stringify(USER));
    showApp();
  } catch (e) {
    errEl.textContent = "Connection error: " + (e && e.message ? e.message : "Please retry.");
    errEl.classList.remove("hidden");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = prevTxt; }
  }
}

function logout() {
  localStorage.removeItem("shopx_del_token");
  localStorage.removeItem("shopx_del_user");
  TOKEN = "";
  USER = null;
  document.getElementById("appScreen").classList.add("hidden");
  document.getElementById("authScreen").classList.remove("hidden");
}

function toggleOnline() {
  ONLINE = !ONLINE;
  const b = document.getElementById("onlineBtn");
  b.className = "online-pill " + (ONLINE ? "on" : "off");
  b.innerHTML = ONLINE ? "&#9679; Online" : "&#9675; Offline";
}

function switchTab(t) {
  TAB = t;
  ["Home", "Orders", "Earnings", "Profile"].forEach(n => {
    const key = n.toLowerCase();
    document.getElementById("tab" + n).classList.toggle("hidden", key !== t);
    const nav = document.getElementById("n" + n);
    if (nav) nav.classList.toggle("active", key === t);
  });
}

function setOrderFilter(f) {
  ORDER_FILTER = f;
  document.getElementById("fActive").classList.toggle("active", f === "ACTIVE");
  document.getElementById("fDone").classList.toggle("active", f === "DONE");
  renderOrders();
}

function showApp() {
  document.getElementById("authScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");
  const nm = (USER && (USER.first_name || USER.username)) || "Partner";
  document.getElementById("pHello").textContent = "Namaste, " + nm;
  document.getElementById("pAvatar").textContent = nm.charAt(0).toUpperCase();
  document.getElementById("prAvatar").textContent = nm.charAt(0).toUpperCase();
  document.getElementById("prName").textContent = nm;
  document.getElementById("prPhone").textContent = (USER && (USER.phone || USER.email)) || "ShopX Motihari Express";
  loadDashboard();
}

async function loadDashboard() {
  try {
    const r = await fetch("/api/delivery-boy/dashboard/", { headers: { "Authorization": "Bearer " + TOKEN } });
    if (r.status === 401) { logout(); return; }
    const d = await r.json();
    STATE = d || STATE;
    const orders = STATE.orders || [];
    const done = orders.filter(o => o.status === "DELIVERED").length;
    const newReq = orders.filter(o => ["READY_FOR_PICKUP", "DELIVERY_BOY_ASSIGNED", "PACKED", "CONFIRMED"].includes(o.status)).length;
    const active = orders.filter(o => o.status !== "DELIVERED" && o.status !== "CANCELLED").length;
    const earn = Number(STATE.total_earnings || 0).toFixed(2);
    const cod = Math.round(Number(STATE.cash_in_hand || 0));

    document.getElementById("hEarn").innerHTML = "&#8377;" + earn;
    document.getElementById("eTotal").innerHTML = "&#8377;" + earn;
    document.getElementById("hDone").textContent = done + " Deliveries Completed";
    document.getElementById("kNew").textContent = newReq;
    document.getElementById("kAct").textContent = active;
    document.getElementById("kCod").innerHTML = "&#8377;" + cod;
    document.getElementById("eCod").innerHTML = "COD Cash to Deposit: &#8377;" + cod;
    const pct = Math.min(100, Math.round((done / 10) * 100));
    document.getElementById("progTxt").textContent = "Completed: " + done + " / 10 daily target";
    document.getElementById("progPct").textContent = pct + "%";
    document.getElementById("progBar").style.width = pct + "%";

    document.getElementById("homeRecent").innerHTML = orders.slice(0, 4).map(o => `
      <div class="stop-box" style="display:flex;justify-content:space-between;align-items:center" onclick="switchTab('orders')">
        <div>
          <div style="font-weight:900;font-size:13.5px">Order #${o.order_number}</div>
          <div style="font-size:11.5px;color:var(--mut)">${o.delivery_block || "Motihari"} &middot; ${(o.status || "").replace(/_/g, " ")}</div>
        </div>
        <div style="font-weight:900;color:var(--ok)">&#8377;${o.delivery_boy_payout || 35}</div>
      </div>
    `).join("") || `<div style="text-align:center;color:var(--mut);font-size:13px;padding:12px">No deliveries assigned yet.</div>`;

    renderOrders();
  } catch (e) {}
}

async function callOrderApi(url, body, okMsg) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + TOKEN },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error || "Action failed"); return; }
  alert(data.message || okMsg || "Updated!");
  loadDashboard();
}

function respondDelivery(id, action) { callOrderApi(`/api/delivery-boy/orders/${id}/respond/`, { action }); }
function arrivedSeller(id) { callOrderApi(`/api/delivery-boy/orders/${id}/arrived-seller/`, {}); }
function verifyPickup(id) {
  const otp = (document.getElementById("potp_" + id)?.value || "").trim();
  const qr = (document.getElementById("pqr_" + id)?.value || "").trim();
  if (!otp && !qr) { alert("Enter Seller's 4-digit Pickup OTP or QR code!"); return; }
  callOrderApi(`/api/delivery-boy/orders/${id}/verify-pickup/`, { pickup_otp: otp, qr_code: qr }, "Pickup Successful!");
}
function markOutForDelivery(id) { callOrderApi(`/api/delivery-boy/orders/${id}/out-for-delivery/`, {}); }
function arrivedCustomer(id) { callOrderApi(`/api/delivery-boy/orders/${id}/arrived-customer/`, {}); }
function shareLiveGps(id) {
  if (!navigator.geolocation) {
    callOrderApi(`/api/delivery-boy/orders/${id}/location/`, { lat: 26.6486, lng: 84.9166 }, "Live Location synced.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    p => callOrderApi(`/api/delivery-boy/orders/${id}/location/`, { lat: p.coords.latitude, lng: p.coords.longitude }, "Live GPS synced!"),
    () => callOrderApi(`/api/delivery-boy/orders/${id}/location/`, { lat: 26.6486, lng: 84.9166 }, "Live Location synced.")
  );
}
function verifyFinalDelivery(id, isCod) {
  const otp = (document.getElementById("dotp_" + id)?.value || "").trim();
  const codOk = isCod ? !!document.getElementById("codchk_" + id)?.checked : false;
  if (isCod && !codOk) { alert("Tick 'COD Cash Collected' after collecting cash!"); return; }
  if (!otp || otp.length < 4) { alert("Enter Customer's 4-digit Delivery OTP!"); return; }
  callOrderApi(`/api/delivery-boy/orders/${id}/verify-delivery/`, { delivery_otp: otp, cod_cash_collected: codOk }, "Delivery Confirmed!");
}
function reportOrderProblem(id) {
  const issue_type = document.getElementById("iss_" + id)?.value || "";
  const notes = (document.getElementById("issnote_" + id)?.value || "").trim();
  if (!issue_type) { alert("Select a problem reason first!"); return; }
  callOrderApi(`/api/orders/${id}/report-issue/`, { issue_type, notes }, "Problem reported to ShopX Admin!");
}

function renderOrders() {
  const list = (STATE.orders || []).filter(o => ORDER_FILTER === "DONE" ? o.status === "DELIVERED" : o.status !== "DELIVERED");
  const box = document.getElementById("ordersList");
  if (!list.length) {
    box.innerHTML = `<div class="card" style="text-align:center;color:var(--mut);padding:28px">No orders in this section right now.</div>`;
    return;
  }
  box.innerHTML = list.map(o => {
    const a = o.shipping_address || {};
    const fullAddr = `${a.line1 || ""} ${a.landmark || ""}, ${o.delivery_block || "Motihari"}, Bihar - ${o.delivery_pincode || a.pincode || ""}`;
    const phone = o.customer_phone || a.phone || "";
    const sellerAddr = o.seller_pickup_address || "Motihari Partner Shop";
    const mapUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullAddr)}`;
    const sellerMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sellerAddr)}`;
    const isCod = (o.payment_method === "POD" && o.payment_status !== "PAID");
    const itemsHtml = (o.items || []).map(i => `&bull; ${i.title} &times; ${i.quantity} (${i.selected_size || "Std"})`).join("<br>");
    const pickedUp = !!o.pickup_verified;
    const isNewReq = ["READY_FOR_PICKUP", "DELIVERY_BOY_ASSIGNED", "PACKED", "CONFIRMED"].includes(o.status);

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="${o.status === "DELIVERED" ? "pill-ok" : isNewReq ? "pill-gold" : "pill-blue"}">${(o.status || "").replace(/_/g, " ")}</span>
          <b style="font-size:14px">Order #${o.order_number}</b>
        </div>

        <div class="stop-box">
          <div style="font-size:11px;font-weight:900;color:var(--blue)">PICKUP FROM SELLER</div>
          <div style="font-weight:800;font-size:13.5px;margin-top:2px">${o.seller_shop_name || "ShopX Store"}</div>
          <div style="font-size:12px;color:var(--mut)">${sellerAddr}</div>
          <a class="btn-soft" style="margin-top:6px" target="_blank" href="${sellerMapUrl}">View Seller Location &#8599;</a>
        </div>

        <div class="stop-box" style="background:#F0FDF4;border-color:#BBF7D0">
          <div style="font-size:11px;font-weight:900;color:var(--ok)">DELIVER TO CUSTOMER</div>
          <div style="font-weight:800;font-size:13.5px;margin-top:2px">${o.customer_name || a.full_name || "Customer"} ${phone ? "(" + phone + ")" : ""}</div>
          <div style="font-size:12px;color:var(--mut)">${fullAddr}</div>
          <div style="font-size:12px;color:#334155;margin-top:6px"><b>Items:</b><br>${itemsHtml || "Package"}</div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <a class="btn-soft" target="_blank" href="${mapUrl}">Open Google Maps &#8599;</a>
            ${phone ? `<a class="btn-soft" href="tel:${phone}">Call Customer</a>` : ""}
            ${pickedUp && o.status !== "DELIVERED" ? `<button class="btn-soft" onclick="shareLiveGps(${o.id})">Share Live GPS</button>` : ""}
          </div>
        </div>

        <div class="grid2">
          <div class="stop-box" style="margin:0;text-align:center"><div style="font-size:11px;color:var(--mut)">Distance</div><div style="font-weight:900;font-size:15px">${o.estimated_distance_km || 3.5} KM</div></div>
          <div class="stop-box" style="margin:0;text-align:center"><div style="font-size:11px;color:var(--mut)">Delivery Earning</div><div style="font-weight:900;font-size:15px;color:var(--ok)">&#8377;${o.delivery_boy_payout || 35}</div></div>
        </div>

        <div style="margin-top:10px;padding:9px 12px;border-radius:12px;background:${isCod ? "#FEF3C7" : "#DCFCE7"};font-size:12.5px;font-weight:800;color:${isCod ? "#92400E" : "#15803D"}">
          ${isCod ? "COD Order: Collect &#8377;" + o.total_amount + " Cash from Customer" : "Online Prepaid: Collect &#8377;0 from Customer"}
        </div>

        ${o.status !== "DELIVERED" ? `
          ${isNewReq ? `
            <div class="grid2">
              <button class="btn-red" onclick="respondDelivery(${o.id}, 'REJECT')">&#10005; Reject</button>
              <button class="btn-blue" onclick="respondDelivery(${o.id}, 'ACCEPT')">&#10003; Accept Order</button>
            </div>
          ` : !pickedUp ? `
            <div class="stop-box" style="border-color:#93C5FD;background:#EFF6FF">
              <div style="font-size:12px;font-weight:900;color:#1D4ED8">GATE 1: SELLER PICKUP VERIFICATION</div>
              ${o.status !== "ARRIVED_AT_SELLER" ? `<button class="btn-blue" style="margin-top:8px" onclick="arrivedSeller(${o.id})">Arrived at Seller Shop</button>` : `<div style="font-size:11.5px;color:var(--ok);font-weight:800;margin-top:4px">&#10003; Arrived at Seller &mdash; Enter Pickup OTP or QR</div>`}
              <input id="potp_${o.id}" class="otp-box" placeholder="0000" maxlength="4" />
              <input id="pqr_${o.id}" class="inp" placeholder="Or paste scanned QR (SHOPX-PICKUP:...)" />
              <button class="btn-green" onclick="verifyPickup(${o.id})">Verify Pickup OTP / QR</button>
            </div>
          ` : `
            <div class="stop-box" style="border-color:#86EFAC;background:#F0FDF4">
              <div style="font-size:12px;font-weight:900;color:#15803D">&#10003; PICKUP VERIFIED &mdash; GATE 2: CUSTOMER DELIVERY</div>
              <div class="grid2" style="margin-bottom:8px">
                <button class="btn-blue" onclick="markOutForDelivery(${o.id})">Out for Delivery</button>
                <button class="btn-gold" style="padding:11px" onclick="arrivedCustomer(${o.id})">Arrived at Customer</button>
              </div>
              ${isCod ? `<label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;color:#92400E;margin:6px 0"><input type="checkbox" id="codchk_${o.id}"/> Confirmed: Collected &#8377;${o.total_amount} Cash</label>` : ""}
              <input id="dotp_${o.id}" class="otp-box" placeholder="0000" maxlength="4" />
              <button class="btn-green" onclick="verifyFinalDelivery(${o.id}, ${isCod})">Confirm Delivery via Customer OTP</button>
            </div>
          `}

          <details style="margin-top:10px;border-top:1px dashed #CBD5E1;padding-top:8px">
            <summary style="font-size:12px;font-weight:800;color:#DC2626;cursor:pointer">Report Delivery / Seller Problem (Alerts Admin)</summary>
            <select id="iss_${o.id}" class="inp" style="margin-top:8px">
              <option value="">-- Select Exact Problem --</option>
              <option value="SELLER_NOT_READY">Seller has not prepared order</option>
              <option value="BOY_NOT_ARRIVED">Partner delay / unable to reach seller</option>
              <option value="NO_PICKUP_OTP">Seller unable to provide Pickup OTP / QR</option>
              <option value="PACKAGE_MISSING">Package missing or damaged</option>
              <option value="CUSTOMER_NOT_HOME">Customer not available at address</option>
              <option value="CUSTOMER_NO_ANSWER">Customer not answering phone call</option>
              <option value="CUSTOMER_REFUSED">Customer refused to accept package</option>
              <option value="CUSTOMER_REFUSED_COD">Customer refused COD payment</option>
            </select>
            <input id="issnote_${o.id}" class="inp" placeholder="Optional details..." />
            <button class="btn-red" onclick="reportOrderProblem(${o.id})">Submit Problem &amp; Alert Admin</button>
          </details>
        ` : `<div style="margin-top:10px;font-size:12.5px;font-weight:800;color:var(--ok)">&#10003; Delivery Completed &amp; Verified via Customer OTP</div>`}
      </div>
    `;
  }).join("");
}

setInterval(() => { if (TOKEN && ONLINE) loadDashboard(); }, 12000);
if (TOKEN) showApp();
</script>
</body>
</html>
"""


def delivery_portal_page(request):
    return HttpResponse(DELIVERY_PORTAL_HTML, content_type="text/html; charset=utf-8")

# Backward-compatible alias for shopx_backend/urls.py
delivery_partner_web_app = delivery_portal_page
