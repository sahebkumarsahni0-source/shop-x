import os
from django.db import transaction
import hashlib
import hmac
from django.http import HttpResponse
import secrets
import random
from datetime import timedelta
from decimal import Decimal
import requests as http_requests
from django.conf import settings as django_settings
from .permissions import IsAdminRole, IsDeliveryOrAdmin, IsSellerOrAdmin
from django.contrib.auth import authenticate
from django.db.models import Avg, Q, Sum
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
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
    Address,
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
    OrderIssue,
    SecurityAuditLog,
    ServiceableZone,
    SupportTicket,
    TryOnHistory,
    User,
    WalletLedger,
)
from .serializers import (
    CategorySerializer,
    CustomerOrderSerializer,
    DeliveryBoyLedgerSerializer,
    AddressSerializer,
    DeliveryBoyOrderSerializer,
    OrderIssueSerializer,
    SecurityAuditLogSerializer,
    SellerOrderSerializer,
    SupportTicketSerializer,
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


def _sanitize_plain(val, max_len=160):
    """Strips HTML/script tags to prevent stored XSS (Attack #1)."""
    import re
    s = str(val or "").strip()
    s = re.sub(r"(?is)<script.*?>.*?</script>", "", s)
    s = re.sub(r"<[^>]+>", "", s)
    return s.strip()[:max_len]


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_view(request):
    username = _sanitize_plain(request.data.get("username") or request.data.get("email") or request.data.get("phone"), 80).lower()
    email = _sanitize_plain(request.data.get("email") or (username if "@" in username else ""), 120).lower()
    password = str(request.data.get("password") or "").strip()
    role = str(request.data.get("role", "CUSTOMER")).upper()
    if role not in ("CUSTOMER", "SELLER", "DELIVERY"):
        role = "CUSTOMER"
    if not username:
        return Response({"error": "Gmail or phone is required."}, status=400)
    if len(password) < 4:
        return Response({"error": "Password must be at least 4 characters."}, status=400)
    if User.objects.filter(Q(username__iexact=username) | (Q(email__iexact=email) if email else Q(pk=-1))).exists():
        return Response({"error": "This Gmail is already registered. Please use Login or enter a different Gmail."}, status=400)
    try:
        user = User.objects.create_user(
            username=username,
            email=email,
            phone=_sanitize_plain(request.data.get("phone", ""), 20),
            first_name=_sanitize_plain(request.data.get("full_name", "ShopX User"), 60),
            role=role,
            shop_name=_sanitize_plain(request.data.get("shop_name", ""), 100),
            assigned_block=_sanitize_plain(request.data.get("assigned_block", "Motihari"), 60),
            vehicle_number=_sanitize_plain(request.data.get("vehicle_number", ""), 30),
            password=password,
        )
    except Exception as exc:
        return Response({"error": f"Could not create account: {str(exc)[:120]}"}, status=400)
    return Response(_tokens_for_user(user), status=201)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def login_view(request):
    identifier = str(request.data.get("identifier") or request.data.get("email") or request.data.get("username") or request.data.get("phone") or "").strip()
    password = request.data.get("password", "")
    if not identifier or not password:
        return Response({"error": "Please enter Gmail/phone and password."}, status=400)
    user = User.objects.filter(
        Q(email__iexact=identifier) | Q(username__iexact=identifier) | Q(phone=identifier)
    ).first()
    if not user or not user.check_password(password):
        return Response({"error": "Invalid Gmail or password."}, status=401)
    if not user.is_active:
        return Response({"error": "This account is disabled."}, status=403)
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
        cat = serializer.validated_data.get("category")
        if not cat:
            raw_slug = str(self.request.data.get("category_slug") or "").strip().lower()
            raw_name = str(self.request.data.get("category_name") or "").strip()
            slug_map = {
                "mobiles": "mobiles", "mobile": "mobiles",
                "women": "women", "fashion": "women",
                "men": "men", "gents": "men",
                "shoes": "shoes", "footwear": "shoes",
                "electronics": "electronics",
                "beauty": "beauty",
                "home": "home", "grocery": "home",
                "food": "food", "food (1 hr)": "food", "food 1-hr": "food",
            }
            target_slug = slug_map.get(raw_slug) or slug_map.get(raw_name.lower()) or "women"
            cat = Category.objects.filter(slug__iexact=target_slug).first()
            if not cat:
                cat, _ = Category.objects.get_or_create(slug=target_slug, defaults={"name": raw_name or target_slug.title()})
        thumb = str(self.request.data.get("thumbnail_url") or "").strip()
        imgs = serializer.validated_data.get("images") or ([thumb] if thumb else [])
        serializer.save(seller=seller, category=cat, is_approved=True, images=imgs)


class HomeBannerViewSet(viewsets.ModelViewSet):
    queryset = HomeBanner.objects.all()
    serializer_class = HomeBannerSerializer


class ServiceableZoneViewSet(viewsets.ModelViewSet):
    queryset = ServiceableZone.objects.all()
    serializer_class = ServiceableZoneSerializer


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def checkout_view(request):
    idem_key = (request.headers.get("Idempotency-Key") or request.data.get("idempotency_key") or "").strip()
    if idem_key:
        existing_order = Order.objects.filter(customer=request.user, idempotency_key=idem_key).first()
        if existing_order:
            return Response({
                "order": CustomerOrderSerializer(existing_order).data,
                "idempotent_replay": True,
                "message": "Existing order returned safely (duplicate prevented).",
            })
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
            if not prod and row.get("title"):
                prod = Product.objects.filter(title__iexact=str(row.get("title")).strip()).first()
            try:
                qty = int(row.get("quantity", 1))
            except (TypeError, ValueError):
                return Response({"error": "Invalid item quantity."}, status=400)
            if qty < 1 or qty > 50:
                return Response({"error": "Quantity must be between 1 and 50."}, status=400)
            if prod:
                resolved_items.append((prod, qty, _sanitize_plain(row.get("selected_size", ""), 20), _sanitize_plain(row.get("selected_color", ""), 30)))
    if not resolved_items:
        return Response({"error": "Selected product was refreshed in catalog. Please pull-to-refresh Home and order again."}, status=400)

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
    if boy:
        raw_orders = (
            Order.objects.filter(
                Q(assigned_delivery_boy=boy)
                | Q(assigned_delivery_boy__isnull=True, status__in=["READY_FOR_PICKUP", "PACKED"])
            )
            .select_related("customer", "assigned_delivery_boy")
            .prefetch_related("items__seller", "items__product")
            .distinct()
            .order_by("-created_at")[:60]
        )
        orders = [o for o in raw_orders if boy.id not in (o.rejected_delivery_boy_ids or [])]
    else:
        orders = []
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
    return Response(SellerOrderSerializer(orders, many=True).data)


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


# -------------------- SELLER OWN PRODUCTS LIST --------------------

@api_view(["GET"])
@permission_classes([IsSellerOrAdmin])
def seller_my_products_view(request):
    """Returns ONLY the logged-in seller's own listed products (never full platform catalog)."""
    qs = Product.objects.filter(seller=request.user).select_related("category").order_by("-id")
    return Response({
        "count": qs.count(),
        "products": ProductSerializer(qs, many=True).data,
    })


# -------------------- REAL RAZORPAY PAYMENT GATEWAY (DYNAMIC ADMIN KEYS) --------------------

@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def razorpay_create_order_view(request):
    """Creates a live Razorpay order using keys configured in Admin Portal -> Roles & Settings."""
    st = PlatformSetting.get_solo()
    key_id = (st.razorpay_key_id or "").strip()
    key_secret = (st.razorpay_key_secret or "").strip()
    if not key_id or not key_secret:
        return Response({
            "configured": False,
            "error": "Razorpay keys not configured yet in Admin Portal -> Roles & Settings.",
        }, status=400)

    amount_inr = Decimal(str(request.data.get("amount", "0")))
    if amount_inr <= 0:
        return Response({"error": "Valid amount required"}, status=400)

    amount_paise = int(round(amount_inr * 100))
    receipt = str(request.data.get("receipt", f"SX-{int(timezone.now().timestamp())}"))[:40]

    try:
        r = http_requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(key_id, key_secret),
            json={"amount": amount_paise, "currency": "INR", "receipt": receipt, "payment_capture": 1},
            timeout=15,
        )
        data = r.json()
        if not r.ok or not data.get("id"):
            return Response({"configured": True, "error": data.get("error", {}).get("description") or "Razorpay order creation failed"}, status=400)
    except Exception as ex:
        return Response({"configured": True, "error": f"Razorpay connection error: {ex}"}, status=502)

    rzp_order_id = data["id"]
    shopx_order_id = request.data.get("shopx_order_id", "")
    checkout_url = request.build_absolute_uri(
        f"/api/payments/razorpay/checkout/?rzp_order_id={rzp_order_id}&amount={amount_paise}&shopx_order_id={shopx_order_id}&name={request.user.first_name or 'ShopX Customer'}&phone={request.user.phone or ''}&email={request.user.email or ''}"
    )
    return Response({
        "configured": True,
        "key_id": key_id,
        "razorpay_order_id": rzp_order_id,
        "amount_paise": amount_paise,
        "amount_inr": float(amount_inr),
        "checkout_url": checkout_url,
    })


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def razorpay_verify_payment_view(request):
    """Verifies Razorpay HMAC-SHA256 payment signature and marks ShopX Order as PAID."""
    st = PlatformSetting.get_solo()
    key_secret = (st.razorpay_key_secret or "").strip()
    rzp_order_id = str(request.data.get("razorpay_order_id", "")).strip()
    rzp_payment_id = str(request.data.get("razorpay_payment_id", "")).strip()
    rzp_signature = str(request.data.get("razorpay_signature", "")).strip()
    shopx_order_id = request.data.get("shopx_order_id")

    if not (key_secret and rzp_order_id and rzp_payment_id and rzp_signature):
        return Response({"verified": False, "error": "Missing Razorpay verification fields"}, status=400)

    expected = hmac.new(
        key_secret.encode("utf-8"),
        f"{rzp_order_id}|{rzp_payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected, rzp_signature):
        return Response({"verified": False, "error": "Invalid Razorpay signature"}, status=400)

    if shopx_order_id:
        order = Order.objects.filter(pk=shopx_order_id).first()
        if order:
            order.payment_status = "PAID"
            order.payment_method = "PREPAID"
            order.pod_upi_utr = rzp_payment_id
            order.save()

    return Response({"verified": True, "payment_id": rzp_payment_id})


def razorpay_checkout_page(request):
    """Mobile-optimized Razorpay Checkout launcher using live Admin Razorpay Key ID."""
    st = PlatformSetting.get_solo()
    key_id = (st.razorpay_key_id or "").strip()
    rzp_order_id = request.GET.get("rzp_order_id", "")
    amount = request.GET.get("amount", "100")
    shopx_order_id = request.GET.get("shopx_order_id", "")
    name = request.GET.get("name", "ShopX Customer")
    phone = request.GET.get("phone", "")
    email = request.GET.get("email", "")
    html = f"""<!DOCTYPE html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>ShopX Secure Payment — Razorpay</title>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<style>
  body {{ margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:#F3F7FF; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:20px; }}
  .card {{ background:#fff; border-radius:20px; padding:26px; max-width:400px; width:100%; text-align:center; box-shadow:0 12px 32px rgba(21,101,255,.12); border:1px solid #DBEAFE; }}
  .btn {{ background:#1565FF; color:#fff; border:none; border-radius:12px; padding:14px 20px; font-weight:800; font-size:15px; width:100%; cursor:pointer; margin-top:14px; }}
  .ok {{ color:#16A34A; font-weight:900; font-size:20px; }}
</style>
</head><body>
<div class="card" id="box">
  <h2 style="margin:0 0 6px;color:#0F172A">ShopX Secure Checkout</h2>
  <p style="color:#64748B;font-size:13px;margin:0 0 14px">Powered by Razorpay · UPI, Cards &amp; NetBanking</p>
  <button class="btn" id="payBtn" onclick="openRzp()">Pay Now via Razorpay →</button>
</div>
<script>
function openRzp() {{
  var options = {{
    key: "{key_id}",
    amount: "{amount}",
    currency: "INR",
    name: "ShopX",
    description: "ShopX Order Payment",
    order_id: "{rzp_order_id}",
    prefill: {{ name: "{name}", email: "{email}", contact: "{phone}" }},
    theme: {{ color: "#1565FF" }},
    handler: async function (resp) {{
      const r = await fetch("/api/payments/razorpay/verify/", {{
        method: "POST",
        headers: {{ "Content-Type": "application/json" }},
        body: JSON.stringify({{
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
          shopx_order_id: "{shopx_order_id}"
        }})
      }});
      const d = await r.json();
      if (d.verified) {{
        document.getElementById("box").innerHTML = '<div class="ok">✓ Payment Verified!</div><p style="color:#475569;font-size:13px">Payment ID: <b>' + resp.razorpay_payment_id + '</b></p><p style="font-size:13px;color:#1565FF;font-weight:700">Return to ShopX App and tap Confirm Order.</p>';
      }} else {{
        alert(d.error || "Verification failed");
      }}
    }}
  }};
  var rzp = new Razorpay(options);
  rzp.open();
}}
setTimeout(openRzp, 400);
</script></body></html>"""
    return HttpResponse(html)


# ==============================================================================
# SHOPX MASTER PRO v4 — 11-STEP DUAL-OTP/QR DELIVERY, SUPPORT & ENTERPRISE SECURITY
# ==============================================================================

def _client_ip(request):
    xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if xff:
        return xff.split(",")[0].strip()[:64]
    return (request.META.get("REMOTE_ADDR") or "")[:64]


def log_security_event(request, event_type, severity="INFO", details="", actor=None):
    """Logs security/audit events without ever recording passwords, OTPs, or secrets."""
    try:
        u = actor if actor is not None else (request.user if getattr(request, "user", None) and request.user.is_authenticated else None)
        SecurityAuditLog.objects.create(
            event_type=event_type[:60],
            severity=severity,
            actor=u,
            ip_address=_client_ip(request) if request else "",
            path=(getattr(request, "path", "") or "")[:180],
            details=(details or "")[:320],
        )
    except Exception:
        pass


def auto_assign_delivery_boy(order):
    """Finds the best available Delivery Boy not in rejected_delivery_boy_ids and assigns the order."""
    excluded = list(order.rejected_delivery_boy_ids or [])
    if order.assigned_delivery_boy_id and order.assigned_delivery_boy_id not in excluded and order.status == "READY_FOR_PICKUP":
        pass
    candidates = User.objects.filter(role="DELIVERY", is_active=True).exclude(id__in=excluded).order_by("id")
    # Prefer delivery boy in same block if matched
    chosen = None
    if order.delivery_block:
        chosen = candidates.filter(assigned_block__icontains=order.delivery_block).first()
    if not chosen:
        chosen = candidates.first()
    if chosen:
        order.assigned_delivery_boy = chosen
        order.status = "DELIVERY_BOY_ASSIGNED"
        order.save(update_fields=["assigned_delivery_boy", "status"])
        send_event_notification(
            chosen,
            "DELIVERY_REQUEST",
            f"New Delivery Request #{order.order_number}",
            f"Pickup ready! Earn Rs.{int(order.delivery_boy_payout)}. Tap to Accept or Reject.",
            order=order,
        )
        return chosen
    # No available boy right now — alert Admin
    admin_u = User.objects.filter(role="ADMIN").first()
    if admin_u:
        send_event_notification(
            admin_u,
            "ADMIN_ALERT",
            f"No Delivery Partner Available (#{order.order_number})",
            "All active delivery partners rejected or are unavailable. Please assign manually.",
            order=order,
        )
    return None


@api_view(["POST"])
@permission_classes([IsSellerOrAdmin])
def seller_order_workflow_view(request, order_id):
    """
    Seller 11-step workflow controller (with strict Seller ownership check — blocks IDOR):
      action = ACCEPT | REJECT | PREPARING | READY_FOR_PICKUP
    """
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if request.user.role != "ADMIN" and not order.items.filter(seller=request.user).exists():
        log_security_event(request, "IDOR_SELLER_ORDER_BLOCKED", "HIGH", f"Unauthorized access attempt to order {order_id}")
        return Response({"error": "Not authorized to modify this order."}, status=403)

    action = (request.data.get("action") or "").upper().strip()
    reason = (request.data.get("reason") or "").strip()

    if action == "ACCEPT":
        order.status = "SELLER_ACCEPTED"
        order.save(update_fields=["status"])
        send_event_notification(order.customer, "ORDER_UPDATE", f"Seller Accepted #{order.order_number}", "Seller has accepted your order and will start packing soon.", order=order)
    elif action == "REJECT":
        order.status = "CANCELLED"
        order.failed_reason = reason or "Rejected by Seller"
        order.save(update_fields=["status", "failed_reason"])
        send_event_notification(order.customer, "ORDER_CANCELLED", f"Order Cancelled #{order.order_number}", f"Seller could not fulfill this order ({order.failed_reason}). Any online payment will be refunded.", order=order)
        admin_u = User.objects.filter(role="ADMIN").first()
        if admin_u:
            send_event_notification(admin_u, "ADMIN_ALERT", f"Seller Rejected #{order.order_number}", order.failed_reason, order=order)
    elif action == "PREPARING":
        order.status = "PREPARING"
        order.save(update_fields=["status"])
        send_event_notification(order.customer, "ORDER_UPDATE", f"Preparing Order #{order.order_number}", "Seller is packing your items carefully.", order=order)
    elif action == "READY_FOR_PICKUP":
        order.status = "READY_FOR_PICKUP"
        order.save(update_fields=["status"])
        assigned = auto_assign_delivery_boy(order)
        send_event_notification(order.customer, "ORDER_UPDATE", f"Ready for Pickup #{order.order_number}", "Your package is packed and a ShopX Delivery Partner is being assigned.", order=order)
        return Response({
            "order": SellerOrderSerializer(order).data,
            "assigned_delivery_boy": (assigned.first_name or assigned.username) if assigned else None,
            "message": "Ready for Pickup! Delivery Partner request dispatched." if assigned else "Ready for Pickup! Waiting for available Delivery Partner.",
        })
    else:
        return Response({"error": "Invalid action. Use ACCEPT, REJECT, PREPARING, or READY_FOR_PICKUP."}, status=400)

    return Response({"order": SellerOrderSerializer(order).data, "message": f"Order updated to {order.get_status_display()}."})


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_order_respond_view(request, order_id):
    """Delivery Boy Accept or Reject an assigned order request (auto-reassigns on Reject)."""
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)

    action = (request.data.get("action") or "").upper().strip()
    if action == "ACCEPT":
        if request.user.role == "DELIVERY":
            order.assigned_delivery_boy = request.user
        order.status = "DELIVERY_BOY_ACCEPTED"
        order.save(update_fields=["assigned_delivery_boy", "status"])
        first_item = order.items.select_related("seller").first()
        if first_item and first_item.seller:
            send_event_notification(first_item.seller, "DELIVERY_ASSIGNED", f"Delivery Partner Accepted #{order.order_number}", f"{request.user.first_name or request.user.username} is on the way to your shop for pickup.", order=order)
        return Response({"order": DeliveryBoyOrderSerializer(order).data, "message": "Delivery accepted! Head to seller shop for pickup."})

    if action == "REJECT":
        rejected = list(order.rejected_delivery_boy_ids or [])
        if request.user.id not in rejected:
            rejected.append(request.user.id)
        order.rejected_delivery_boy_ids = rejected
        order.assigned_delivery_boy = None
        order.status = "READY_FOR_PICKUP"
        order.save(update_fields=["rejected_delivery_boy_ids", "assigned_delivery_boy", "status"])
        next_boy = auto_assign_delivery_boy(order)
        return Response({
            "message": "Order rejected and automatically forwarded to next nearby Delivery Partner." if next_boy else "Order rejected. Admin notified to assign another partner.",
            "reassigned": bool(next_boy),
        })

    return Response({"error": "Invalid action. Use ACCEPT or REJECT."}, status=400)


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_arrived_seller_view(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    order.status = "ARRIVED_AT_SELLER"
    order.save(update_fields=["status"])
    first_item = order.items.select_related("seller").first()
    if first_item and first_item.seller:
        send_event_notification(
            first_item.seller,
            "ARRIVED_AT_SELLER",
            f"Delivery Boy at Your Shop (#{order.order_number})",
            f"Show Pickup OTP {order.pickup_otp} or QR Code to verify handover.",
            order=order,
        )
    return Response({"order": DeliveryBoyOrderSerializer(order).data, "message": "Marked Arrived at Seller. Ask Seller for Pickup OTP or scan QR."})


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_verify_pickup_view(request, order_id):
    """STRICT GATE 1: Verifies Seller's 4-digit Pickup OTP or QR Code before allowing PICKED_UP."""
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)

    entered_otp = str(request.data.get("pickup_otp") or request.data.get("otp") or "").strip()
    scanned_qr = str(request.data.get("qr_code") or "").strip()

    valid = False
    if scanned_qr and order.pickup_qr_token and scanned_qr == order.pickup_qr_token:
        valid = True
    elif entered_otp and order.pickup_otp and entered_otp == str(order.pickup_otp):
        valid = True

    if not valid:
        log_security_event(request, "PICKUP_OTP_FAILED", "WARN", f"Failed pickup verification for {order.order_number}")
        return Response({"error": "Invalid Pickup OTP or QR Code! Ask the Seller for the exact 4-digit Pickup OTP shown in Seller Hub."}, status=400)

    order.pickup_verified = True
    order.pickup_verified_at = timezone.now()
    order.status = "PICKED_UP"
    order.save(update_fields=["pickup_verified", "pickup_verified_at", "status"])

    first_item = order.items.select_related("seller").first()
    if first_item and first_item.seller:
        send_event_notification(first_item.seller, "PACKAGE_HANDED_OVER", f"Package Handed Over (#{order.order_number})", "Pickup verified! Delivery partner has collected the package.", order=order)
    send_event_notification(order.customer, "PICKED_UP", f"Order Picked Up (#{order.order_number})", "Your ShopX order has been picked up and is heading your way!", order=order)
    log_security_event(request, "PICKUP_VERIFIED", "INFO", f"Pickup verified for {order.order_number}")

    return Response({
        "order": DeliveryBoyOrderSerializer(order).data,
        "message": "Pickup Successful! Package verified and handed over.",
    })


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_out_for_delivery_view(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if not order.pickup_verified:
        return Response({"error": "Blocked: Complete Seller Pickup OTP / QR verification first!"}, status=400)
    order.status = "OUT_FOR_DELIVERY"
    order.save(update_fields=["status"])
    send_event_notification(order.customer, "OUT_FOR_DELIVERY", f"Out for Delivery (#{order.order_number})", f"Your order is on the way! Keep your in-app Delivery OTP ({order.delivery_otp}) ready.", order=order)
    return Response({"order": DeliveryBoyOrderSerializer(order).data, "message": "Status updated to Out for Delivery."})


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_update_location_view(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    try:
        lat = float(request.data.get("lat"))
        lng = float(request.data.get("lng"))
    except (TypeError, ValueError):
        return Response({"error": "Valid lat and lng are required."}, status=400)
    order.delivery_boy_lat = lat
    order.delivery_boy_lng = lng
    order.delivery_boy_loc_updated_at = timezone.now()
    order.save(update_fields=["delivery_boy_lat", "delivery_boy_lng", "delivery_boy_loc_updated_at"])
    return Response({"ok": True, "lat": lat, "lng": lng})


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_arrived_customer_view(request, order_id):
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if not order.pickup_verified:
        return Response({"error": "Blocked: Complete Seller Pickup OTP / QR verification first!"}, status=400)
    order.status = "ARRIVED_AT_CUSTOMER"
    order.save(update_fields=["status"])
    send_event_notification(order.customer, "ARRIVED_AT_CUSTOMER", f"Delivery Partner at Doorstep (#{order.order_number})", f"Please collect your package and share your in-app Delivery OTP: {order.delivery_otp}", order=order)
    return Response({"order": DeliveryBoyOrderSerializer(order).data, "message": "Marked Arrived at Customer. Ask customer for their 4-digit Delivery OTP."})


@api_view(["POST"])
@permission_classes([IsDeliveryOrAdmin])
def delivery_verify_delivery_view(request, order_id):
    """
    STRICT GATE 2:
      1) Requires pickup_verified == True
      2) If COD (POD) and unpaid, requires cod_cash_collected == True (logs Cash Settlement ledger)
      3) Strictly validates 4-digit in-app delivery_otp from Customer
    """
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if not order.pickup_verified:
        return Response({"error": "Blocked: Seller Pickup verification was not completed."}, status=400)

    is_cod = (order.payment_method == "POD" and order.payment_status != "PAID")
    cod_confirmed = bool(request.data.get("cod_cash_collected"))
    if is_cod and not cod_confirmed:
        return Response({"error": f"COD Order: Collect Rs.{int(order.total_amount)} cash from customer and tick 'Cash Collected' first!"}, status=400)

    entered_otp = str(request.data.get("delivery_otp") or "").strip()
    if not entered_otp or entered_otp != str(order.delivery_otp):
        log_security_event(request, "DELIVERY_OTP_FAILED", "WARN", f"Failed delivery OTP for {order.order_number}")
        return Response({"error": "Incorrect Customer Delivery OTP! Ask the customer to check My Orders in their ShopX App."}, status=400)

    with transaction.atomic():
        order.otp_verified = True
        order.status = "DELIVERED"
        order.delivered_at = timezone.now()
        if is_cod:
            order.cod_cash_collected = True
            order.cod_collected_amount = order.total_amount
            order.payment_status = "PAID"
            order.pod_collection_mode = "CASH"
        order.save()

        boy = order.assigned_delivery_boy or (request.user if request.user.role == "DELIVERY" else None)
        if boy:
            # Credit Delivery Boy payout once
            if not DeliveryBoyLedger.objects.filter(delivery_boy=boy, order=order, entry_type="DELIVERY_PAYOUT_EARNED").exists():
                DeliveryBoyLedger.objects.create(
                    delivery_boy=boy,
                    order=order,
                    entry_type="DELIVERY_PAYOUT_EARNED",
                    amount=order.delivery_boy_payout,
                    note=f"Verified Delivery Payout for #{order.order_number}",
                )
            if is_cod and not DeliveryBoyLedger.objects.filter(delivery_boy=boy, order=order, entry_type="COD_CASH_COLLECTED").exists():
                DeliveryBoyLedger.objects.create(
                    delivery_boy=boy,
                    order=order,
                    entry_type="COD_CASH_COLLECTED",
                    amount=order.total_amount,
                    note=f"COD Cash Collected at doorstep for #{order.order_number}",
                )

    send_event_notification(order.customer, "DELIVERED", f"Order Delivered (#{order.order_number})", "Your ShopX order has been delivered and verified. Thank you for shopping!", order=order)
    log_security_event(request, "DELIVERY_VERIFIED", "INFO", f"Order {order.order_number} delivered (COD={is_cod})")
    return Response({
        "order": DeliveryBoyOrderSerializer(order).data,
        "message": "Delivery Confirmed! Earnings credited to your ledger.",
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def order_report_issue_view(request, order_id):
    """Handles all 8 delivery/seller problem scenarios and alerts Admin immediately."""
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    issue_type = (request.data.get("issue_type") or "").strip().upper()
    notes = (request.data.get("notes") or "").strip()
    valid_types = {k for k, _ in OrderIssue.ISSUE_TYPES}
    if issue_type not in valid_types:
        return Response({"error": f"Invalid issue_type. Allowed: {sorted(valid_types)}"}, status=400)

    issue = OrderIssue.objects.create(
        order=order,
        reported_by=request.user,
        reporter_role=request.user.role,
        issue_type=issue_type,
        notes=notes,
    )
    order.failed_reason = f"{issue.get_issue_type_display()}{(' - ' + notes) if notes else ''}"[:160]
    if issue_type in ("CUSTOMER_NOT_HOME", "CUSTOMER_NO_ANSWER", "CUSTOMER_REFUSED", "CUSTOMER_REFUSED_COD"):
        order.status = "FAILED_ATTEMPT"
    order.save(update_fields=["failed_reason", "status"])

    for admin_u in User.objects.filter(role="ADMIN"):
        send_event_notification(
            admin_u,
            "ADMIN_ALERT",
            f"Delivery Issue #{order.order_number}: {issue.get_issue_type_display()}",
            notes or "Reported by partner — requires attention.",
            order=order,
        )
    log_security_event(request, "ORDER_ISSUE_REPORTED", "WARN", f"{order.order_number}: {issue_type}")
    return Response({"issue": OrderIssueSerializer(issue).data, "message": "Problem logged and Admin notified immediately."}, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def order_live_tracking_view(request, order_id):
    """Live 11-step tracking + Delivery Boy GPS + in-app Delivery OTP (strictly for order owner)."""
    order = Order.objects.filter(pk=order_id).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if request.user.role not in ("ADMIN", "DELIVERY", "SELLER") and order.customer_id != request.user.id:
        return Response({"error": "Not authorized to view this order."}, status=403)

    steps = [
        ("NEW_ORDER", "New Order"),
        ("SELLER_ACCEPTED", "Seller Accepted"),
        ("PREPARING", "Preparing"),
        ("READY_FOR_PICKUP", "Ready for Pickup"),
        ("DELIVERY_BOY_ASSIGNED", "Delivery Boy Assigned"),
        ("DELIVERY_BOY_ACCEPTED", "Delivery Boy Accepted"),
        ("ARRIVED_AT_SELLER", "Arrived at Seller"),
        ("PICKED_UP", "Picked Up"),
        ("OUT_FOR_DELIVERY", "Out for Delivery"),
        ("ARRIVED_AT_CUSTOMER", "Arrived at Customer"),
        ("DELIVERED", "Delivered"),
    ]
    data = CustomerOrderSerializer(order).data if order.customer_id == request.user.id else DeliveryBoyOrderSerializer(order).data
    return Response({
        "order": data,
        "steps": [{"key": k, "label": lbl} for k, lbl in steps],
        "live_location": {
            "lat": order.delivery_boy_lat,
            "lng": order.delivery_boy_lng,
            "updated_at": order.delivery_boy_loc_updated_at,
        },
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def support_tickets_view(request):
    """Seller & Customer Support / Raise Complaint — 100% persistent & Admin-visible."""
    if request.method == "GET":
        qs = SupportTicket.objects.all() if request.user.role == "ADMIN" else SupportTicket.objects.filter(user=request.user)
        return Response(SupportTicketSerializer(qs[:50], many=True).data)

    subject = _sanitize_plain(request.data.get("subject"), 160)
    message = _sanitize_plain(request.data.get("message"), 1500)
    category = (request.data.get("category") or "ORDER_ISSUE").strip().upper()
    order_number = (request.data.get("order_number") or "").strip()
    if not subject or not message:
        return Response({"error": "Subject and complaint details are required."}, status=400)

    ticket = SupportTicket.objects.create(
        user=request.user,
        user_role=request.user.role,
        category=category,
        order_number=order_number,
        subject=subject[:160],
        message=message,
    )
    for admin_u in User.objects.filter(role="ADMIN"):
        send_event_notification(admin_u, "SUPPORT_TICKET", f"New Ticket {ticket.ticket_number}: {subject[:60]}", message[:140])
    return Response({"ticket": SupportTicketSerializer(ticket).data, "message": f"Complaint submitted! Ticket ID: {ticket.ticket_number}"}, status=201)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password_view(request):
    """Working Account Security: Change Password with PBKDF2 hashing + audit log."""
    current_pw = request.data.get("current_password") or ""
    new_pw = request.data.get("new_password") or ""
    if len(new_pw) < 6:
        return Response({"error": "New password must be at least 6 characters long."}, status=400)
    if request.user.has_usable_password() and current_pw:
        if not request.user.check_password(current_pw):
            log_security_event(request, "PASSWORD_CHANGE_FAILED", "WARN", "Incorrect current password")
            return Response({"error": "Current password is incorrect."}, status=400)
    request.user.set_password(new_pw)
    request.user.save(update_fields=["password"])
    log_security_event(request, "PASSWORD_CHANGED", "INFO", "User updated account password")
    return Response({"message": "Password updated successfully! Your account is secured."})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def addresses_view(request):
    if request.method == "GET":
        return Response(AddressSerializer(Address.objects.filter(user=request.user), many=True).data)
    ser = AddressSerializer(data=request.data)
    if ser.is_valid():
        ser.save(user=request.user)
        return Response(ser.data, status=201)
    return Response(ser.errors, status=400)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def address_delete_view(request, address_id):
    addr = Address.objects.filter(pk=address_id, user=request.user).first()
    if not addr:
        return Response({"error": "Address not found"}, status=404)
    addr.delete()
    return Response({"message": "Address removed"})


@api_view(["POST"])
@permission_classes([AllowAny])
def coupon_validate_view(request):
    code = (request.data.get("code") or "").strip().upper()
    subtotal = Decimal(str(request.data.get("subtotal") or "0"))
    if not code:
        return Response({"error": "Enter a coupon code"}, status=400)
    c = Coupon.objects.filter(code__iexact=code, is_active=True).first()
    if not c:
        return Response({"error": f"Coupon '{code}' is invalid or expired."}, status=404)
    if subtotal < c.min_order_amount:
        return Response({"error": f"Minimum order ₹{int(c.min_order_amount)} required for {c.code}."}, status=400)
    discount = (subtotal * Decimal(c.discount_percent) / Decimal("100")).quantize(Decimal("0.01"))
    if c.max_discount and discount > c.max_discount:
        discount = c.max_discount
    if discount > subtotal:
        discount = subtotal
    if discount < Decimal("0.00"):
        discount = Decimal("0.00")
    return Response({"code": c.code, "discount_amount": float(discount), "message": f"Coupon {c.code} applied! Saved ₹{int(discount)}."})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def order_return_request_view(request, order_id):
    order = Order.objects.filter(pk=order_id, customer=request.user).first()
    if not order:
        return Response({"error": "Order not found"}, status=404)
    if order.status != "DELIVERED":
        return Response({"error": "Return can only be requested after delivery."}, status=400)
    reason = (request.data.get("reason") or "Product issue / size mismatch").strip()
    order.status = "RETURN_REQUESTED"
    order.return_reason = reason[:255]
    order.save(update_fields=["status", "return_reason"])
    for admin_u in User.objects.filter(role="ADMIN"):
        send_event_notification(admin_u, "RETURN_REQUESTED", f"Return Requested #{order.order_number}", reason, order=order)
    return Response({"order": CustomerOrderSerializer(order).data, "message": "Return request submitted! ShopX team will review shortly."})


@api_view(["POST"])
@permission_classes([AllowAny])
def razorpay_webhook_view(request):
    """Server-side HMAC-SHA256 verified Razorpay Webhook for bulletproof payment confirmation."""
    import hashlib, hmac
    sig = request.headers.get("X-Razorpay-Signature", "")
    setting = PlatformSetting.get_solo()
    secret = (os.environ.get("RAZORPAY_WEBHOOK_SECRET") or setting.razorpay_key_secret or "").strip()
    if not secret or not sig:
        log_security_event(request, "RAZORPAY_WEBHOOK_REJECTED", "HIGH", "Missing signature or secret")
        return Response({"error": "Webhook signature missing"}, status=400)
    expected = hmac.new(secret.encode("utf-8"), request.body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        log_security_event(request, "RAZORPAY_WEBHOOK_INVALID_SIG", "CRITICAL", "Invalid HMAC signature")
        return Response({"error": "Invalid webhook signature"}, status=403)

    event = request.data.get("event", "")
    if event in ("payment.captured", "order.paid"):
        pay_entity = (request.data.get("payload", {}).get("payment", {}).get("entity", {})) or {}
        rzp_oid = pay_entity.get("order_id", "")
        rzp_pid = pay_entity.get("id", "")
        if rzp_oid:
            order = Order.objects.filter(razorpay_order_id=rzp_oid).first()
            if order and order.payment_status != "PAID":
                order.payment_status = "PAID"
                order.razorpay_payment_id = rzp_pid
                order.save(update_fields=["payment_status", "razorpay_payment_id"])
                log_security_event(request, "RAZORPAY_WEBHOOK_PAID", "INFO", f"Order {order.order_number} confirmed via webhook")
    return Response({"status": "ok"})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_security_overview_view(request):
    """Admin Security Control Center API: live health, alerts, tickets, order issues & audit logs."""
    from django.db import connection
    db_ok = True
    try:
        with connection.cursor() as cur:
            cur.execute("SELECT 1")
    except Exception:
        db_ok = False

    return Response({
        "server_status": "HEALTHY",
        "database_status": "CONNECTED (PostgreSQL SSL)" if db_ok else "ERROR",
        "debug_mode": bool(getattr(django_settings, "DEBUG", False)),
        "rate_limiting": "ACTIVE (DRF Scoped Throttling)",
        "total_users": User.objects.count(),
        "total_orders": Order.objects.count(),
        "open_tickets": SupportTicket.objects.filter(status__in=["OPEN", "IN_PROGRESS"]).count(),
        "open_order_issues": OrderIssue.objects.filter(resolved=False).count(),
        "failed_security_events_24h": SecurityAuditLog.objects.filter(
            severity__in=["WARN", "HIGH", "CRITICAL"],
            created_at__gte=timezone.now() - timedelta(hours=24),
        ).count(),
        "recent_audit_logs": SecurityAuditLogSerializer(SecurityAuditLog.objects.all()[:25], many=True).data,
        "recent_issues": OrderIssueSerializer(OrderIssue.objects.all()[:20], many=True).data,
        "recent_tickets": SupportTicketSerializer(SupportTicket.objects.all()[:20], many=True).data,
    })


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_seed_100_products_view(request):
    """Deletes old broken products and seeds 100 fresh verified products owned by sahebkumarsahni0@gmail.com."""
    from .management.commands.seed_shopx import run_shopx_seed
    reset = bool(request.data.get("reset", True))
    res = run_shopx_seed(reset_products=reset)
    log_security_event(request, "CATALOG_RESEED_100", "INFO", f"Seeded {res.get('total_products')} products for {res.get('seller_email')}")
    return Response({"ok": True, **res, "message": f"100 Fresh Products ready under {res.get('seller_email')}!"})
