import secrets
import random
from datetime import timedelta
from decimal import Decimal
import requests as http_requests
from django.conf import settings as django_settings
from .permissions import IsAdminRole, IsDeliveryOrAdmin, IsSellerOrAdmin
from django.contrib.auth import authenticate
from django.db.models import Avg, Sum
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .ai_services import estimate_clothing_size, estimate_foot_size_from_image, run_virtual_tryon
from .finance_services import (
    calculate_delivery_quote,
    create_commission_snapshot_and_ledger,
    process_refund_reversal,
    record_delivery_completion,
    send_event_notification,
)
from .models import (
    CartItem,
    Category,
    Coupon,
    DeliveryBoyLedger,
    FootSizeScan,
    HomeBanner,
    Notification,
    Order,
    OrderCommissionSnapshot,
    OrderItem,
    PhoneOTP,
    PlatformSetting,
    Product,
    ProductReview,
    SellerSubscription,
    SellerWallet,
    ServiceableZone,
    TryOnHistory,
    User,
    WalletLedger,
)
from .serializers import (
    CategorySerializer,
    CustomerOrderSerializer,
    DeliveryBoyLedgerSerializer,
    DeliveryBoyOrderSerializer,
    HomeBannerSerializer,
    NotificationSerializer,
    OrderCommissionSnapshotSerializer,
    PlatformSettingSerializer,
    ProductReviewSerializer,
    ProductSerializer,
    SellerSubscriptionSerializer,
    SellerWalletSerializer,
    ServiceableZoneSerializer,
    TryOnHistorySerializer,
    UserSerializer,
    WalletLedgerSerializer,
)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def healthz(request):
    return Response({"status": "ok", "service": "shopx-backend-v2"})


def _tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserSerializer(user).data,
    }


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_view(request):
    username = request.data.get("username") or request.data.get("phone") or request.data.get("email")
    password = request.data.get("password") or "shopx1234"
    role = request.data.get("role", "CUSTOMER").upper()
    if role not in ("CUSTOMER", "SELLER", "DELIVERY"):
        role = "CUSTOMER"
    if not username:
        return Response({"error": "Phone or email is required"}, status=400)
    if User.objects.filter(username=username).exists():
        return Response({"error": "Account already exists"}, status=400)

    user = User.objects.create_user(
        username=username,
        email=request.data.get("email", ""),
        phone=request.data.get("phone", ""),
        first_name=request.data.get("full_name", "ShopX User"),
        role=role,
        shop_name=request.data.get("shop_name", ""),
        assigned_block=request.data.get("assigned_block", "Motihari"),
        vehicle_number=request.data.get("vehicle_number", ""),
        password=password,
    )
    return Response(_tokens_for_user(user), status=201)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def login_view(request):
    identifier = request.data.get("identifier") or request.data.get("username") or request.data.get("phone")
    password = request.data.get("password", "")
    user = authenticate(username=identifier, password=password)
    if not user and identifier:
        matched = User.objects.filter(phone=identifier).first() or User.objects.filter(email=identifier).first()
        if matched and matched.check_password(password):
            user = matched
    if not user:
        return Response({"error": "Invalid credentials"}, status=401)
    return Response(_tokens_for_user(user))


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def home_feed(request):
    banners = [b for b in HomeBanner.objects.all() if b.is_live_now()]
    categories = Category.objects.all()
    best_offers = Product.objects.filter(is_approved=True, is_best_offer=True)[:10]
    flash_deals = Product.objects.filter(is_approved=True, is_flash_deal=True)[:10]
    trending = Product.objects.filter(is_approved=True).order_by("-review_count")[:12]
    all_products = Product.objects.filter(is_approved=True).order_by("-created_at")[:120]
    setting = PlatformSetting.get_solo()
    return Response({
        "banners": HomeBannerSerializer(banners, many=True).data,
        "categories": CategorySerializer(categories, many=True).data,
        "best_offers": ProductSerializer(best_offers, many=True).data,
        "flash_deals": ProductSerializer(flash_deals, many=True).data,
        "trending": ProductSerializer(trending, many=True).data,
        "all_products": ProductSerializer(all_products, many=True).data,
        "company_upi_id": setting.company_upi_id,
        "company_upi_name": setting.company_upi_name,
    })


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def delivery_quote_view(request):
    """Checks Motihari district pincode + calculates address & order-value delivery fee & ₹35+ boy payout."""
    pincode = request.query_params.get("pincode", "845401")
    subtotal = Decimal(request.query_params.get("subtotal", "499"))
    has_food = request.query_params.get("has_food", "false").lower() == "true"
    quote = calculate_delivery_quote(pincode, subtotal, has_food=has_food)
    return Response(quote)


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer

    def get_queryset(self):
        qs = Product.objects.all().order_by("-created_at")
        if self.request.query_params.get("approved_only", "true").lower() == "true":
            qs = qs.filter(is_approved=True)
        cat = self.request.query_params.get("category")
        if cat:
            qs = qs.filter(category__slug=cat)
        q = self.request.query_params.get("q")
        if q:
            qs = qs.filter(title__icontains=q)
        return qs

    def perform_create(self, serializer):
        seller = self.request.user if self.request.user.is_authenticated else User.objects.filter(role="SELLER").first()
        serializer.save(seller=seller)


