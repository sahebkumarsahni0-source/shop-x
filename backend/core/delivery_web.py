from django.http import HttpResponse


def delivery_partner_web_app(request):
    """
    Mobile-first Delivery Partner & Staff Web Portal hosted directly at /delivery/ on Voroa.
    Supports Login + Delivery/Staff ID Registration (Admin creation is strictly blocked;
    Admin uses Login-only portal at /admin-portal/).
    """
    html = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>ShopX Delivery &amp; Staff Portal</title>
<style>
  :root { --p:#1565FF; --pd:#1D4ED8; --gold:#FACC15; --bg:#F3F7FF; --card:#FFFFFF; --txt:#0F172A; --mut:#64748B; --ok:#16A34A; --warn:#D97706; --err:#DC2626; }
  * { box-sizing:border-box; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
  body { margin:0; background:var(--bg); color:var(--txt); padding-bottom:44px; }
  .topbar { background:linear-gradient(135deg,#1565FF,#1D4ED8); color:#fff; padding:14px 16px; display:flex; justify-content:space-between; align-items:center; position:sticky; top:0; z-index:20; box-shadow:0 4px 14px rgba(21,101,255,.22); }
  .topbar h1 { margin:0; font-size:17px; font-weight:800; }
  .topbar small { display:block; font-size:11px; opacity:.9; margin-top:2px; }
  .wrap { max-width:540px; margin:0 auto; padding:14px; }
  .kpis { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:14px; }
  .kpi { background:var(--card); border-radius:14px; padding:12px 8px; text-align:center; box-shadow:0 2px 8px rgba(21,101,255,.06); border:1px solid #DBEAFE; }
  .kpi b { display:block; font-size:18px; color:var(--p); }
  .kpi span { font-size:11px; color:var(--mut); font-weight:600; }
  .tabs { display:flex; gap:8px; margin-bottom:12px; }
  .tab { flex:1; border:1px solid #DBEAFE; background:#fff; padding:10px; border-radius:12px; font-weight:800; font-size:12px; cursor:pointer; color:#334155; }
  .tab.active { background:var(--p); color:#fff; border-color:var(--p); box-shadow:0 3px 10px rgba(21,101,255,.22); }
  .card { background:var(--card); border-radius:16px; padding:16px; margin-bottom:12px; box-shadow:0 2px 10px rgba(15,23,42,.06); border:1px solid #E2E8F0; }
  .row { display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .badge { font-size:11px; font-weight:800; padding:4px 9px; border-radius:20px; background:#EFF6FF; color:var(--pd); }
  .badge.ok { background:#DCFCE7; color:#15803D; }
  .badge.food { background:#FEF3C7; color:#B45309; }
  .addr { background:#F8FAFC; border-radius:12px; padding:11px; margin:10px 0; font-size:13px; line-height:1.5; border:1px solid #EEF2F7; }
  .actions { display:flex; gap:8px; margin-top:8px; flex-wrap:wrap; }
  .btn { flex:1; border:none; border-radius:11px; padding:11px 12px; font-weight:800; font-size:13px; cursor:pointer; text-align:center; text-decoration:none; }
  .btn.p { background:var(--p); color:#fff; }
  .btn.ok { background:var(--ok); color:#fff; }
  .btn.soft { background:#EFF6FF; color:var(--pd); }
  .btn.warn { background:#FEF3C7; color:#B45309; }
  .btn.err { background:#FEE2E2; color:#B91C1C; }
  input, select { width:100%; padding:11px 12px; border:1px solid #CBD5E1; border-radius:11px; font-size:14px; margin-top:8px; background:#fff; }
  .qrbox { background:#EFF6FF; border:1.5px dashed var(--p); border-radius:12px; padding:12px; text-align:center; margin-top:10px; }
  .qrbox img { width:170px; height:170px; border-radius:10px; background:#fff; padding:6px; }
  .otp-hint { background:#FEFCE8; border:1px solid #FDE047; color:#854D0E; padding:9px 11px; border-radius:10px; font-size:12px; font-weight:700; margin-top:8px; }
  .footer-link { text-align:center; margin-top:18px; font-size:12px; color:var(--mut); }
  .footer-link a { color:var(--p); font-weight:800; text-decoration:none; }
  .hidden { display:none; }
</style>
</head>
<body>
<div class="topbar">
  <div>
    <div style="display:flex;align-items:center;gap:8px"><img src="/static/core/shopx_logo.png" alt="ShopX" style="height:30px;background:#fff;padding:2px 6px;border-radius:7px" /><h1>Delivery &amp; Staff Portal</h1></div>
    <small id="subInfo">Motihari 2-Day &amp; Bijulpur 1-Hr Express</small>
  </div>
  <div style="display:flex;gap:6px">
    <button class="btn soft" style="flex:0;padding:8px 10px" onclick="loadDashboard()">↻</button>
    <button id="logoutBtn" class="btn err hidden" style="flex:0;padding:8px 10px" onclick="doLogout()">Exit</button>
  </div>
</div>

<div class="wrap">
  <div id="authBox" class="card">
    <div class="tabs">
      <button id="atLogin" class="tab active" onclick="setAuthTab('LOGIN')">Staff / Delivery Login</button>
      <button id="atReg" class="tab" onclick="setAuthTab('REGISTER')">Create Delivery / Staff ID</button>
    </div>

    <div id="loginForm">
      <h3 style="margin:0 0 4px">Delivery &amp; Staff Login</h3>
      <p style="margin:0 0 10px;font-size:12px;color:var(--mut)">Login with your Delivery Partner or Staff ID.</p>
      <input id="loginId" placeholder="Phone or Email" />
      <input id="loginPwd" type="password" placeholder="Password" />
      <button class="btn p" style="width:100%;margin-top:12px" onclick="doLogin()">Login to Portal →</button>
    </div>

    <div id="regForm" class="hidden">
      <h3 style="margin:0 0 4px">Create Delivery / Staff Account</h3>
      <p style="margin:0 0 10px;font-size:12px;color:var(--mut)">Register as ShopX Delivery Partner or Field Staff (Admin IDs cannot be created here).</p>
      <input id="rName" placeholder="Full Name *" />
      <input id="rPhone" placeholder="Mobile Number *" />
      <input id="rEmail" placeholder="Email Address *" />
      <input id="rBlock" placeholder="Assigned Area / Block (e.g. Motihari / Bijulpur)" value="Motihari" />
      <input id="rVehicle" placeholder="Vehicle Number (Optional, e.g. BR05AB1234)" />
      <input id="rPwd" type="password" placeholder="Create Password *" />
      <button class="btn ok" style="width:100%;margin-top:12px" onclick="doRegister()">Create Delivery / Staff ID →</button>
    </div>

    <div class="footer-link">
      Are you ShopX Super Admin? <a href="/admin-portal/">Admin Login Only →</a>
    </div>
  </div>

  <div id="dashBox" class="hidden">
    <div class="kpis">
      <div class="kpi"><b id="kDelivered">0</b><span>Delivered</span></div>
      <div class="kpi"><b id="kEarn" style="color:var(--ok)">₹0</b><span>Earnings (₹35+)</span></div>
      <div class="kpi"><b id="kCash" style="color:var(--warn)">₹0</b><span>Cash in Hand</span></div>
    </div>

    <div class="tabs">
      <button id="tActive" class="tab active" onclick="setTab('ACTIVE')">Active Orders</button>
      <button id="tDone" class="tab" onclick="setTab('DONE')">Delivered / Completed</button>
    </div>

    <div id="ordersList"></div>

    <div class="footer-link">
      ShopX Super Admin Portal: <a href="/admin-portal/">Open Admin Login →</a>
    </div>
  </div>
</div>

<script>
let TOKEN = localStorage.getItem("shopx_delivery_token") || "";
let STATE = { orders: [], company_upi_id: "shopx@upi", company_upi_name: "ShopX Motihari", cash_in_hand: 0, total_earnings: 0 };
let TAB = "ACTIVE";

function setAuthTab(mode) {
  document.getElementById("atLogin").classList.toggle("active", mode === "LOGIN");
  document.getElementById("atReg").classList.toggle("active", mode === "REGISTER");
  document.getElementById("loginForm").classList.toggle("hidden", mode !== "LOGIN");
  document.getElementById("regForm").classList.toggle("hidden", mode !== "REGISTER");
}

async function apiFetch(path, opts = {}) {
  const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
  if (TOKEN) headers["Authorization"] = "Bearer " + TOKEN;
  const res = await fetch(path, Object.assign({}, opts, { headers }));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function doLogin() {
  try {
    const identifier = document.getElementById("loginId").value.trim();
    const password = document.getElementById("loginPwd").value.trim();
    if (!identifier || !password) return alert("Phone/Email aur Password dalein");
    const data = await apiFetch("/api/auth/login/", { method: "POST", body: JSON.stringify({ identifier, password }) });
    TOKEN = data.access;
    localStorage.setItem("shopx_delivery_token", TOKEN);
    loadDashboard();
  } catch (e) {
    alert(e.message);
  }
}

async function doRegister() {
  try {
    const full_name = document.getElementById("rName").value.trim();
    const phone = document.getElementById("rPhone").value.trim();
    const email = document.getElementById("rEmail").value.trim();
    const assigned_block = document.getElementById("rBlock").value.trim();
    const vehicle_number = document.getElementById("rVehicle").value.trim();
    const password = document.getElementById("rPwd").value.trim();
    if (!full_name || !phone || !password) return alert("Name, Phone aur Password zaroori hai");
    const data = await apiFetch("/api/auth/register/", {
      method: "POST",
      body: JSON.stringify({
        username: email || phone,
        email,
        phone,
        full_name,
        assigned_block,
        vehicle_number,
        password,
        role: "DELIVERY",
      }),
    });
    TOKEN = data.access;
    localStorage.setItem("shopx_delivery_token", TOKEN);
    alert("Delivery / Staff ID created! Welcome to ShopX.");
    loadDashboard();
  } catch (e) {
    alert(e.message);
  }
}

function doLogout() {
  TOKEN = "";
  localStorage.removeItem("shopx_delivery_token");
  document.getElementById("authBox").classList.remove("hidden");
  document.getElementById("dashBox").classList.add("hidden");
  document.getElementById("logoutBtn").classList.add("hidden");
}

async function loadDashboard() {
  try {
    STATE = await apiFetch("/api/delivery-boy/dashboard/");
    document.getElementById("authBox").classList.add("hidden");
    document.getElementById("dashBox").classList.remove("hidden");
    document.getElementById("logoutBtn").classList.remove("hidden");
    const delivered = (STATE.orders || []).filter(o => o.status === "DELIVERED").length;
    document.getElementById("kDelivered").innerText = delivered;
    document.getElementById("kEarn").innerText = "₹" + (STATE.total_earnings || 0);
    document.getElementById("kCash").innerText = "₹" + (STATE.cash_in_hand || 0);
    renderOrders();
  } catch (e) {
    console.error(e);
    if (TOKEN) doLogout();
  }
}

function setTab(t) {
  TAB = t;
  document.getElementById("tActive").classList.toggle("active", t === "ACTIVE");
  document.getElementById("tDone").classList.toggle("active", t === "DONE");
  renderOrders();
}

async function updateStatus(orderId, status, extra = {}) {
  try {
    await apiFetch(`/api/delivery-boy/orders/${orderId}/status/`, {
      method: "POST",
      body: JSON.stringify(Object.assign({ status }, extra)),
    });
    alert("Order updated: " + status);
    loadDashboard();
  } catch (e) {
    alert(e.message);
  }
}

function togglePodMode(orderId, amount) {
  const mode = document.getElementById("mode_" + orderId).value;
  const qrEl = document.getElementById("qr_" + orderId);
  if (mode === "COMPANY_UPI_QR") {
    const upiUri = `upi://pay?pa=${encodeURIComponent(STATE.company_upi_id)}&pn=${encodeURIComponent(STATE.company_upi_name)}&am=${amount}&cu=INR`;
    document.getElementById("qrimg_" + orderId).src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;
    qrEl.classList.remove("hidden");
  } else {
    qrEl.classList.add("hidden");
  }
}

function submitDelivery(orderId, isPod) {
  const otp = (document.getElementById("otp_" + orderId)?.value || "").trim();
  if (otp.length < 4) return alert("Customer ke My Orders me dikhne wala 4-digit OTP dalein!");
  const pod_collection_mode = isPod ? (document.getElementById("mode_" + orderId)?.value || "CASH") : "NONE";
  const pod_upi_utr = isPod ? (document.getElementById("utr_" + orderId)?.value || "").trim() : "";
  updateStatus(orderId, "DELIVERED", { otp, pod_collection_mode, pod_upi_utr });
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

function respondDelivery(orderId, action) {
  callOrderApi(`/api/delivery-boy/orders/${orderId}/respond/`, { action });
}
function arrivedSeller(orderId) {
  callOrderApi(`/api/delivery-boy/orders/${orderId}/arrived-seller/`, {});
}
function verifyPickup(orderId) {
  const otp = (document.getElementById("potp_" + orderId)?.value || "").trim();
  const qr = (document.getElementById("pqr_" + orderId)?.value || "").trim();
  if (!otp && !qr) { alert("Enter Seller's 4-digit Pickup OTP or paste scanned QR code!"); return; }
  callOrderApi(`/api/delivery-boy/orders/${orderId}/verify-pickup/`, { pickup_otp: otp, qr_code: qr }, "Pickup Successful!");
}
function markOutForDelivery(orderId) {
  callOrderApi(`/api/delivery-boy/orders/${orderId}/out-for-delivery/`, {});
}
function arrivedCustomer(orderId) {
  callOrderApi(`/api/delivery-boy/orders/${orderId}/arrived-customer/`, {});
}
function shareLiveGps(orderId) {
  if (!navigator.geolocation) {
    callOrderApi(`/api/delivery-boy/orders/${orderId}/location/`, { lat: 26.6486, lng: 84.9166 }, "Live Location synced (Motihari).");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => callOrderApi(`/api/delivery-boy/orders/${orderId}/location/`, { lat: pos.coords.latitude, lng: pos.coords.longitude }, "Live GPS Location shared with Customer!"),
    () => callOrderApi(`/api/delivery-boy/orders/${orderId}/location/`, { lat: 26.6486, lng: 84.9166 }, "Live Location synced (Motihari).")
  );
}
function verifyFinalDelivery(orderId, isCod) {
  const otp = (document.getElementById("dotp_" + orderId)?.value || "").trim();
  const codOk = isCod ? !!document.getElementById("codchk_" + orderId)?.checked : false;
  if (isCod && !codOk) { alert("Tick 'COD Cash Collected' after collecting cash from customer!"); return; }
  if (!otp || otp.length < 4) { alert("Enter Customer's 4-digit Delivery OTP from their ShopX App!"); return; }
  callOrderApi(`/api/delivery-boy/orders/${orderId}/verify-delivery/`, { delivery_otp: otp, cod_cash_collected: codOk }, "Order Delivered!");
}
function reportOrderProblem(orderId) {
  const issue_type = document.getElementById("iss_" + orderId)?.value || "";
  const notes = (document.getElementById("issnote_" + orderId)?.value || "").trim();
  if (!issue_type) { alert("Select a problem reason first!"); return; }
  callOrderApi(`/api/orders/${orderId}/report-issue/`, { issue_type, notes }, "Problem reported to ShopX Admin!");
}

function renderOrders() {
  const list = (STATE.orders || []).filter(o => TAB === "DONE" ? o.status === "DELIVERED" : o.status !== "DELIVERED");
  const box = document.getElementById("ordersList");
  if (!list.length) {
    box.innerHTML = `<div class="card" style="text-align:center;color:var(--mut)">No orders in this tab.</div>`;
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
    const itemsHtml = (o.items || []).map(i => `• ${i.title} × ${i.quantity} (${i.selected_size || "Std"})`).join("<br>");
    const pickedUp = !!o.pickup_verified;
    const isPendingAccept = ["READY_FOR_PICKUP", "DELIVERY_BOY_ASSIGNED", "PACKED", "CONFIRMED"].includes(o.status);

    return `
      <div class="card">
        <div class="row">
          <b>#${o.order_number}</b>
          <span class="badge ${o.status === "DELIVERED" ? "ok" : ""}">${o.status.replace(/_/g, " ")}</span>
        </div>
        <div style="font-size:12px;color:var(--mut);margin-top:4px">
          Distance: <b>${o.estimated_distance_km || 3.2} km</b> · Earnings: <b style="color:#15803D">₹${o.delivery_boy_payout}</b>
        </div>
        <div class="addr">
          <b>🏪 Seller Pickup:</b> ${o.seller_shop_name || "ShopX Store"}<br>
          <span style="color:var(--mut)">${sellerAddr}</span><br>
          <b>📍 Customer Delivery:</b> ${o.customer_name || a.full_name || "Customer"} (${phone})<br>
          <span style="color:var(--mut)">${fullAddr}</span><br>
          <b>📦 Package:</b><br>${itemsHtml || "Order Items"}<br>
          <b>💰 Payment:</b> <span style="color:${isCod ? "#B45309" : "#15803D"};font-weight:800">${isCod ? "COD — COLLECT ₹" + o.total_amount + " CASH" : "PREPAID ONLINE — COLLECT ₹0"}</span>
        </div>

        <div class="actions">
          <a class="btn soft" target="_blank" href="${pickedUp ? mapUrl : sellerMapUrl}">🗺️ ${pickedUp ? "Customer Maps" : "Seller Maps"}</a>
          ${phone ? `<a class="btn soft" href="tel:${phone}">📞 Call Customer</a>` : ""}
          ${pickedUp && o.status !== "DELIVERED" ? `<button class="btn soft" onclick="shareLiveGps(${o.id})">📡 Share GPS</button>` : ""}
        </div>

        ${o.status !== "DELIVERED" ? `
          ${isPendingAccept ? `
            <div class="actions" style="margin-top:10px">
              <button class="btn ok" onclick="respondDelivery(${o.id}, 'ACCEPT')">✓ Accept Delivery</button>
              <button class="btn danger" onclick="respondDelivery(${o.id}, 'REJECT')">✕ Reject (Auto-Reassign)</button>
            </div>
          ` : !pickedUp ? `
            <div style="margin-top:10px;padding:10px;border-radius:10px;background:#EFF6FF;border:1px solid #BFDBFE">
              <div style="font-size:12px;font-weight:800;color:#1D4ED8;margin-bottom:6px">🔒 GATE 1: SELLER PICKUP VERIFICATION</div>
              ${o.status !== "ARRIVED_AT_SELLER" ? `<button class="btn p" style="width:100%;margin-bottom:8px" onclick="arrivedSeller(${o.id})">📍 Arrived at Seller Shop</button>` : `<div style="font-size:11px;color:#15803D;font-weight:700;margin-bottom:6px">✓ Marked Arrived at Seller — Ask Seller for Pickup OTP / QR</div>`}
              <input id="potp_${o.id}" placeholder="Enter 4-Digit Seller Pickup OTP" maxlength="4" style="width:100%;padding:9px;border-radius:8px;border:1px solid #CBD5E1;margin-bottom:6px"/>
              <input id="pqr_${o.id}" placeholder="Or Paste/Scan Seller QR Code (SHOPX-PICKUP:...)" style="width:100%;padding:9px;border-radius:8px;border:1px solid #CBD5E1;margin-bottom:8px"/>
              <button class="btn ok" style="width:100%" onclick="verifyPickup(${o.id})">🔐 Verify Pickup OTP / QR & Collect Package</button>
            </div>
          ` : `
            <div style="margin-top:10px;padding:10px;border-radius:10px;background:#F0FDF4;border:1px solid #BBF7D0">
              <div style="font-size:12px;font-weight:800;color:#15803D;margin-bottom:6px">✓ PICKUP VERIFIED — GATE 2: CUSTOMER DELIVERY</div>
              <div class="actions" style="margin-bottom:8px">
                <button class="btn p" onclick="markOutForDelivery(${o.id})">🛵 Out for Delivery</button>
                <button class="btn warn" onclick="arrivedCustomer(${o.id})">🏠 Arrived at Customer</button>
              </div>
              ${isCod ? `
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#B45309;margin:8px 0">
                  <input type="checkbox" id="codchk_${o.id}"/> Confirmed: Collected ₹${o.total_amount} COD Cash
                </label>
              ` : `<div style="font-size:12px;color:#15803D;font-weight:700;margin-bottom:6px">✓ Online Paid — Do NOT collect cash</div>`}
              <input id="dotp_${o.id}" placeholder="Enter Customer's 4-Digit Delivery OTP" maxlength="4" style="width:100%;padding:9px;border-radius:8px;border:1px solid #CBD5E1;margin-bottom:8px"/>
              <button class="btn ok" style="width:100%" onclick="verifyFinalDelivery(${o.id}, ${isCod})">✅ Verify Customer OTP & Complete Delivery</button>
            </div>
          `}

          <details style="margin-top:10px;border-top:1px dashed #E2E8F0;padding-top:8px">
            <summary style="font-size:12px;font-weight:700;color:#DC2626;cursor:pointer">⚠️ Report Delivery / Seller Problem (Alerts Admin)</summary>
            <select id="iss_${o.id}" style="width:100%;padding:8px;border-radius:8px;border:1px solid #CBD5E1;margin-top:6px">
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
            <input id="issnote_${o.id}" placeholder="Optional details..." style="width:100%;padding:8px;border-radius:8px;border:1px solid #CBD5E1;margin-top:6px"/>
            <button class="btn danger" style="width:100%;margin-top:6px" onclick="reportOrderProblem(${o.id})">🚨 Submit Problem & Alert Admin</button>
          </details>
        ` : `<div style="margin-top:8px;font-size:12px;font-weight:700;color:#15803D">✅ Delivered & Verified via Customer OTP</div>`}
      </div>
    `;
  }).join("");
}

</script>
</body>
</html>"""
    return HttpResponse(html)
