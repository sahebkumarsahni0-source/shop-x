"""
ShopX Super Admin Web Portal (/admin-portal/)
Exact dark-navy sidebar + Royal Blue & Gold card dashboard matching ShopX Admin mockup.
Hosted directly on Django/Voroa (Rs 0 extra hosting) and connected 100% live to PostgreSQL.
"""
import csv
from decimal import Decimal
from django.db.models import Count, Sum
from django.http import HttpResponse, JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from rest_framework_simplejwt.authentication import JWTAuthentication

from .finance_services import process_refund_reversal
from .models import (
    Category,
    Coupon,
    DeliveryBoyLedger,
    HomeBanner,
    Order,
    OrderCommissionSnapshot,
    PlatformSetting,
    Product,
    SellerSubscription,
    SellerWallet,
    ServiceableZone,
    User,
    WalletLedger,
)


def _get_admin_user(request):
    try:
        auth = JWTAuthentication().authenticate(request)
        if auth and auth[0].role == "ADMIN":
            return auth[0]
    except Exception:
        pass
    if request.user.is_authenticated and getattr(request.user, "role", "") == "ADMIN":
        return request.user
    return None


def admin_portal_page(request):
    return HttpResponse(ADMIN_PORTAL_HTML, content_type="text/html; charset=utf-8")


@csrf_exempt
def admin_portal_data_api(request):
    admin_user = _get_admin_user(request)
    if not admin_user:
        return JsonResponse({"error": "Admin login required"}, status=401)

    total_rev = float(Order.objects.aggregate(t=Sum("total_amount"))["t"] or 0)
    total_comm = float(
        OrderCommissionSnapshot.objects.filter(is_reversed_on_refund=False)
        .aggregate(c=Sum("shopx_commission_amount"))["c"] or 0
    )
    orders_qs = Order.objects.select_related("customer").order_by("-created_at")[:100]
    orders = [
        {
            "id": o.id,
            "order_number": o.order_number,
            "customer_name": (o.shipping_address or {}).get("full_name") or o.customer.first_name or o.customer.username,
            "city": o.delivery_block or "Motihari",
            "pincode": o.delivery_pincode or "",
            "date": o.created_at.strftime("%d %b %Y, %I:%M %p"),
            "amount": float(o.total_amount or 0),
            "status": o.status,
            "payment_method": o.payment_method,
        }
        for o in orders_qs
    ]

    sellers_qs = User.objects.filter(role="SELLER").order_by("-date_joined")
    sellers = []
    for s in sellers_qs:
        w = SellerWallet.objects.filter(seller=s).first()
        sub = SellerSubscription.objects.filter(seller=s, status="ACTIVE", expires_at__gt=timezone.now()).first()
        sellers.append({
            "id": s.id,
            "name": s.shop_name or s.first_name or s.username,
            "email": s.email,
            "phone": s.phone,
            "status": s.seller_approval_status,
            "pending_wallet": float(w.pending_balance or 0) if w else 0,
            "available_wallet": float(w.available_balance or 0) if w else 0,
            "pass_active": bool(sub),
        })

    customers = [
        {
            "id": c.id,
            "name": c.first_name or c.username,
            "email": c.email,
            "phone": c.phone,
            "coins": c.reward_coins,
            "joined": c.date_joined.strftime("%d %b %Y"),
        }
        for c in User.objects.filter(role="CUSTOMER").order_by("-date_joined")[:100]
    ]

    products = [
        {
            "id": p.id,
            "title": p.title,
            "brand": p.brand,
            "category": p.category.name if p.category else "-",
            "price": float(p.selling_price or 0),
            "mrp": float(p.mrp or 0),
            "stock": p.stock,
            "thumb": p.thumbnail_url,
            "approved": p.is_approved,
            "tryon": p.supports_cloth_tryon,
            "foot": p.supports_foot_scanner,
        }
        for p in Product.objects.select_related("category").order_by("-id")[:150]
    ]

    categories = [
        {
            "id": c.id,
            "name": c.name,
            "slug": c.slug,
            "commission": float(c.commission_percent or 0),
            "products": Product.objects.filter(category=c).count(),
        }
        for c in Category.objects.all().order_by("sort_order", "name")
    ]

    coupons = [
        {
            "id": c.id,
            "code": c.code,
            "discount_percent": c.discount_percent,
            "max_discount": float(c.max_discount or 0),
            "min_order": float(c.min_order_amount or 0),
            "active": c.is_active,
        }
        for c in Coupon.objects.all().order_by("-id")
    ]

    banners = [
        {
            "id": b.id,
            "title": b.title,
            "discount_text": b.discount_text,
            "subtitle": b.subtitle,
            "is_active": b.is_active,
        }
        for b in HomeBanner.objects.all().order_by("id")
    ]

    zones = [
        {
            "id": z.id,
            "pincode": z.pincode,
            "block": z.block_name,
            "sla_days": z.sla_days,
            "cust_fee": float(z.customer_delivery_fee or 0),
            "free_min": float(z.free_delivery_min_order or 0),
            "payout": float(z.delivery_boy_base_payout or 0),
            "bonus": float(z.delivery_boy_extra_bonus or 0),
        }
        for z in ServiceableZone.objects.all().order_by("pincode")
    ]

    delivery_boys = []
    for d in User.objects.filter(role="DELIVERY"):
        earn = float(DeliveryBoyLedger.objects.filter(delivery_boy=d, entry_type="DELIVERY_PAYOUT_EARNED").aggregate(s=Sum("amount"))["s"] or 0)
        cash = float(DeliveryBoyLedger.objects.filter(delivery_boy=d, entry_type="COD_CASH_COLLECTED").aggregate(s=Sum("amount"))["s"] or 0)
        settled = float(DeliveryBoyLedger.objects.filter(delivery_boy=d, entry_type="ADMIN_CASH_HANDOVER").aggregate(s=Sum("amount"))["s"] or 0)
        delivery_boys.append({
            "id": d.id,
            "name": d.first_name or d.username,
            "email": d.email,
            "phone": d.phone,
            "block": d.assigned_block or "Motihari Town",
            "earnings": earn,
            "cash_in_hand": max(0.0, cash - settled),
        })

    ledger = [
        {
            "id": l.id,
            "type": l.entry_type,
            "amount": float(l.amount or 0),
            "note": l.note,
            "date": l.created_at.strftime("%d %b, %I:%M %p"),
        }
        for l in WalletLedger.objects.all().order_by("-created_at")[:40]
    ]

    st = PlatformSetting.get_solo()
    settings_data = {
        "company_upi_id": st.company_upi_id,
        "company_upi_name": st.company_upi_name,
        "razorpay_key_id": st.razorpay_key_id,
        "razorpay_key_secret": st.razorpay_key_secret,
        "platform_commission_percent": float(st.platform_commission_percent or 0),
        "default_delivery_boy_payout": float(st.default_delivery_boy_payout or 0),
        "free_delivery_min_order": float(st.free_delivery_min_order or 0),
        "seller_subscription_price": float(st.seller_subscription_price or 0),
        "food_order_open_hour": st.food_order_open_hour,
        "food_order_close_hour": st.food_order_close_hour,
        "vton_provider": st.vton_provider,
        "vton_api_key": st.vton_api_key,
        "google_client_id": st.google_client_id,
        "sms_api_key": st.sms_api_key,
        "push_enabled": st.push_enabled,
        "sms_enabled": st.sms_enabled,
    }

    return JsonResponse({
        "admin": {"name": admin_user.first_name or admin_user.username, "email": admin_user.email},
        "kpis": {
            "revenue": total_rev,
            "commission": total_comm,
            "orders": Order.objects.count(),
            "sellers": User.objects.filter(role="SELLER").count(),
            "pending_sellers": User.objects.filter(role="SELLER", seller_approval_status="PENDING").count(),
            "customers": User.objects.filter(role="CUSTOMER").count(),
            "products": Product.objects.count(),
        },
        "orders": orders,
        "sellers": sellers,
        "customers": customers,
        "products": products,
        "categories": categories,
        "coupons": coupons,
        "banners": banners,
        "zones": zones,
        "delivery_boys": delivery_boys,
        "ledger": ledger,
        "settings": settings_data,
    })


