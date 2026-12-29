from django.http import HttpResponse


def delivery_partner_web_app(request):
    """
    Mobile-first Delivery Partner Web Portal hosted directly at /delivery/ on Voroa.
    Zero extra hosting needed — works in Chrome on any Android phone (Add to Home Screen).
    """
    html = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>ShopX Delivery Partner Portal</title>
<style>
  :root { --p:#1565FF; --pd:#1D4ED8; --bg:#F5F7FA; --card:#FFFFFF; --txt:#111827; --mut:#6B7280; --ok:#16A34A; --warn:#D97706; --err:#EF4444; }
  * { box-sizing:border-box; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
  body { margin:0; background:var(--bg); color:var(--txt); padding-bottom:40px; }
  .topbar { background:linear-gradient(135deg,#1565FF,#1D4ED8); color:#fff; padding:16px; display:flex; justify-content:space-between; align-items:center; position:sticky; top:0; z-index:20; }
  .topbar h1 { margin:0; font-size:18px; font-weight:800; }
  .topbar small { display:block; font-size:11px; opacity:.88; }
  .wrap { max-width:540px; margin:0 auto; padding:14px; }
  .kpis { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:14px; }
  .kpi { background:var(--card); border-radius:14px; padding:12px 8px; text-align:center; box-shadow:0 1px 4px rgba(0,0,0,.05); }
  .kpi b { display:block; font-size:18px; color:var(--p); }
  .kpi span { font-size:11px; color:var(--mut); }
  .tabs { display:flex; gap:8px; margin-bottom:12px; }
  .tab { flex:1; border:1px solid #E5E7EB; background:#fff; padding:10px; border-radius:10px; font-weight:700; font-size:12px; cursor:pointer; }
  .tab.active { background:var(--p); color:#fff; border-color:var(--p); }
  .card { background:var(--card); border-radius:14px; padding:14px; margin-bottom:12px; box-shadow:0 1px 5px rgba(0,0,0,.06); border:1px solid #EEF2F7; }
  .row { display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .badge { font-size:11px; font-weight:800; padding:4px 8px; border-radius:20px; background:#EFF6FF; color:var(--pd); }
  .badge.ok { background:#DCFCE7; color:#15803D; }
  .badge.food { background:#FEF3C7; color:#B45309; }
  .addr { background:#F8FAFC; border-radius:10px; padding:10px; margin:10px 0; font-size:13px; line-height:1.45; }
  .actions { display:flex; gap:8px; margin-top:8px; flex-wrap:wrap; }
  .btn { flex:1; border:none; border-radius:10px; padding:10px 12px; font-weight:800; font-size:13px; cursor:pointer; text-align:center; text-decoration:none; }
  .btn.p { background:var(--p); color:#fff; }
  .btn.ok { background:var(--ok); color:#fff; }
  .btn.soft { background:#EFF6FF; color:var(--pd); }
  .btn.warn { background:#FEF3C7; color:#B45309; }
  .btn.err { background:#FEE2E2; color:#B91C1C; }
  input, select { width:100%; padding:10px 12px; border:1px solid #D1D5DB; border-radius:10px; font-size:14px; margin-top:8px; }
  .qrbox { background:#EFF6FF; border:1px dashed var(--p); border-radius:12px; padding:12px; text-align:center; margin-top:10px; }
  .qrbox img { width:170px; height:170px; border-radius:10px; background:#fff; padding:6px; }
  .hidden { display:none; }
</style>
</head>
<body>
<div class="topbar">
  <div>
    <div style="display:flex;align-items:center;gap:8px"><img src="/static/core/shopx_logo.png" alt="ShopX" style="height:30px;background:#fff;padding:2px 6px;border-radius:6px" /><h1>Delivery Partner</h1></div>
    <small id="subInfo">Motihari 2-Day &amp; Bijulpur 1-Hr Express</small>
  </div>
  <button class="btn soft" style="flex:0;padding:8px 12px" onclick="loadDashboard()">↻ Refresh</button>
</div>

<div class="wrap">
  <div id="loginBox" class="card">
    <h3 style="margin:0 0 6px">Delivery Boy Login</h3>
    <p style="margin:0 0 10px;font-size:12px;color:var(--mut)">Default test: <b>delivery@shopx.in</b> / <b>delivery123</b></p>
    <input id="loginId" placeholder="Phone or Email" value="delivery@shopx.in" />
    <input id="loginPwd" type="password" placeholder="Password" value="delivery123" />
    <button class="btn p" style="width:100%;margin-top:10px" onclick="doLogin()">Login to Delivery Portal</button>
  </div>

  <div id="dashBox" class="hidden">
    <div class="kpis">
      <div class="kpi"><b id="kDelivered">0</b><span>Delivered</span></div>
      <div class="kpi"><b id="kEarn" style="color:var(--ok)">₹0</b><span>Earnings (₹35+)</span></div>
      <div class="kpi"><b id="kCash" style="color:var(--warn)">₹0</b><span>Cash in Hand</span></div>
    </div>

    <div class="tabs">
      <button id="tActive" class="tab active" onclick="setTab('ACTIVE')">Active Orders</button>
      <button id="tDone" class="tab" onclick="setTab('DONE')">Received / Completed</button>
    </div>

    <div id="ordersList"></div>
  </div>
</div>

<script>
let TOKEN = localStorage.getItem("shopx_delivery_token") || "";
let STATE = { orders: [], company_upi_id: "shopx@upi", company_upi_name: "ShopX Motihari", cash_in_hand: 0, total_earnings: 0 };
let TAB = "ACTIVE";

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
    const data = await apiFetch("/api/auth/login/", { method: "POST", body: JSON.stringify({ identifier, password }) });
    TOKEN = data.access;
    localStorage.setItem("shopx_delivery_token", TOKEN);
    document.getElementById("loginBox").classList.add("hidden");
    document.getElementById("dashBox").classList.remove("hidden");
    loadDashboard();
  } catch (e) {
    alert(e.message);
  }
}

async function loadDashboard() {
  try {
    STATE = await apiFetch("/api/delivery-boy/dashboard/");
    document.getElementById("loginBox").classList.add("hidden");
    document.getElementById("dashBox").classList.remove("hidden");
    const delivered = (STATE.orders || []).filter(o => o.status === "DELIVERED").length;
    document.getElementById("kDelivered").innerText = delivered;
    document.getElementById("kEarn").innerText = "₹" + (STATE.total_earnings || 0);
    document.getElementById("kCash").innerText = "₹" + (STATE.cash_in_hand || 0);
    renderOrders();
  } catch (e) {
    console.error(e);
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
  if (otp.length < 4) return alert("Customer ka 4-digit In-App OTP dalein!");
  const pod_collection_mode = isPod ? (document.getElementById("mode_" + orderId)?.value || "CASH") : "NONE";
  const pod_upi_utr = isPod ? (document.getElementById("utr_" + orderId)?.value || "").trim() : "";
  updateStatus(orderId, "DELIVERED", { otp, pod_collection_mode, pod_upi_utr });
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
    const phone = a.phone || "";
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr)}`;
    const isPod = o.payment_method === "POD";
    const itemsHtml = (o.items || []).map(i => `• ${i.title} × ${i.quantity} (${i.selected_size || "Std"})`).join("<br>");
    const isFood = (o.estimated_delivery || "").includes("1 Hour");
    return `
      <div class="card">
        <div class="row">
          <b>#${o.order_number}</b>
          <span class="badge ${o.status === "DELIVERED" ? "ok" : isFood ? "food" : ""}">${o.status}</span>
        </div>
        <div style="font-size:12px;color:var(--mut);margin-top:4px">${o.estimated_delivery || ""} · Boy Payout: <b>₹${o.delivery_boy_payout}</b></div>
        <div class="addr">
          <b>Customer:</b> ${a.full_name || "Customer"} (${phone})<br>
          <b>Address:</b> ${fullAddr}<br>
          <b>Items:</b><br>${itemsHtml || "Order Items"}<br>
          <b>Collect Amount:</b> <span style="color:${isPod ? "#B45309" : "#15803D"};font-weight:800">${isPod ? "PAY ON DELIVERY ₹" + o.total_amount : "PREPAID (₹0 Collect)"}</span>
        </div>
        <div class="actions">
          ${phone ? `<a class="btn soft" href="tel:${phone}">📞 Call</a>` : ""}
          <a class="btn soft" target="_blank" href="${mapUrl}">📍 Navigate</a>
          <a class="btn soft" target="_blank" href="/api/orders/${o.id}/invoice/">📄 Bill</a>
        </div>
        ${o.status !== "DELIVERED" ? `
          <div class="actions">
            <button class="btn warn" onclick="updateStatus(${o.id}, 'PICKED_UP')">Picked Up</button>
            <button class="btn p" onclick="updateStatus(${o.id}, 'OUT_FOR_DELIVERY')">Out for Delivery</button>
          </div>
          ${isPod ? `
            <select id="mode_${o.id}" onchange="togglePodMode(${o.id}, '${o.total_amount}')">
              <option value="CASH">Pay on Delivery: Cash (Add to Cash in Hand)</option>
              <option value="COMPANY_UPI_QR">Pay on Delivery: ShopX Official UPI QR (${STATE.company_upi_id})</option>
            </select>
            <div id="qr_${o.id}" class="qrbox hidden">
              <div style="font-weight:800;color:var(--pd);margin-bottom:6px">Scan to Pay ShopX Directly: ₹${o.total_amount}</div>
              <img id="qrimg_${o.id}" alt="ShopX UPI QR" />
              <div style="font-size:12px;margin-top:4px">UPI ID: <b>${STATE.company_upi_id}</b></div>
              <input id="utr_${o.id}" placeholder="Enter UPI UTR / Reference No." />
            </div>
          ` : ""}
          <input id="otp_${o.id}" type="number" placeholder="Enter Customer 4-Digit In-App OTP" />
          <div class="actions">
            <button class="btn ok" onclick="submitDelivery(${o.id}, ${isPod})">✓ Verify OTP &amp; Deliver</button>
            <button class="btn err" onclick="updateStatus(${o.id}, 'FAILED_ATTEMPT', {reason: prompt('Failed reason?', 'Customer unavailable') || 'Unavailable'})">✕ Failed</button>
          </div>
        ` : `<div style="margin-top:8px;font-size:12px;color:var(--ok);font-weight:700">✓ Delivered &amp; Verified (${o.pod_collection_mode})</div>`}
      </div>
    `;
  }).join("");
}

if (TOKEN) loadDashboard();
</script>
</body>
</html>"""
    return HttpResponse(html)