class HomeBannerViewSet(viewsets.ModelViewSet):
    queryset = HomeBanner.objects.all()
    serializer_class = HomeBannerSerializer


class ServiceableZoneViewSet(viewsets.ModelViewSet):
    queryset = ServiceableZone.objects.all()
    serializer_class = ServiceableZoneSerializer


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def checkout_view(request):
    items_payload = request.data.get("items") or []
    cart_items = list(CartItem.objects.filter(user=request.user).select_related("product"))
    if not cart_items and not items_payload:
        return Response({"error": "Cart is empty"}, status=400)

    addr = request.data.get("shipping_address", {})
    pincode = addr.get("pincode") or request.data.get("pincode") or "845401"

    resolved_items = []
    if cart_items:
        for ci in cart_items:
            resolved_items.append((ci.product, ci.quantity, ci.selected_size, ci.selected_color))
    else:
        for row in items_payload:
            prod = Product.objects.filter(id=row.get("product_id")).first()
            if prod:
                resolved_items.append((prod, int(row.get("quantity", 1)), row.get("selected_size", ""), row.get("selected_color", "")))

    total_mrp = sum(p.mrp * q for p, q, _, _ in resolved_items)
    product_subtotal = sum(p.selling_price * q for p, q, _, _ in resolved_items)

    has_food = any((p.category and p.category.slug == "food") for p, _, _, _ in resolved_items)
    quote = calculate_delivery_quote(pincode, product_subtotal, has_food=has_food)
    if not quote["serviceable"]:
        return Response({"error": quote["message"]}, status=400)

    coupon_code = (request.data.get("coupon_code") or "").strip().upper()
    coupon_discount = Decimal("0.00")
    if coupon_code:
        coupon = Coupon.objects.filter(code=coupon_code, is_active=True).first()
        if coupon and product_subtotal >= coupon.min_order_amount:
            coupon_discount = min((product_subtotal * coupon.discount_percent) / Decimal("100"), coupon.max_discount)

    delivery_fee = quote["customer_delivery_fee"]
    final_total = max(Decimal("0.00"), product_subtotal - coupon_discount + delivery_fee)
    payment_method = request.data.get("payment_method", "POD")

    delivery_boy = User.objects.filter(role="DELIVERY", is_available_for_delivery=True).first()

    order = Order.objects.create(
        customer=request.user,
        assigned_delivery_boy=delivery_boy,
        shipping_address=addr,
        delivery_pincode=pincode,
        delivery_block=quote["block_name"],
        payment_method=payment_method,
        payment_status="PAID" if payment_method != "POD" else "POD_PENDING",
        status="CONFIRMED",
        estimated_delivery=quote.get("sla_text", "Within 2 Days"),
        delivery_boy_payout=quote["delivery_boy_payout"],
        total_mrp=total_mrp,
        product_subtotal=product_subtotal,
        discount_amount=coupon_discount,
        delivery_fee=delivery_fee,
        total_amount=final_total,
    )

    sellers_notified = set()
    for prod, qty, sz, col in resolved_items:
        OrderItem.objects.create(
            order=order,
            product=prod,
            seller=prod.seller,
            title=prod.title,
            price=prod.selling_price,
            quantity=qty,
            selected_size=sz,
            selected_color=col,
        )
        if prod.seller_id and prod.seller_id not in sellers_notified:
            sellers_notified.add(prod.seller_id)
            send_event_notification(
                prod.seller,
                "SELLER_NEW_ORDER",
                f"New Order #{order.order_number}",
                f"New order for {prod.title} (Motihari - {quote['block_name']}). Pack for 2-day delivery!",
                order=order,
            )

    # Lock Immutable Commission Snapshot + Line Items + Seller Wallet Pending Credit
    create_commission_snapshot_and_ledger(order)
    CartItem.objects.filter(user=request.user).delete()

    # Fire Customer Notifications (₹0 Push + In-App)
    send_event_notification(
        request.user,
        "ORDER_CONFIRMED",
        f"Order Confirmed #{order.order_number}",
        f"Delivery in {quote['block_name']} within 2 days. Your In-App Delivery OTP is {order.delivery_otp}.",
        order=order,
    )
    if payment_method != "POD":
        send_event_notification(
            request.user,
            "PAYMENT_SUCCESS",
            f"Payment Successful ₹{final_total}",
            f"Payment received for Order #{order.order_number}.",
            order=order,
        )

    return Response(CustomerOrderSerializer(order).data, status=201)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def my_orders_view(request):
    orders = Order.objects.filter(customer=request.user).order_by("-created_at")
    return Response(CustomerOrderSerializer(orders, many=True).data)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def my_notifications_view(request):
    notes = Notification.objects.filter(user=request.user)[:40]
    return Response(NotificationSerializer(notes, many=True).data)