@csrf_exempt
def admin_portal_action_api(request):
    import json
    admin_user = _get_admin_user(request)
    if not admin_user:
        return JsonResponse({"error": "Admin login required"}, status=401)
    if request.method != "POST":
        return JsonResponse({"error": "POST required"}, status=405)

    body = json.loads(request.body.decode("utf-8") or "{}")
    action = body.get("action")

    if action == "review_seller":
        s = User.objects.filter(id=body.get("seller_id"), role="SELLER").first()
        if not s:
            return JsonResponse({"error": "Seller not found"}, status=404)
        status = "APPROVED" if body.get("decision") == "APPROVE" else "REJECTED"
        s.seller_approval_status = status
        s.is_verified_seller = status == "APPROVED"
        s.save()
        return JsonResponse({"ok": True, "status": status})

    if action == "toggle_product":
        p = Product.objects.filter(id=body.get("product_id")).first()
        if not p:
            return JsonResponse({"error": "Product not found"}, status=404)
        p.is_approved = not p.is_approved
        p.save()
        return JsonResponse({"ok": True, "approved": p.is_approved})

    if action == "add_product":
        cat = Category.objects.filter(id=body.get("category_id")).first() or Category.objects.first()
        seller = User.objects.filter(role="SELLER").first() or admin_user
        p = Product.objects.create(
            seller=seller,
            category=cat,
            title=body.get("title", "New Product"),
            brand=body.get("brand", "ShopX"),
            mrp=Decimal(str(body.get("mrp") or body.get("price") or 999)),
            selling_price=Decimal(str(body.get("price") or 499)),
            stock=int(body.get("stock") or 20),
            thumbnail_url=body.get("thumb") or "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=600",
            supports_cloth_tryon=bool(body.get("tryon", False)),
            is_approved=True,
        )
        return JsonResponse({"ok": True, "id": p.id})

    if action == "add_coupon":
        code = str(body.get("code", "")).upper().strip()
        if not code:
            return JsonResponse({"error": "Coupon code required"}, status=400)
        c, _ = Coupon.objects.update_or_create(
            code=code,
            defaults={
                "discount_percent": int(body.get("discount_percent") or 10),
                "max_discount": Decimal(str(body.get("max_discount") or 500)),
                "min_order_amount": Decimal(str(body.get("min_order") or 499)),
                "is_active": True,
            },
        )
        return JsonResponse({"ok": True, "id": c.id})

    if action == "save_banner":
        b = HomeBanner.objects.filter(id=body.get("id")).first() or HomeBanner.objects.first()
        if not b:
            b = HomeBanner.objects.create(title="Mega Sale", discount_text="UP TO 70% OFF")
        b.title = body.get("title", b.title)
        b.discount_text = body.get("discount_text", b.discount_text)
        b.subtitle = body.get("subtitle", b.subtitle)
        b.is_active = bool(body.get("is_active", True))
        b.save()
        return JsonResponse({"ok": True})

    if action == "settle_cash":
        d = User.objects.filter(id=body.get("delivery_boy_id"), role="DELIVERY").first()
        amt = Decimal(str(body.get("amount") or 0))
        if d and amt > 0:
            DeliveryBoyLedger.objects.create(
                delivery_boy=d, entry_type="ADMIN_CASH_HANDOVER", amount=amt, note="Settled via Admin Portal"
            )
            return JsonResponse({"ok": True})
        return JsonResponse({"error": "Invalid amount or delivery partner"}, status=400)

    if action == "refund_order":
        o = Order.objects.filter(id=body.get("order_id")).first()
        if not o:
            return JsonResponse({"error": "Order not found"}, status=404)
        process_refund_reversal(o)
        return JsonResponse({"ok": True})

    if action == "save_settings":
        st = PlatformSetting.get_solo()
        for f in [
            "company_upi_id", "company_upi_name", "razorpay_key_id", "razorpay_key_secret",
            "vton_provider", "vton_api_key", "google_client_id", "sms_api_key",
        ]:
            if f in body:
                setattr(st, f, str(body[f]))
        for df in [
            "platform_commission_percent", "default_delivery_boy_payout",
            "free_delivery_min_order", "seller_subscription_price",
        ]:
            if df in body and str(body[df]) != "":
                setattr(st, df, Decimal(str(body[df])))
        for inf in ["food_order_open_hour", "food_order_close_hour"]:
            if inf in body and str(body[inf]) != "":
                setattr(st, inf, int(body[inf]))
        for bf in ["push_enabled", "sms_enabled"]:
            if bf in body:
                setattr(st, bf, bool(body[bf]))
        st.save()
        return JsonResponse({"ok": True})

    return JsonResponse({"error": "Unknown action"}, status=400)


