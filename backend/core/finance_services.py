from decimal import Decimal, ROUND_HALF_UP
from .models import (
    DeliveryBoyLedger,
    Notification,
    OrderChargeLineItem,
    OrderCommissionSnapshot,
    PlatformSetting,
    SellerSubscription,
    SellerWallet,
    ServiceableZone,
    WalletLedger,
)


def _q2(val: Decimal) -> Decimal:
    return Decimal(val).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def send_event_notification(user, event_type: str, title: str, body: str, order=None):
    """Saves In-App notification (₹0 cost) and dispatches FCM Push when configured in Admin Settings."""
    if not user:
        return None
    setting = PlatformSetting.get_solo()
    channel = "PUSH_AND_INAPP" if setting.push_enabled else "INAPP"
    return Notification.objects.create(
        user=user,
        order=order,
        event_type=event_type,
        title=title,
        body=body,
        channel=channel,
    )


def calculate_delivery_quote(pincode: str, order_subtotal: Decimal, has_food: bool = False):
    """
    Computes Motihari 2-day delivery eligibility, customer delivery fee (based on address & order value),
    and Delivery Boy payout (₹35 base + zone bonus + high-value order bonus).
    """
    setting = PlatformSetting.get_solo()
    zone = ServiceableZone.objects.filter(pincode=str(pincode).strip(), is_active=True).first()

    if not zone:
        return {
            "serviceable": False,
            "message": "Currently delivering across Motihari (East Champaran) district pincodes only.",
            "sla_days": 2,
            "customer_delivery_fee": Decimal("0.00"),
            "delivery_boy_payout": setting.default_delivery_boy_payout,
            "block_name": "",
        }

    if has_food and not zone.supports_1hr_food:
        return {
            "serviceable": False,
            "message": "1-Hour Food delivery abhi sirf Bijulpur aur Mahanwa ke aas-paas ke gaon (PIN 845435, 845437) me uplabdh hai.",
            "sla_days": 0,
            "sla_text": "Not available in this pincode",
            "customer_delivery_fee": Decimal("0.00"),
            "delivery_boy_payout": setting.default_delivery_boy_payout,
            "block_name": zone.block_name,
        }

    # Customer delivery fee: free above zone threshold, else zone fee (₹35+ based on address)
    if order_subtotal >= zone.free_delivery_min_order:
        cust_fee = Decimal("0.00")
    else:
        cust_fee = zone.customer_delivery_fee

    # Delivery Boy payout: fixed ₹35 base + rural/outer zone bonus + high-value order bonus
    boy_payout = zone.delivery_boy_base_payout + zone.delivery_boy_extra_bonus
    if order_subtotal >= setting.high_value_order_threshold:
        boy_payout += setting.high_value_boy_bonus

    return {
        "serviceable": True,
        "message": (
            f"⚡ 1-Hour Express Food Delivery in {zone.block_name} ({zone.local_villages or 'Bijulpur & Mahanwa'})"
            if has_food else f"Fast Delivery in {zone.block_name}, Motihari within {zone.sla_days} Days"
        ),
        "sla_text": "Within 1 Hour (Bijulpur & Mahanwa Express)" if has_food else f"Within {zone.sla_days} Days (Motihari Express)",
        "sla_days": zone.sla_days,
        "block_name": zone.block_name,
        "is_town": zone.is_town,
        "customer_delivery_fee": _q2(cust_fee),
        "free_delivery_min_order": _q2(zone.free_delivery_min_order),
        "delivery_boy_payout": _q2(boy_payout),
    }