# -------------------- DELIVERY BOY PANEL APIs --------------------

@api_view(["GET"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_boy_dashboard(request):
    boy = request.user if (request.user.is_authenticated and request.user.role == "DELIVERY") else User.objects.filter(role="DELIVERY").first()
    orders = Order.objects.filter(assigned_delivery_boy=boy).order_by("-created_at") if boy else Order.objects.none()
    cod_collected = DeliveryBoyLedger.objects.filter(delivery_boy=boy, entry_type="COD_CASH_COLLECTED").aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
    cod_deposited = DeliveryBoyLedger.objects.filter(delivery_boy=boy, entry_type="ADMIN_CASH_HANDOVER").aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
    earnings = DeliveryBoyLedger.objects.filter(delivery_boy=boy, entry_type="DELIVERY_PAYOUT_EARNED").aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
    setting = PlatformSetting.get_solo()
    return Response({
        "cash_in_hand": float(max(Decimal("0.00"), cod_collected - cod_deposited)),
        "total_earnings": float(earnings),
        "company_upi_id": setting.company_upi_id,
        "company_upi_name": setting.company_upi_name,
        "orders": DeliveryBoyOrderSerializer(orders, many=True).data,
    })


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_update_status(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)

    new_status = request.data.get("status")
    if new_status == "PICKED_UP":
        order.status = "PICKED_UP"
        order.save()
        send_event_notification(order.customer, "PICKUP_SCHEDULED", f"Order Picked Up #{order.order_number}", "Your order has been picked up by ShopX Motihari Express.", order=order)
    elif new_status == "OUT_FOR_DELIVERY":
        order.status = "OUT_FOR_DELIVERY"
        order.save()
        send_event_notification(
            order.customer,
            "OUT_FOR_DELIVERY",
            f"Out for Delivery — OTP: {order.delivery_otp}",
            f"Your order #{order.order_number} is out for delivery. Share OTP {order.delivery_otp} at doorstep.",
            order=order,
        )
    elif new_status == "FAILED_ATTEMPT":
        order.status = "FAILED_ATTEMPT"
        order.failed_reason = request.data.get("reason", "Customer unavailable")
        order.save()
    elif new_status == "DELIVERED":
        entered_otp = str(request.data.get("otp", "")).strip()
        if entered_otp != str(order.delivery_otp):
            return Response({"error": "Invalid 4-digit Customer OTP"}, status=400)

        pod_mode = request.data.get("pod_collection_mode", "NONE")
        upi_utr = request.data.get("pod_upi_utr", "")
        order.otp_verified = True
        order.status = "DELIVERED"
        order.delivered_at = timezone.now()
        if order.payment_method == "POD":
            order.pod_collection_mode = pod_mode if pod_mode in ("CASH", "COMPANY_UPI_QR") else "CASH"
            order.pod_upi_utr = upi_utr
            order.payment_status = "PAID"
        order.save()

        boy = order.assigned_delivery_boy or User.objects.filter(role="DELIVERY").first()
        if boy:
            record_delivery_completion(order, boy, order.pod_collection_mode, upi_utr)

        send_event_notification(order.customer, "DELIVERED", f"Order Delivered #{order.order_number}", "Thank you for shopping with ShopX! Download your bill anytime.", order=order)

    return Response(DeliveryBoyOrderSerializer(order).data)


# -------------------- SELLER WALLET & ADMIN APIs --------------------

@api_view(["GET"])
@permission_classes([IsSellerOrAdmin])
def seller_wallet_dashboard(request):
    seller = request.user if (request.user.is_authenticated and request.user.role == "SELLER") else User.objects.filter(role="SELLER").first()
    wallet, _ = SellerWallet.objects.get_or_create(seller=seller)
    ledger = WalletLedger.objects.filter(seller=seller).order_by("-created_at")[:30]
    snapshots = OrderCommissionSnapshot.objects.filter(seller=seller).order_by("-locked_at")[:20]
    return Response({
        "wallet": SellerWalletSerializer(wallet).data,
        "ledger": WalletLedgerSerializer(ledger, many=True).data,
        "commission_snapshots": OrderCommissionSnapshotSerializer(snapshots, many=True).data,
    })


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_approve_return_and_refund(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    send_event_notification(order.customer, "RETURN_APPROVED", f"Return Approved #{order.order_number}", "Your return request is approved.", order=order)
    process_refund_reversal(order)
    return Response({"refunded": True, "order_number": order.order_number})


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_release_seller_payout(request):
    seller_id = request.data.get("seller_id")
    amount = Decimal(str(request.data.get("amount", "0")))
    utr = request.data.get("utr_number", "UTR-SHOPX")
    seller = User.objects.filter(id=seller_id, role="SELLER").first() or User.objects.filter(role="SELLER").first()
    wallet, _ = SellerWallet.objects.get_or_create(seller=seller)
    if amount <= 0:
        return Response({"error": "Invalid payout amount"}, status=400)
    wallet.available_balance = max(Decimal("0.00"), wallet.available_balance - amount)
    wallet.total_withdrawn += amount
    wallet.save()
    WalletLedger.objects.create(seller=seller, entry_type="PAYOUT_DEBIT", amount=-amount, utr_number=utr, note="Scheduled Settlement Payout")
    send_event_notification(seller, "SELLER_PAYOUT", f"Payout Released ₹{amount}", f"Settlement of ₹{amount} transferred (UTR: {utr}).")
    return Response(SellerWalletSerializer(wallet).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_settle_delivery_cash(request):
    boy_id = request.data.get("delivery_boy_id")
    amount = Decimal(str(request.data.get("amount", "0")))
    boy = User.objects.filter(id=boy_id, role="DELIVERY").first() or User.objects.filter(role="DELIVERY").first()
    DeliveryBoyLedger.objects.create(delivery_boy=boy, entry_type="ADMIN_CASH_HANDOVER", amount=amount, note="Cash deposited to Admin office")
    return Response({"settled": True, "amount": float(amount)})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_dashboard_view(request):
    total_sales = Order.objects.aggregate(total=Sum("total_amount"))["total"] or 0
    total_comm = OrderCommissionSnapshot.objects.filter(is_reversed_on_refund=False).aggregate(c=Sum("shopx_commission_amount"))["c"] or 0
    return Response({
        "total_users": User.objects.filter(role="CUSTOMER").count(),
        "total_sellers": User.objects.filter(role="SELLER").count(),
        "total_delivery_boys": User.objects.filter(role="DELIVERY").count(),
        "total_orders": Order.objects.count(),
        "total_sales": float(total_sales),
        "total_commission_earned": float(total_comm),
        "banners": HomeBannerSerializer(HomeBanner.objects.all(), many=True).data,
        "zones": ServiceableZoneSerializer(ServiceableZone.objects.all(), many=True).data,
        "ledger": WalletLedgerSerializer(WalletLedger.objects.all().order_by("-created_at")[:30], many=True).data,
    })


@api_view(["GET", "PUT", "PATCH"])
@permission_classes([IsAdminRole])
def admin_settings_view(request):
    setting = PlatformSetting.get_solo()
    if request.method == "GET":
        return Response(PlatformSettingSerializer(setting).data)
    serializer = PlatformSettingSerializer(setting, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def ai_foot_size_view(request):
    uploaded = request.FILES.get("photo")
    result = estimate_foot_size_from_image(uploaded.read() if uploaded else None)
    FootSizeScan.objects.create(
        user=request.user if request.user.is_authenticated else None,
        foot_length_cm=result["foot_length_cm"],
        recommended_uk=result["recommended_uk"],
        recommended_eu=result["recommended_eu"],
        fit_confidence=result["fit_confidence"],
    )
    return Response(result)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def ai_cloth_tryon_view(request):
    product = Product.objects.filter(id=request.data.get("product_id")).first()
    if not product:
        return Response({"error": "Product not found"}, status=404)
    color_variant = request.data.get("color_variant", "")
    user_photo_url = request.data.get("user_photo_url", "")
    setting = PlatformSetting.get_solo()
    if request.user.is_authenticated:
        cached = TryOnHistory.objects.filter(user=request.user, product=product, color_variant=color_variant).first()
        if cached:
            return Response({"cached": True, "result_image_url": cached.result_image_url, "fit_badge": "Looks Great!"})
    ai_res = run_virtual_tryon(user_photo_url, product.thumbnail_url, product.garment_type, setting)
    if request.user.is_authenticated:
        TryOnHistory.objects.create(user=request.user, product=product, color_variant=color_variant, user_photo_url=user_photo_url, result_image_url=ai_res["result_image_url"])
    return Response({"cached": False, "result_image_url": ai_res["result_image_url"], "fit_badge": "Looks Great!"})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def ai_size_guide_view(request):
    return Response(estimate_clothing_size(int(request.data.get("height_cm", 165)), int(request.data.get("weight_kg", 55))))


@api_view(["GET"])
@permission_classes([IsSellerOrAdmin])
def seller_orders_view(request):
    seller = request.user if (request.user.is_authenticated and request.user.role == "SELLER") else User.objects.filter(role="SELLER").first()
    orders = Order.objects.filter(items__seller=seller).distinct().order_by("-created_at") if seller else Order.objects.none()
    return Response(DeliveryBoyOrderSerializer(orders, many=True).data)


@api_view(["POST"])
@permission_classes([IsSellerOrAdmin])
def seller_pack_order(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    order.status = "PACKED"
    order.save()
    if order.assigned_delivery_boy:
        send_event_notification(
            order.assigned_delivery_boy,
            "PICKUP_SCHEDULED",
            f"Ready for Pickup #{order.order_number}",
            f"Seller packed Order #{order.order_number} ({order.delivery_block}). Ready for pickup!",
            order=order,
        )
    return Response({"packed": True, "order_number": order.order_number, "status": order.status})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def auth_me_view(request):
    """Restores persistent session without forcing user to log in again."""
    return Response({"user": UserSerializer(request.user).data})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def send_phone_otp_view(request):
    """Generates a 6-digit expiring OTP for real Phone Number Login/Signup."""
    phone = "".join(ch for ch in str(request.data.get("phone", "")) if ch.isdigit())[-10:]
    if len(phone) != 10:
        return Response({"error": "Enter a valid 10-digit Indian mobile number"}, status=400)

    otp_code = str(random.randint(100000, 999999))
    PhoneOTP.objects.create(
        phone=phone,
        otp_code=otp_code,
        expires_at=timezone.now() + timedelta(minutes=5),
    )

    setting = PlatformSetting.get_solo()
    sent_via = "SMS" if (setting.sms_enabled and setting.sms_api_key) else "DEV_PREVIEW"
    resp = {"sent": True, "phone": phone, "via": sent_via, "expires_in_sec": 300}
    if sent_via == "DEV_PREVIEW" or django_settings.DEBUG:
        resp["dev_otp"] = otp_code
    return Response(resp)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def verify_phone_otp_view(request):
    """Verifies Phone OTP (with brute-force limit) and issues long-lived JWT access + refresh tokens."""
    phone = "".join(ch for ch in str(request.data.get("phone", "")) if ch.isdigit())[-10:]
    otp = str(request.data.get("otp", "")).strip()
    role = request.data.get("role", "CUSTOMER").upper()
    if role not in ("CUSTOMER", "SELLER"):
        role = "CUSTOMER"

    rec = PhoneOTP.objects.filter(phone=phone, is_used=False).order_by("-created_at").first()
    if not rec or timezone.now() > rec.expires_at:
        return Response({"error": "OTP expired. Please request a new OTP."}, status=400)
    if rec.attempts >= 5:
        return Response({"error": "Too many wrong attempts. Request a new OTP."}, status=429)
    if rec.otp_code != otp:
        rec.attempts += 1
        rec.save()
        return Response({"error": "Invalid OTP"}, status=400)

    rec.is_used = True
    rec.save()

    user = User.objects.filter(phone=phone).first() or User.objects.filter(username=phone).first()
    if not user:
        user = User.objects.create_user(
            username=phone,
            phone=phone,
            first_name=request.data.get("full_name", "ShopX User"),
            role=role,
            password=secrets.token_urlsafe(16),
        )
    return Response(_tokens_for_user(user))


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def google_login_view(request):
    """Verifies Google ID Token via Google's official tokeninfo endpoint and logs in/creates real user."""
    id_token = str(request.data.get("id_token", "")).strip()
    if not id_token:
        return Response({"error": "Google id_token is required"}, status=400)

    try:
        r = http_requests.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token}, timeout=10)
        if not r.ok:
            return Response({"error": "Invalid or expired Google token"}, status=401)
        info = r.json()
    except Exception:
        return Response({"error": "Google verification unavailable"}, status=503)

    setting = PlatformSetting.get_solo()
    if setting.google_client_id and info.get("aud") != setting.google_client_id:
        return Response({"error": "Google token audience mismatch"}, status=401)

    email = (info.get("email") or "").lower().strip()
    if not email or info.get("email_verified") not in (True, "true"):
        return Response({"error": "Verified Google email required"}, status=400)

    user = User.objects.filter(email=email).first() or User.objects.filter(username=email).first()
    req_role = str(request.data.get("role", "CUSTOMER")).upper()
    if req_role not in ("CUSTOMER", "SELLER"):
        req_role = "CUSTOMER"
    if not user:
        is_seller = req_role == "SELLER"
        user = User.objects.create_user(
            username=email,
            email=email,
            first_name=info.get("name", email.split("@")[0]),
            avatar_url=info.get("picture", ""),
            role=req_role,
            shop_name=request.data.get("shop_name", "") or (f"{info.get('name', 'ShopX')} Store" if is_seller else ""),
            is_verified_seller=False,
            seller_approval_status="PENDING" if is_seller else "APPROVED",
            password=secrets.token_urlsafe(16),
        )
        if is_seller:
            SellerWallet.objects.get_or_create(seller=user)
    return Response(_tokens_for_user(user))


@api_view(["GET", "POST"])
@permission_classes([IsSellerOrAdmin])
def seller_subscription_view(request):
    """GET active ₹599/7-Day pass status; POST activates a new 7-Day Zero-Deduction Subscription."""
    seller = request.user
    setting = PlatformSetting.get_solo()
    if request.method == "GET":
        active = SellerSubscription.objects.filter(
            seller=seller, status="ACTIVE", expires_at__gte=timezone.now()
        ).order_by("-expires_at").first()
        history = SellerSubscription.objects.filter(seller=seller).order_by("-created_at")[:10]
        return Response({
            "has_active_pass": bool(active),
            "active_subscription": SellerSubscriptionSerializer(active).data if active else None,
            "plan_price": float(setting.seller_subscription_price),
            "plan_days": setting.seller_subscription_days,
            "history": SellerSubscriptionSerializer(history, many=True).data,
        })

    payment_ref = request.data.get("payment_ref", "UPI-SUB-599")
    now = timezone.now()
    existing = SellerSubscription.objects.filter(seller=seller, status="ACTIVE", expires_at__gte=now).order_by("-expires_at").first()
    start_from = existing.expires_at if existing else now
    sub = SellerSubscription.objects.create(
        seller=seller,
        plan_name=f"{setting.seller_subscription_days}-Day Zero-Deduction Pass (₹{setting.seller_subscription_price})",
        amount_paid=setting.seller_subscription_price,
        duration_days=setting.seller_subscription_days,
        payment_ref=payment_ref,
        status="ACTIVE",
        starts_at=start_from,
        expires_at=start_from + timedelta(days=setting.seller_subscription_days),
    )
    send_event_notification(
        seller,
        "PAYMENT_SUCCESS",
        "7-Day Free Delivery Pass Activated!",
        f"₹{setting.seller_subscription_price} subscription active until {sub.expires_at.strftime('%d %b %Y')}. Zero delivery & commission charges!",
    )
    return Response(SellerSubscriptionSerializer(sub).data, status=201)


@api_view(["PATCH"])
@permission_classes([IsSellerOrAdmin])
def seller_profile_update_view(request):
    """Allows Seller to update Shop Name, Address, GSTIN, Bank Account & IFSC for invoices & payouts."""
    u = request.user
    for field in ("shop_name", "shop_address", "gst_number", "bank_account", "ifsc_code", "phone"):
        if field in request.data:
            setattr(u, field, request.data[field])
    u.save()
    return Response({"user": UserSerializer(u).data})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_sellers_list_view(request):
    sellers = User.objects.filter(role="SELLER").order_by("-date_joined")
    return Response(UserSerializer(sellers, many=True).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_approve_seller_view(request, seller_id):
    seller = User.objects.filter(id=seller_id, role="SELLER").first()
    if not seller:
        return Response({"error": "Seller not found"}, status=404)
    action = str(request.data.get("action", "APPROVE")).upper()
    if action == "APPROVE":
        seller.is_verified_seller = True
        seller.seller_approval_status = "APPROVED"
        msg = "Congratulations! Your ShopX Seller account is approved. You can now add products and receive orders."
    else:
        seller.is_verified_seller = False
        seller.seller_approval_status = "REJECTED"
        msg = "Your ShopX Seller application was rejected. Contact Admin for details."
    seller.save()
    SellerWallet.objects.get_or_create(seller=seller)
    send_event_notification(seller, "ORDER_CONFIRMED", f"Seller Account {seller.seller_approval_status}", msg)
    return Response(UserSerializer(seller).data)


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def product_reviews_view(request, product_id):
    product = Product.objects.filter(pk=product_id).first()
    if not product:
        return Response({"error": "Product not found"}, status=404)
    if request.method == "GET":
        return Response(ProductReviewSerializer(product.reviews.all()[:30], many=True).data)
    if not request.user.is_authenticated:
        return Response({"error": "Login required to post review"}, status=401)
    rating = max(1, min(5, int(request.data.get("rating", 5))))
    rev = ProductReview.objects.create(
        product=product,
        user=request.user,
        rating=rating,
        comment=request.data.get("comment", ""),
        photo_url=request.data.get("photo_url", ""),
    )
    agg = product.reviews.aggregate(avg=Avg("rating"))
    product.rating = round(agg["avg"] or 4.5, 1)
    product.review_count = product.reviews.count()
    product.save()
    return Response(ProductReviewSerializer(rev).data, status=201)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def apply_referral_view(request):
    code = str(request.data.get("referral_code", "")).strip().upper()
    referrer = User.objects.filter(referral_code=code).exclude(id=request.user.id).first()
    if not referrer:
        return Response({"error": "Invalid referral code"}, status=400)
    referrer.reward_coins += 25
    referrer.save()
    request.user.reward_coins += 25
    request.user.save()
    return Response({"credited_coins": 25, "your_coins": request.user.reward_coins})


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def cancel_order_view(request, order_id):
    """Allows customer to cancel an order before delivery."""
    order = Order.objects.filter(pk=order_id, customer=request.user).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if order.status in ("DELIVERED", "CANCELLED"):
        return Response({"error": f"Cannot cancel order in {order.status} state"}, status=400)
    order.status = "CANCELLED"
    order.failed_reason = str(request.data.get("reason", "Cancelled by customer"))[:200]
    order.save()
    send_event_notification(
        request.user,
        "ORDER_CONFIRMED",
        f"Order Cancelled #{order.order_number}",
        "Your order has been cancelled successfully.",
        order=order,
    )
    return Response(CustomerOrderSerializer(order).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def seller_apply_view(request):
    """Allows any logged-in Customer to apply for a ShopX Seller account (enters Admin Approval Queue)."""
    u = request.user
    shop_name = str(request.data.get("shop_name", "")).strip()
    if not shop_name:
        return Response({"error": "Shop Name is required"}, status=400)
    if u.role != "ADMIN":
        u.role = "SELLER"
        if u.seller_approval_status != "APPROVED":
            u.seller_approval_status = "PENDING"
            u.is_verified_seller = False
    u.shop_name = shop_name
    for field in ("shop_address", "gst_number", "bank_account", "ifsc_code", "phone"):
        if field in request.data and request.data.get(field) is not None:
            setattr(u, field, str(request.data.get(field)).strip())
    u.save()
    SellerWallet.objects.get_or_create(seller=u)
    send_event_notification(
        u,
        "ORDER_CONFIRMED",
        "Seller Application Submitted",
        f"Your seller store '{u.shop_name}' has been submitted for Admin approval.",
    )
    return Response({"user": UserSerializer(u).data, "status": u.seller_approval_status})