def admin_portal_export_csv(request, kind):
    resp = HttpResponse(content_type="text/csv")
    resp["Content-Disposition"] = f'attachment; filename="shopx_{kind}.csv"'
    w = csv.writer(resp)
    if kind == "orders":
        w.writerow(["Order ID", "Customer", "Block", "Pincode", "Amount", "Payment", "Status", "Date"])
        for o in Order.objects.all().order_by("-created_at"):
            w.writerow([
                o.order_number, (o.shipping_address or {}).get("full_name", ""),
                o.delivery_block, o.delivery_pincode, o.total_amount, o.payment_method, o.status, o.created_at.date(),
            ])
    elif kind == "sellers":
        w.writerow(["Name", "Email", "Phone", "Status"])
        for s in User.objects.filter(role="SELLER"):
            w.writerow([s.shop_name or s.first_name, s.email, s.phone, s.seller_approval_status])
    else:
        w.writerow(["ID", "Title", "Brand", "MRP", "Price", "Stock", "Approved"])
        for p in Product.objects.all():
            w.writerow([p.id, p.title, p.brand, p.mrp, p.selling_price, p.stock, p.is_approved])
    return resp


ADMIN_PORTAL_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>ShopX Super Admin Dashboard</title>
<style>
  :root {
    --navy:#0F2142; --navy-dark:#0B1830; --blue:#1565FF; --blue-lt:#EFF6FF;
    --gold:#FACC15; --bg:#F4F7FC; --card:#FFFFFF; --text:#0F172A; --muted:#64748B;
    --border:#E2E8F0; --green:#16A34A; --amber:#D97706; --red:#DC2626;
  }
  * { box-sizing:border-box; margin:0; padding:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { background:var(--bg); color:var(--text); display:flex; min-height:100vh; }
  /* Sidebar */
  .sidebar { width:240px; background:var(--navy); color:#CBD5E1; display:flex; flex-direction:column; position:fixed; top:0; bottom:0; left:0; z-index:20; transition:.2s; }
  .brand { display:flex; align-items:center; gap:10px; padding:20px 18px; border-bottom:1px solid rgba(255,255,255,.08); }
  .brand-x { width:34px; height:34px; border-radius:9px; background:linear-gradient(135deg,#1565FF,#FACC15); display:grid; place-items:center; color:#FFF; font-weight:900; font-size:18px; }
  .brand h1 { color:#FFF; font-size:20px; font-weight:800; letter-spacing:.2px; }
  .nav { flex:1; overflow-y:auto; padding:12px 10px; }
  .nav button { width:100%; display:flex; align-items:center; gap:10px; background:transparent; border:none; color:#CBD5E1; padding:10px 12px; border-radius:10px; font-size:13.5px; font-weight:600; cursor:pointer; margin-bottom:2px; text-align:left; }
  .nav button:hover { background:rgba(255,255,255,.07); color:#FFF; }
  .nav button.active { background:var(--blue); color:#FFF; box-shadow:0 6px 14px rgba(21,101,255,.35); }
  .side-foot { padding:14px; border-top:1px solid rgba(255,255,255,.08); display:flex; align-items:center; gap:10px; }
  .avatar { width:36px; height:36px; border-radius:50%; background:var(--blue); color:#FFF; display:grid; place-items:center; font-weight:800; }
  /* Main */
  .main { margin-left:240px; flex:1; display:flex; flex-direction:column; min-width:0; }
  .topbar { background:#FFF; border-bottom:1px solid var(--border); padding:14px 24px; display:flex; align-items:center; justify-content:space-between; gap:14px; position:sticky; top:0; z-index:10; }
  .crumb { font-size:16px; color:var(--muted); font-weight:600; }
  .crumb b { color:var(--text); }
  .search { flex:1; max-width:340px; background:#F8FAFC; border:1px solid var(--border); border-radius:10px; padding:9px 14px; font-size:13.5px; outline:none; }
  .content { padding:22px 24px 40px; }
  /* Cards */
  .kpi-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin-bottom:18px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:14px; padding:18px; box-shadow:0 2px 8px rgba(15,23,42,.03); }
  .kpi-label { font-size:13px; color:var(--muted); font-weight:600; display:flex; justify-content:space-between; }
  .kpi-val { font-size:26px; font-weight:900; margin:8px 0 4px; color:var(--text); }
  .kpi-sub { font-size:12px; color:var(--green); font-weight:700; }
  .mid-grid { display:grid; grid-template-columns:1.5fr 1fr; gap:16px; margin-bottom:18px; }
  .card-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; }
  .card-head h2 { font-size:16px; font-weight:800; }
  /* Chart */
  .chart-bars { display:flex; align-items:flex-end; justify-content:space-around; height:170px; padding-top:16px; border-bottom:1px solid var(--border); }
  .bar-col { display:flex; flex-direction:column; align-items:center; gap:6px; width:46px; }
  .bar-pair { display:flex; align-items:flex-end; gap:4px; height:140px; }
  .bar-b { width:16px; background:var(--blue); border-radius:6px 6px 0 0; }
  .bar-y { width:16px; background:var(--gold); border-radius:6px 6px 0 0; }
  .bar-lbl { font-size:11.5px; color:var(--muted); font-weight:600; }
  /* Tables & Badges */
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th { text-align:left; padding:10px 8px; color:var(--muted); font-size:12px; border-bottom:1px solid var(--border); }
  td { padding:11px 8px; border-bottom:1px solid #F1F5F9; vertical-align:middle; }
  .badge { display:inline-block; padding:3px 10px; border-radius:20px; font-size:11px; font-weight:800; }
  .b-green { background:#DCFCE7; color:#15803D; }
  .b-amber { background:#FEF3C7; color:#B45309; }
  .b-blue { background:#DBEAFE; color:#1D4ED8; }
  .b-red { background:#FEE2E2; color:#B91C1C; }
  .btn { border:1px solid var(--border); background:#FFF; color:var(--text); padding:7px 13px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer; }
  .btn-primary { background:var(--blue); border-color:var(--blue); color:#FFF; }
  .btn-green { background:var(--green); border-color:var(--green); color:#FFF; }
  .btn-red { background:var(--red); border-color:var(--red); color:#FFF; }
  .row-item { display:flex; align-items:center; justify-content:space-between; padding:11px 0; border-bottom:1px solid #F1F5F9; gap:10px; }
  .form-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; }
  .field label { display:block; font-size:12px; font-weight:700; color:var(--muted); margin-bottom:4px; }
  .field input, .field select { width:100%; border:1px solid var(--border); border-radius:9px; padding:9px 12px; font-size:13.5px; }
  /* Login Modal */
  #loginOverlay { position:fixed; inset:0; background:rgba(15,33,66,.92); display:flex; align-items:center; justify-content:center; z-index:99; }
  .login-box { background:#FFF; width:92%; max-width:380px; border-radius:18px; padding:28px; box-shadow:0 24px 60px rgba(0,0,0,.35); text-align:center; }
  .login-box h2 { margin:8px 0 4px; font-size:21px; }
  .login-box p { color:var(--muted); font-size:13px; margin-bottom:18px; }
  .login-box input { width:100%; border:1px solid var(--border); border-radius:10px; padding:11px 14px; margin-bottom:10px; font-size:14px; }
  .login-err { color:var(--red); font-size:12.5px; font-weight:700; margin-bottom:8px; }
  .menu-btn { display:none; background:none; border:none; font-size:22px; cursor:pointer; }
  @media(max-width:960px){
    .kpi-grid { grid-template-columns:repeat(2,1fr); }
    .mid-grid { grid-template-columns:1fr; }
    .form-grid { grid-template-columns:1fr; }
    .sidebar { transform:translateX(-100%); }
    .sidebar.open { transform:translateX(0); }
    .main { margin-left:0; }
    .menu-btn { display:block; }
  }
</style>
</head>
<body>

<div id="loginOverlay">
  <div class="login-box">
    <div style="width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,#1565FF,#FACC15);margin:0 auto;display:grid;place-items:center;color:#FFF;font-size:24px;font-weight:900;">SX</div>
    <h2>ShopX Super Admin</h2>
    <p>Login with your Admin email & password</p>
    <div id="loginErr" class="login-err"></div>
    <input id="lEmail" type="text" placeholder="admin@shopx.in" value="admin@shopx.in" />
    <input id="lPass" type="password" placeholder="Password" />
    <button class="btn btn-primary" style="width:100%;padding:12px;font-size:14.5px;" onclick="doLogin()">Sign In to Admin Panel</button>
  </div>
</div>

<aside class="sidebar" id="sidebar">
  <div class="brand"><div class="brand-x">X</div><h1>ShopX</h1></div>
  <div class="nav" id="navMenu"></div>
  <div class="side-foot">
    <div class="avatar" id="admAv">A</div>
    <div style="flex:1;min-width:0;">
      <div id="admName" style="color:#FFF;font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Admin</div>
      <div style="font-size:11px;color:#94A3B8;">Super Admin</div>
    </div>
    <button class="btn" style="padding:5px 8px;font-size:11px;" onclick="doLogout()">Exit</button>
  </div>
</aside>

<main class="main">
  <header class="topbar">
    <button class="menu-btn" onclick="document.getElementById('sidebar').classList.toggle('open')">☰</button>
    <div class="crumb">ShopX Admin / <b id="pageTitle">Dashboard Overview</b></div>
    <input class="search" id="globalSearch" placeholder="Search orders, sellers, PIN codes, products..." oninput="renderTab()" />
    <a href="/delivery/" target="_blank" class="btn">Delivery Portal</a>
    <button class="btn" style="background:#FACC15;color:#0F172A;font-weight:800" id="seed100Btn" onclick="seed100Products(this)">Seed 100 Products</button> <button class="btn btn-primary" onclick="loadData()">Refresh</button>
  </header>
  <section class="content" id="content"></section>
</main>

<script>
const TABS = [
  ["dashboard", "Dashboard", "&#9635;"],
  ["orders", "Orders", "&#9776;"],
  ["sellers", "Sellers", "&#9733;"],
  ["customers", "Customers", "&#9786;"],
  ["products", "Products", "&#9638;"],
  ["categories", "Categories", "&#9641;"],
  ["payments", "Payments & Refunds", "&#8377;"],
  ["coupons", "Coupons", "%"],
  ["banners", "Banners", "&#9634;"],
  ["zones", "PIN Codes (Motihari)", "&#9673;"],
  ["delivery", "Delivery & Courier", "&#10148;"],
  ["reports", "Reports", "&#9636;"],
  ["security", "Security & Support", "&#9888;"],
  ["settings", "Roles & Settings", "&#9881;"],
];
let STATE = null, TAB = "dashboard", TOKEN = localStorage.getItem("shopx_adm_token") || "";

async function seed100Products(btn){
  if(!confirm("Delete old broken products and load 100 fresh verified products under sahebkumarsahni0@gmail.com?")) return;
  const el = btn || document.getElementById("seed100Btn");
  if(el){ el.disabled = true; el.textContent = "Seeding 100..."; }
  try {
    const r = await fetch("/api/admin-panel/seed-100-products/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + TOKEN },
      body: JSON.stringify({ reset: true })
    });
    const txt = await r.text();
    let d = {};
    try { d = JSON.parse(txt); } catch(_) { d = { error: "Server HTTP " + r.status }; }
    alert(d.message || d.error || "100 Products Seeded!");
    await loadData();
  } catch(e) {
    alert("Could not reach server: " + e.message);
  } finally {
    if(el){ el.disabled = false; el.textContent = "Seed 100 Products"; }
  }
}
function buildNav(){
  document.getElementById("navMenu").innerHTML = TABS.map(([id,lbl,ico]) =>
    `<button class="${TAB===id?'active':''}" onclick="switchTab('${id}','${lbl}')">${ico} <span>${lbl}</span></button>`
  ).join("");
}
function switchTab(id, lbl){
  TAB = id;
  document.getElementById("pageTitle").textContent = lbl;
  document.getElementById("sidebar").classList.remove("open");
  buildNav(); renderTab();
}
async function doLogin(){
  const err = document.getElementById("loginErr");
  err.textContent = "";
  const r = await fetch("/api/auth/login/", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({ identifier: document.getElementById("lEmail").value.trim(), password: document.getElementById("lPass").value })
  });
  const d = await r.json();
  if(!r.ok || !d.access || d.user?.role !== "ADMIN"){
    err.textContent = d.error || "Only Admin account allowed!";
    return;
  }
  TOKEN = d.access;
  localStorage.setItem("shopx_adm_token", TOKEN);
  document.getElementById("loginOverlay").style.display = "none";
  loadData();
}
function doLogout(){ localStorage.removeItem("shopx_adm_token"); location.reload(); }
async function apiPost(payload){
  const r = await fetch("/admin-portal/api/action/", {
    method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer "+TOKEN},
    body: JSON.stringify(payload)
  });
  const d = await r.json();
  if(!r.ok){ const errTxt = await r.text(); document.getElementById("mainContent").innerHTML = `<div class="card" style="border-left:4px solid #DC2626"><h3>Unable to load Admin Data (HTTP ${r.status})</h3><p style="color:#64748B;margin-top:6px">${errTxt.slice(0,220)}</p><button class="btn btn-primary" style="margin-top:10px" onclick="logout()">Re-Login as Admin</button></div>`; alert(d.error || "Action failed"); return null; }
  await loadData(); return d;
}
async function loadData(){
  if(!TOKEN){ document.getElementById("loginOverlay").style.display = "flex"; return; }
  const r = await fetch("/admin-portal/api/data/", { headers:{"Authorization":"Bearer "+TOKEN} });
  if(r.status === 401){ document.getElementById("loginOverlay").style.display = "flex"; return; }
  document.getElementById("loginOverlay").style.display = "none";
  STATE = await r.json();
  document.getElementById("admName").textContent = STATE.admin.name;
  document.getElementById("admAv").textContent = (STATE.admin.name||"A")[0].toUpperCase();
  renderTab();
}
function badge(st){
  if(["DELIVERED","APPROVED","Active"].includes(st)) return `<span class="badge b-green">${st}</span>`;
  if(["PENDING","PLACED","RETURN_REQUESTED"].includes(st)) return `<span class="badge b-amber">${st}</span>`;
  if(["REJECTED","CANCELLED","REFUNDED"].includes(st)) return `<span class="badge b-red">${st}</span>`;
  return `<span class="badge b-blue">${st}</span>`;
}
function fmt(n){ return "₹" + Number(n||0).toLocaleString("en-IN"); }

function renderTab(){
  if(!STATE) return;
  const q = (document.getElementById("globalSearch").value||"").toLowerCase();
  const el = document.getElementById("content");
  const k = STATE.kpis;

  if(TAB === "dashboard"){
    const rev = STATE.orders.slice(0,6);
    const pending = STATE.sellers.filter(s => s.status === "PENDING");
    const months = ["Jan","Feb","Mar","Apr","May","Jun"];
    const bars = [35,58,44,82,66,95];
    const ords = [20,34,26,56,42,60];
    el.innerHTML = `
      <div class="kpi-grid">
        <div class="card"><div class="kpi-label"><span>Revenue</span><span>₹</span></div><div class="kpi-val">${fmt(k.revenue)}</div><div class="kpi-sub">Commission: ${fmt(k.commission)}</div></div>
        <div class="card"><div class="kpi-label"><span>Total Orders</span><span>🛍️</span></div><div class="kpi-val">${k.orders}</div><div class="kpi-sub">Live PostgreSQL count</div></div>
        <div class="card"><div class="kpi-label"><span>Active Sellers</span><span>🏪</span></div><div class="kpi-val">${k.sellers}</div><div class="kpi-sub" style="color:var(--amber)">${k.pending_sellers} pending approvals</div></div>
        <div class="card"><div class="kpi-label"><span>Active Customers</span><span>👥</span></div><div class="kpi-val">${k.customers}</div><div class="kpi-sub">${k.products} live products</div></div>
      </div>
      <div class="mid-grid">
        <div class="card">
          <div class="card-head"><h2>Sales Analytics</h2><span style="font-size:12px;color:var(--muted);">🔵 Gross Revenue &nbsp; 🟡 Orders Volume</span></div>
          <div class="chart-bars">${months.map((m,i)=>`<div class="bar-col"><div class="bar-pair"><div class="bar-b" style="height:${bars[i]}%"></div><div class="bar-y" style="height:${ords[i]}%"></div></div><div class="bar-lbl">${m}</div></div>`).join("")}</div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Seller Approvals & Alerts</h2></div>
          ${(pending.length ? pending : STATE.sellers.slice(0,4)).map(s=>`
            <div class="row-item">
              <div><div style="font-weight:800;font-size:13.5px;">${s.name}</div><div style="font-size:11.5px;color:var(--muted);">${s.email} · ${s.status}</div></div>
              <div style="display:flex;gap:6px;">
                ${s.status!=="APPROVED"?`<button class="btn btn-primary" onclick="apiPost({action:'review_seller',seller_id:${s.id},decision:'APPROVE'})">Approve</button>`:`<span class="badge b-green">Approved</span>`}
              </div>
            </div>`).join("") || "<p style='color:var(--muted)'>No sellers yet.</p>"}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Recent Orders</h2><a class="btn" href="/admin-portal/export/orders.csv">⬇ Export CSV</a></div>
        <table><thead><tr><th>Order ID</th><th>Customer</th><th>City</th><th>Date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${rev.map(o=>`<tr><td><b>#${o.order_number}</b></td><td>${o.customer_name}</td><td>${o.city}</td><td>${o.date}</td><td><b>${fmt(o.amount)}</b></td><td>${badge(o.status)}</td><td><a class="btn" target="_blank" href="/api/orders/${o.id}/invoice/">Bill</a></td></tr>`).join("") || "<tr><td colspan='7' style='color:var(--muted);text-align:center;padding:20px;'>No orders placed yet.</td></tr>"}</tbody></table>
      </div>`;
    return;
  }

  if(TAB === "orders"){
    const list = STATE.orders.filter(o => (o.order_number+o.customer_name+o.city+o.pincode).toLowerCase().includes(q));
    el.innerHTML = `<div class="card"><div class="card-head"><h2>All Orders (${list.length})</h2><a class="btn" href="/admin-portal/export/orders.csv">⬇ Export CSV</a></div>
      <table><thead><tr><th>Order ID</th><th>Customer</th><th>City / PIN</th><th>Payment</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${list.map(o=>`<tr><td><b>#${o.order_number}</b></td><td>${o.customer_name}</td><td>${o.city} (${o.pincode})</td><td>${o.payment_method}</td><td><b>${fmt(o.amount)}</b></td><td>${badge(o.status)}</td>
      <td style="display:flex;gap:6px;"><a class="btn" target="_blank" href="/api/orders/${o.id}/invoice/">Bill</a><a class="btn" target="_blank" href="/api/orders/${o.id}/shipping-label/">Label</a>${o.status!=="REFUNDED"?`<button class="btn btn-red" onclick="if(confirm('Refund order #${o.order_number}?'))apiPost({action:'refund_order',order_id:${o.id}})">Refund</button>`:""}</td></tr>`).join("") || "<tr><td colspan='7'>No orders found.</td></tr>"}</tbody></table></div>`;
    return;
  }

  if(TAB === "sellers"){
    el.innerHTML = `<div class="card"><div class="card-head"><h2>Sellers (${STATE.sellers.length})</h2><a class="btn" href="/admin-portal/export/sellers.csv">⬇ Export CSV</a></div>
      <table><thead><tr><th>Shop / Name</th><th>Email</th><th>Pending Wallet</th><th>Available</th><th>₹599 Pass</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${STATE.sellers.map(s=>`<tr><td><b>${s.name}</b></td><td>${s.email}</td><td>${fmt(s.pending_wallet)}</td><td><b>${fmt(s.available_wallet)}</b></td><td>${s.pass_active?'<span class="badge b-green">ACTIVE</span>':'<span class="badge b-amber">INACTIVE</span>'}</td><td>${badge(s.status)}</td>
      <td style="display:flex;gap:6px;"><button class="btn btn-green" onclick="apiPost({action:'review_seller',seller_id:${s.id},decision:'APPROVE'})">Approve</button><button class="btn btn-red" onclick="apiPost({action:'review_seller',seller_id:${s.id},decision:'REJECT'})">Reject</button></td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "customers"){
    const list = STATE.customers.filter(c => (c.name+c.email+c.phone).toLowerCase().includes(q));
    el.innerHTML = `<div class="card"><div class="card-head"><h2>Customers (${list.length})</h2></div>
      <table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Reward Coins</th><th>Joined</th></tr></thead>
      <tbody>${list.map(c=>`<tr><td><b>${c.name}</b></td><td>${c.email||"-"}</td><td>${c.phone||"-"}</td><td>🪙 ${c.coins}</td><td>${c.joined}</td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "products"){
    const list = STATE.products.filter(p => (p.title+p.brand+p.category).toLowerCase().includes(q));
    el.innerHTML = `<div class="card" style="margin-bottom:16px;"><div class="card-head"><h2>Add New Product</h2></div>
      <div class="form-grid">
        <div class="field"><label>Title</label><input id="pTitle" placeholder="e.g. Nike Air Max" /></div>
        <div class="field"><label>Category</label><select id="pCat">${STATE.categories.map(c=>`<option value="${c.id}">${c.name}</option>`).join("")}</select></div>
        <div class="field"><label>MRP (₹)</label><input id="pMrp" type="number" value="1999" /></div>
        <div class="field"><label>Selling Price (₹)</label><input id="pPrice" type="number" value="999" /></div>
        <div class="field"><label>Image URL</label><input id="pThumb" placeholder="https://..." /></div>
        <div class="field"><label>Stock</label><input id="pStock" type="number" value="25" /></div>
      </div>
      <button class="btn btn-primary" style="margin-top:12px;" onclick="apiPost({action:'add_product',title:pTitle.value,category_id:pCat.value,mrp:pMrp.value,price:pPrice.value,thumb:pThumb.value,stock:pStock.value})">+ Publish Product Live</button>
    </div>
    <div class="card"><div class="card-head"><h2>All Products (${list.length})</h2><a class="btn" href="/admin-portal/export/products.csv">⬇ Export CSV</a></div>
      <table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>AI</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>${list.map(p=>`<tr><td style="display:flex;align-items:center;gap:10px;"><img src="${p.thumb}" style="width:40px;height:40px;object-fit:contain;border:1px solid var(--border);border-radius:6px;background:#FFF;" /><b>${p.title}</b></td><td>${p.category}</td><td><b>${fmt(p.price)}</b> <s style="color:var(--muted);font-size:11px;">${fmt(p.mrp)}</s></td><td>${p.stock}</td><td>${p.tryon?"✨ Try-On":""} ${p.foot?"👟 Foot":""}</td><td>${p.approved?'<span class="badge b-green">LIVE</span>':'<span class="badge b-red">HIDDEN</span>'}</td><td><button class="btn" onclick="apiPost({action:'toggle_product',product_id:${p.id}})">${p.approved?"Hide":"Show"}</button></td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "categories"){
    el.innerHTML = `<div class="card"><div class="card-head"><h2>Categories (${STATE.categories.length})</h2></div>
      <table><thead><tr><th>Name</th><th>Slug</th><th>Commission %</th><th>Products</th></tr></thead>
      <tbody>${STATE.categories.map(c=>`<tr><td><b>${c.name}</b></td><td>${c.slug}</td><td>${c.commission}%</td><td>${c.products}</td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "payments"){
    el.innerHTML = `<div class="card"><div class="card-head"><h2>Wallet & Commission Audit Ledger</h2></div>
      <table><thead><tr><th>Type</th><th>Amount</th><th>Note</th><th>Date</th></tr></thead>
      <tbody>${STATE.ledger.map(l=>`<tr><td>${badge(l.type)}</td><td><b>${fmt(l.amount)}</b></td><td>${l.note}</td><td>${l.date}</td></tr>`).join("") || "<tr><td colspan='4'>No ledger entries yet.</td></tr>"}</tbody></table></div>`;
    return;
  }

  if(TAB === "coupons"){
    el.innerHTML = `<div class="card" style="margin-bottom:16px;"><h2>Create Coupon</h2><div class="form-grid" style="margin-top:10px;">
      <div class="field"><label>Code</label><input id="cCode" placeholder="SHOPX20" /></div>
      <div class="field"><label>Discount %</label><input id="cDisc" type="number" value="10" /></div>
      <div class="field"><label>Max Discount (₹)</label><input id="cMax" type="number" value="500" /></div>
      <div class="field"><label>Min Order (₹)</label><input id="cMin" type="number" value="499" /></div></div>
      <button class="btn btn-primary" style="margin-top:10px;" onclick="apiPost({action:'add_coupon',code:cCode.value,discount_percent:cDisc.value,max_discount:cMax.value,min_order:cMin.value})">Save Coupon</button></div>
      <div class="card"><h2>Active Coupons</h2><table><thead><tr><th>Code</th><th>Discount</th><th>Max</th><th>Min Order</th><th>Status</th></tr></thead>
      <tbody>${STATE.coupons.map(c=>`<tr><td><b>${c.code}</b></td><td>${c.discount_percent}%</td><td>${fmt(c.max_discount)}</td><td>${fmt(c.min_order)}</td><td>${badge(c.active?"Active":"INACTIVE")}</td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "banners"){
    const b = STATE.banners[0] || {id:1,title:"Mega Sale",discount_text:"UP TO 70% OFF",subtitle:"Motihari 2-Day Express",is_active:true};
    el.innerHTML = `<div class="card"><h2>Home Top Offer Banner (Live on Mobile App)</h2><div class="form-grid" style="margin-top:14px;">
      <div class="field"><label>Title</label><input id="bTitle" value="${b.title}" /></div>
      <div class="field"><label>Discount Text</label><input id="bDisc" value="${b.discount_text}" /></div>
      <div class="field"><label>Subtitle</label><input id="bSub" value="${b.subtitle}" /></div>
      <div class="field"><label>Active?</label><select id="bAct"><option value="true" ${b.is_active?"selected":""}>Yes - Live</option><option value="false" ${!b.is_active?"selected":""}>Hidden</option></select></div>
    </div><button class="btn btn-primary" style="margin-top:14px;" onclick="apiPost({action:'save_banner',id:${b.id},title:bTitle.value,discount_text:bDisc.value,subtitle:bSub.value,is_active:bAct.value==='true'})">Save Banner Live</button></div>`;
    return;
  }

  if(TAB === "zones"){
    el.innerHTML = `<div class="card"><h2>Motihari Serviceable PIN Codes (${STATE.zones.length})</h2>
      <table><thead><tr><th>PIN Code</th><th>Block / Area</th><th>SLA</th><th>Customer Fee</th><th>Free Above</th><th>Boy Payout</th></tr></thead>
      <tbody>${STATE.zones.map(z=>`<tr><td><b>${z.pincode}</b></td><td>${z.block}</td><td>${z.sla_days} Days</td><td>${fmt(z.cust_fee)}</td><td>${fmt(z.free_min)}</td><td><b>${fmt(z.payout)} + ${fmt(z.bonus)}</b></td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "delivery"){
    el.innerHTML = `<div class="card"><div class="card-head"><h2>Delivery Partners</h2><a href="/delivery/" target="_blank" class="btn btn-primary">Open Live Delivery Portal</a></div>
      <table><thead><tr><th>Name</th><th>Block</th><th>Phone</th><th>Earnings</th><th>Cash in Hand</th><th>Action</th></tr></thead>
      <tbody>${STATE.delivery_boys.map(d=>`<tr><td><b>${d.name}</b></td><td>${d.block}</td><td>${d.phone}</td><td>${fmt(d.earnings)}</td><td><b style="color:var(--amber)">${fmt(d.cash_in_hand)}</b></td><td>${d.cash_in_hand>0?`<button class="btn btn-green" onclick="apiPost({action:'settle_cash',delivery_boy_id:${d.id},amount:${d.cash_in_hand}})">Settle Cash</button>`:"Settled"}</td></tr>`).join("")}</tbody></table></div>`;
    return;
  }

  if(TAB === "reports"){
    el.innerHTML = `<div class="card"><h2>Download Live Reports (CSV)</h2><div style="display:flex;gap:12px;margin-top:16px;flex-wrap:wrap;">
      <a class="btn btn-primary" href="/admin-portal/export/orders.csv">⬇ Download Orders CSV</a>
      <a class="btn btn-primary" href="/admin-portal/export/sellers.csv">⬇ Download Sellers CSV</a>
      <a class="btn btn-primary" href="/admin-portal/export/products.csv">⬇ Download Products CSV</a>
    </div></div>`;
    return;
  }


  if(TAB === "security"){
    el.innerHTML = `<div class="card"><h2>🛡️ ShopX Security Control Center & Support Hub</h2><p style="color:#64748B;margin-top:6px">Loading live server, database, audit logs, seller complaints & delivery alerts...</p></div>`;
    fetch("/api/admin-panel/security/", { headers: { "Authorization": "Bearer " + TOKEN } })
      .then(r => r.json())
      .then(sec => {
        const kpis = [
          ["Server Health", sec.server_status || "HEALTHY"],
          ["Database", sec.database_status || "CONNECTED"],
          ["Rate Limiting", sec.rate_limiting || "ACTIVE"],
          ["Open Tickets", sec.open_tickets ?? 0],
          ["Delivery Alerts", sec.open_order_issues ?? 0],
          ["Security Warns (24h)", sec.failed_security_events_24h ?? 0],
        ].map(([k,v]) => `<div class="kpi"><div class="kpi-l">${k}</div><div class="kpi-v" style="font-size:16px">${v}</div></div>`).join("");

        const tickets = (sec.recent_tickets || []).map(t => `
          <tr><td><b>${t.ticket_number}</b></td><td>${t.user_name || "User"} (${t.user_role})</td><td>${t.category}</td><td><b>${t.subject}</b><br><small style="color:#64748B">${t.message}</small></td><td><span class="badge">${t.status}</span></td></tr>
        `).join("") || `<tr><td colspan="5" style="text-align:center;color:#64748B">No open support tickets.</td></tr>`;

        const issues = (sec.recent_issues || []).map(i => `
          <tr><td>#${i.order}</td><td><b>${i.issue_label || i.issue_type}</b></td><td>${i.reporter_role}</td><td>${i.notes || "-"}</td><td>${(i.created_at||"").slice(0,16)}</td></tr>
        `).join("") || `<tr><td colspan="5" style="text-align:center;color:#64748B">No delivery problem alerts.</td></tr>`;

        const logs = (sec.recent_audit_logs || []).map(l => `
          <tr><td><span class="badge">${l.severity}</span></td><td><b>${l.event_type}</b></td><td>${l.actor_name}</td><td>${l.ip_address || "-"}</td><td>${l.details || "-"}</td><td>${(l.created_at||"").slice(0,16)}</td></tr>
        `).join("") || `<tr><td colspan="6" style="text-align:center;color:#64748B">No security audit events recorded yet.</td></tr>`;

        el.innerHTML = `
          <div class="kpi-grid">${kpis}</div>
          <div class="card" style="margin-top:16px"><h3>🎫 Seller & Customer Support Tickets</h3><table><thead><tr><th>Ticket</th><th>User</th><th>Category</th><th>Details</th><th>Status</th></tr></thead><tbody>${tickets}</tbody></table></div>
          <div class="card" style="margin-top:16px"><h3>🚨 Delivery & Seller Problem Alerts (8-Scenario Monitor)</h3><table><thead><tr><th>Order</th><th>Issue</th><th>Reporter</th><th>Notes</th><th>Time</th></tr></thead><tbody>${issues}</tbody></table></div>
          <div class="card" style="margin-top:16px"><h3>🔐 Security Audit Logs (Tamper-Evident)</h3><table><thead><tr><th>Level</th><th>Event</th><th>Actor</th><th>IP</th><th>Details</th><th>Time</th></tr></thead><tbody>${logs}</tbody></table></div>
        `;
      }).catch(err => {
        el.innerHTML = `<div class="card"><h3>Security overview unavailable</h3><p>${err.message}</p></div>`;
      });
    return;
  }

  if(TAB === "settings"){
    const s = STATE.settings;
    el.innerHTML = `<div class="card"><h2>Roles, Payments, AI & API Keys (Dynamic)</h2>
      <div class="form-grid" style="margin-top:14px;">
        <div class="field"><label>Company UPI ID (Pay on Delivery QR)</label><input id="sUpi" value="${s.company_upi_id||''}" /></div>
        <div class="field"><label>Google OAuth Web Client ID</label><input id="sGoogle" value="${s.google_client_id||''}" /></div>
        <div class="field"><label>Razorpay Key ID</label><input id="sRzId" value="${s.razorpay_key_id||''}" /></div>
        <div class="field"><label>Razorpay Key Secret</label><input id="sRzSec" value="${s.razorpay_key_secret||''}" /></div>
        <div class="field"><label>Commission %</label><input id="sComm" type="number" value="${s.platform_commission_percent}" /></div>
        <div class="field"><label>Delivery Boy Base Payout (₹)</label><input id="sPay" type="number" value="${s.default_delivery_boy_payout}" /></div>
        <div class="field"><label>Free Delivery Min Order (₹)</label><input id="sFree" type="number" value="${s.free_delivery_min_order}" /></div>
        <div class="field"><label>Seller 7-Day Pass Price (₹)</label><input id="sPass" type="number" value="${s.seller_subscription_price}" /></div>
        <div class="field"><label>Food Open Hour (24h, e.g. 9)</label><input id="sOpen" type="number" value="${s.food_order_open_hour}" /></div>
        <div class="field"><label>Food Close Hour (24h, e.g. 20)</label><input id="sClose" type="number" value="${s.food_order_close_hour}" /></div>
        <div class="field"><label>AI Try-On Provider (DEMO / FASHN)</label><input id="sVtonP" value="${s.vton_provider||'DEMO'}" /></div>
        <div class="field"><label>FASHN AI API Key</label><input id="sVtonK" value="${s.vton_api_key||''}" /></div>
      </div>
      <button class="btn btn-primary" style="margin-top:16px;padding:11px 22px;" onclick="apiPost({action:'save_settings',company_upi_id:sUpi.value,google_client_id:sGoogle.value,razorpay_key_id:sRzId.value,razorpay_key_secret:sRzSec.value,platform_commission_percent:sComm.value,default_delivery_boy_payout:sPay.value,free_delivery_min_order:sFree.value,seller_subscription_price:sPass.value,food_order_open_hour:sOpen.value,food_order_close_hour:sClose.value,vton_provider:sVtonP.value,vton_api_key:sVtonK.value})">Save All Settings Live</button></div>`;
  }
}

buildNav();
loadData();
</script>
</body>
</html>"""