def create_commission_snapshot_and_ledger(order):
    """
    Locks Immutable OrderCommissionSnapshot + separate OrderChargeLineItems (Shipping, Tax, Gateway Fee, Other)
    and credits SellerWallet.pending_balance.
    """
    setting = PlatformSetting.get_solo()
    first_item = order.items.select_related("seller", "product__category").first()
    seller = first_item.seller if first_item else None

    has_sub = SellerSubscription.has_active_pass(seller)
    if has_sub:
        rate = Decimal("0.00")
    else:
        rate = setting.platform_commission_percent
        if first_item and first_item.product and first_item.product.category and first_item.product.category.commission_percent is not None:
            rate = first_item.product.category.commission_percent

    product_price = _q2(order.product_subtotal)
    seller_discount = _q2(order.discount_amount)
    commission_base = max(Decimal("0.00"), product_price - seller_discount)
    shopx_commission = Decimal("0.00") if has_sub else _q2((commission_base * rate) / Decimal("100"))
    seller_gross_share = _q2(commission_base - shopx_commission)

    # Separate Line Items (₹0 seller deductions when 7-Day ₹599 Subscription is active!)
    gst_on_comm = Decimal("0.00") if has_sub else _q2((shopx_commission * setting.gst_on_commission_percent) / Decimal("100"))
    gateway_fee = Decimal("0.00") if (has_sub or order.payment_method == "POD") else _q2((order.total_amount * setting.payment_gateway_fee_percent) / Decimal("100"))
    shipping_seller_share = Decimal("0.00") if (has_sub or order.delivery_fee > 0) else _q2(order.delivery_boy_payout)

    total_seller_deductions = _q2(gst_on_comm + gateway_fee + shipping_seller_share)
    seller_net_payable = _q2(max(Decimal("0.00"), seller_gross_share - total_seller_deductions))

    snapshot = OrderCommissionSnapshot.objects.create(
        order=order,
        seller=seller,
        product_price=product_price,
        seller_discount=seller_discount,
        applied_commission_rate=rate,
        shopx_commission_amount=shopx_commission,
        seller_gross_share=seller_gross_share,
        total_line_item_deductions=total_seller_deductions,
        seller_net_payable=seller_net_payable,
        subscription_zero_deduction=has_sub,
    )

    OrderChargeLineItem.objects.create(
        snapshot=snapshot,
        charge_type="SHIPPING_FEE",
        label="Motihari 2-Day Delivery Fee",
        amount=order.delivery_fee if order.delivery_fee > 0 else shipping_seller_share,
        charged_to="CUSTOMER" if order.delivery_fee > 0 else "SELLER",
    )
    OrderChargeLineItem.objects.create(
        snapshot=snapshot,
        charge_type="TAX_GST",
        label=f"GST on Commission ({setting.gst_on_commission_percent}%)",
        amount=gst_on_comm,
        charged_to="SELLER",
    )
    OrderChargeLineItem.objects.create(
        snapshot=snapshot,
        charge_type="PAYMENT_GATEWAY_FEE",
        label="Online Payment Gateway Fee" if gateway_fee > 0 else "Pay on Delivery (₹0 Gateway Fee)",
        amount=gateway_fee,
        charged_to="SELLER",
    )

    if seller:
        wallet, _ = SellerWallet.objects.get_or_create(seller=seller)
        wallet.pending_balance = _q2(wallet.pending_balance + seller_net_payable)
        wallet.total_earned = _q2(wallet.total_earned + seller_net_payable)
        wallet.save()
        WalletLedger.objects.create(
            seller=seller,
            order=order,
            entry_type="ORDER_CREDIT_PENDING",
            amount=seller_net_payable,
            note=f"Order #{order.order_number} (Rate locked at {rate}%, Comm ₹{shopx_commission})",
        )

    return snapshot


def process_refund_reversal(order):
    """Reverses Seller wallet & ShopX commission strictly from the locked OrderCommissionSnapshot."""
    snapshot = getattr(order, "commission_snapshot", None)
    if not snapshot or snapshot.is_reversed_on_refund:
        return False

    seller = snapshot.seller
    if seller:
        wallet, _ = SellerWallet.objects.get_or_create(seller=seller)
        if snapshot.is_settled_to_available:
            wallet.available_balance = _q2(wallet.available_balance - snapshot.seller_net_payable)
        else:
            wallet.pending_balance = _q2(max(Decimal("0.00"), wallet.pending_balance - snapshot.seller_net_payable))
        wallet.save()

        WalletLedger.objects.create(
            seller=seller,
            order=order,
            entry_type="REFUND_REVERSAL",
            amount=-snapshot.seller_net_payable,
            note=f"Refund reversal for #{order.order_number} from locked snapshot",
        )
        WalletLedger.objects.create(
            seller=seller,
            order=order,
            entry_type="COMMISSION_REVERSAL",
            amount=snapshot.shopx_commission_amount,
            note=f"ShopX commission ₹{snapshot.shopx_commission_amount} reversed on refund",
        )

    snapshot.is_reversed_on_refund = True
    snapshot.save()
    order.status = "REFUNDED"
    order.save()

    send_event_notification(
        order.customer,
        "REFUND_INITIATED",
        f"Refund Initiated for #{order.order_number}",
        f"Your refund of ₹{order.total_amount} has been initiated and commission adjusted.",
        order=order,
    )
    return True


def record_delivery_completion(order, delivery_boy, pod_mode="NONE", upi_utr=""):
    """Records delivery boy ₹35+ earning & COD cash-in-hand (only when Cash collected, NOT Company UPI QR)."""
    if pod_mode == "CASH":
        DeliveryBoyLedger.objects.create(
            delivery_boy=delivery_boy,
            order=order,
            entry_type="COD_CASH_COLLECTED",
            amount=order.total_amount,
            note=f"Cash collected at doorstep for #{order.order_number}",
        )
    DeliveryBoyLedger.objects.create(
        delivery_boy=delivery_boy,
        order=order,
        entry_type="DELIVERY_PAYOUT_EARNED",
        amount=order.delivery_boy_payout,
        note=f"Delivery payout ₹{order.delivery_boy_payout} for #{order.order_number} ({order.delivery_block})",
    )
