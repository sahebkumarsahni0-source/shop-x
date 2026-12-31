import random
import uuid
from decimal import Decimal
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    ROLE_CHOICES = (
        ("CUSTOMER", "Customer"),
        ("SELLER", "Seller"),
        ("DELIVERY", "Delivery Partner"),
        ("ADMIN", "Admin"),
    )
    phone = models.CharField(max_length=20, blank=True, db_index=True)
    role = models.CharField(max_length=16, choices=ROLE_CHOICES, default="CUSTOMER")
    avatar_url = models.URLField(blank=True)
    fcm_token = models.TextField(blank=True)
    height_cm = models.PositiveIntegerField(null=True, blank=True)
    weight_kg = models.PositiveIntegerField(null=True, blank=True)

    # Seller fields
    shop_name = models.CharField(max_length=120, blank=True)
    shop_address = models.CharField(max_length=255, blank=True)
    gst_number = models.CharField(max_length=32, blank=True)
    bank_account = models.CharField(max_length=40, blank=True)
    ifsc_code = models.CharField(max_length=20, blank=True)
    is_verified_seller = models.BooleanField(default=False)
    seller_approval_status = models.CharField(max_length=20, default="APPROVED", help_text="PENDING, APPROVED, REJECTED")

    # Delivery Partner fields
    assigned_block = models.CharField(max_length=80, blank=True, help_text="e.g. Motihari Town, Turkauliya")
    vehicle_number = models.CharField(max_length=30, blank=True)
    is_available_for_delivery = models.BooleanField(default=True)
    referral_code = models.CharField(max_length=16, blank=True, db_index=True)
    reward_coins = models.PositiveIntegerField(default=25)

    def __str__(self):
        return f"{self.username} ({self.role})"


class ServiceableZone(models.Model):
    """Motihari (East Champaran) district pincodes & blocks with 2-day delivery SLA and payout rules."""
    pincode = models.CharField(max_length=10, unique=True)
    block_name = models.CharField(max_length=100)
    district = models.CharField(max_length=80, default="East Champaran (Motihari)")
    state = models.CharField(max_length=60, default="Bihar")
    is_town = models.BooleanField(default=False)
    sla_days = models.PositiveIntegerField(default=2)
    customer_delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("35.00"))
    free_delivery_min_order = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("499.00"))
    delivery_boy_base_payout = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("35.00"))
    delivery_boy_extra_bonus = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    supports_1hr_food = models.BooleanField(default=False, help_text="1-Hour Food delivery (Bijulpur & Mahanwa area)")
    local_villages = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["pincode"]

    def __str__(self):
        return f"{self.pincode} - {self.block_name}"


class Address(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="addresses")
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    line1 = models.CharField(max_length=255)
    landmark = models.CharField(max_length=120, blank=True)
    block = models.CharField(max_length=80, blank=True)
    city = models.CharField(max_length=80, default="Motihari")
    state = models.CharField(max_length=80, default="Bihar")
    pincode = models.CharField(max_length=12)
    is_default = models.BooleanField(default=False)


class Category(models.Model):
    name = models.CharField(max_length=80)
    slug = models.SlugField(unique=True)
    icon_name = models.CharField(max_length=50, default="grid-outline")
    image_url = models.URLField(blank=True)
    commission_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    is_fashion = models.BooleanField(default=False)
    is_footwear = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name


class HomeBanner(models.Model):
    """Admin-editable Home Screen top offer banners (e.g. Mega Sale UP TO 70% OFF)."""
    TARGET_TYPES = (
        ("CATEGORY", "Category"),
        ("PRODUCT", "Product"),
        ("FLASH_DEAL", "Flash Deal"),
        ("URL", "Custom URL"),
    )
    title = models.CharField(max_length=100, default="Mega Sale")
    discount_text = models.CharField(max_length=60, default="UP TO 70% OFF")
    subtitle = models.CharField(max_length=140, blank=True)
    image_url = models.URLField(blank=True)
    bg_color_start = models.CharField(max_length=20, default="#1565FF")
    bg_color_end = models.CharField(max_length=20, default="#2563EB")
    button_text = models.CharField(max_length=40, default="Shop Now")
    target_type = models.CharField(max_length=20, choices=TARGET_TYPES, default="CATEGORY")
    target_value = models.CharField(max_length=120, blank=True)
    start_date = models.DateTimeField(null=True, blank=True)
    end_date = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "-updated_at"]

    def is_live_now(self):
        if not self.is_active:
            return False
        now = timezone.now()
        if self.start_date and now < self.start_date:
            return False
        if self.end_date and now > self.end_date:
            return False
        return True


class Product(models.Model):
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name="products")
    title = models.CharField(max_length=180)
    brand = models.CharField(max_length=80, blank=True)
    description = models.TextField(blank=True)
    highlights = models.JSONField(default=list, blank=True)
    warranty_text = models.CharField(max_length=80, blank=True, default="")
    mrp = models.DecimalField(max_digits=10, decimal_places=2)
    selling_price = models.DecimalField(max_digits=10, decimal_places=2)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    stock = models.PositiveIntegerField(default=10)
    rating = models.DecimalField(max_digits=3, decimal_places=1, default=4.5)
    review_count = models.PositiveIntegerField(default=120)
    thumbnail_url = models.URLField(blank=True)
    images = models.JSONField(default=list, blank=True)
    sizes = models.JSONField(default=list, blank=True)
    colors = models.JSONField(default=list, blank=True)
    garment_type = models.CharField(max_length=30, blank=True)
    supports_foot_scanner = models.BooleanField(default=False)
    supports_cloth_tryon = models.BooleanField(default=False)
    is_approved = models.BooleanField(default=True)
    is_flash_deal = models.BooleanField(default=False)
    is_best_offer = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def discount_percent(self):
        if self.mrp and self.mrp > 0:
            return int(round(((self.mrp - self.selling_price) / self.mrp) * 100))
        return 0

    def __str__(self):
        return self.title


class WishlistItem(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="wishlist")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "product")


class CartItem(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="cart_items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    selected_size = models.CharField(max_length=20, blank=True)
    selected_color = models.CharField(max_length=30, blank=True)
    quantity = models.PositiveIntegerField(default=1)


class Coupon(models.Model):
    code = models.CharField(max_length=30, unique=True)
    discount_percent = models.PositiveIntegerField(default=10)
    max_discount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("500.00"))
    min_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("499.00"))
    is_active = models.BooleanField(default=True)


class Order(models.Model):
    STATUS_CHOICES = (
        ("NEW_ORDER", "New Order"),
        ("PLACED", "Order Placed"),
        ("CONFIRMED", "Order Confirmed"),
        ("SELLER_ACCEPTED", "Seller Accepted"),
        ("PREPARING", "Preparing"),
        ("PACKED", "Packed & Ready"),
        ("READY_FOR_PICKUP", "Ready for Pickup"),
        ("PICKUP_SCHEDULED", "Pickup Scheduled"),
        ("DELIVERY_BOY_ASSIGNED", "Delivery Boy Assigned"),
        ("DELIVERY_BOY_ACCEPTED", "Delivery Boy Accepted"),
        ("ARRIVED_AT_SELLER", "Arrived at Seller"),
        ("PICKED_UP", "Picked Up"),
        ("OUT_FOR_DELIVERY", "Out for Delivery"),
        ("ARRIVED_AT_CUSTOMER", "Arrived at Customer"),
        ("DELIVERED", "Delivered"),
        ("FAILED_ATTEMPT", "Delivery Failed Attempt"),
        ("CANCELLED", "Cancelled"),
        ("RETURN_REQUESTED", "Return Requested"),
        ("RETURN_APPROVED", "Return Approved"),
        ("REFUNDED", "Refunded"),
    )
    PAYMENT_METHODS = (
        ("UPI", "UPI Online"),
        ("CARD", "Credit / Debit Card"),
        ("WALLET", "Wallet"),
        ("NETBANKING", "Net Banking"),
        ("POD", "Pay on Delivery (Cash / UPI QR)"),
    )
    POD_COLLECTION_MODES = (
        ("NONE", "Prepaid / Not Collected"),
        ("CASH", "Collected Cash at Doorstep"),
        ("COMPANY_UPI_QR", "Paid via ShopX Official UPI QR"),
    )

    order_number = models.CharField(max_length=32, unique=True, editable=False)
    invoice_number = models.CharField(max_length=40, unique=True, editable=False)
    customer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders")
    assigned_delivery_boy = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_deliveries"
    )
    shipping_address = models.JSONField(default=dict)
    delivery_pincode = models.CharField(max_length=12, blank=True)
    delivery_block = models.CharField(max_length=80, blank=True)

    # ₹0-Cost In-App Delivery OTP (shown only in Customer app, NEVER on shipping label or delivery boy API)
    delivery_otp = models.CharField(max_length=6, editable=False)
    otp_verified = models.BooleanField(default=False)

    # Strict Seller-to-Delivery-Boy In-App Pickup OTP & QR Gate (NEVER exposed to Delivery Boy API)
    pickup_otp = models.CharField(max_length=6, blank=True, default="")
    pickup_qr_token = models.CharField(max_length=80, blank=True, default="")
    pickup_verified = models.BooleanField(default=False)
    pickup_verified_at = models.DateTimeField(null=True, blank=True)
    rejected_delivery_boy_ids = models.JSONField(default=list, blank=True)

    # Live Delivery Tracking & COD Collection Confirmation
    delivery_boy_lat = models.FloatField(null=True, blank=True)
    delivery_boy_lng = models.FloatField(null=True, blank=True)
    delivery_boy_loc_updated_at = models.DateTimeField(null=True, blank=True)
    cod_cash_collected = models.BooleanField(default=False)
    cod_collected_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    idempotency_key = models.CharField(max_length=80, blank=True, default="", db_index=True)
    return_reason = models.CharField(max_length=255, blank=True, default="")

    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHODS, default="UPI")
    payment_status = models.CharField(max_length=24, default="PENDING")
    pod_collection_mode = models.CharField(max_length=24, choices=POD_COLLECTION_MODES, default="NONE")
    pod_upi_utr = models.CharField(max_length=80, blank=True)
    razorpay_order_id = models.CharField(max_length=80, blank=True)
    razorpay_payment_id = models.CharField(max_length=80, blank=True)

    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="CONFIRMED")
    delivery_partner_name = models.CharField(max_length=80, default="ShopX Motihari Express")
    estimated_delivery = models.CharField(max_length=60, default="Within 2 Days (Motihari Express)")
    delivery_boy_payout = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("35.00"))
    failed_reason = models.CharField(max_length=160, blank=True)

    total_mrp = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    product_subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = f"SX{timezone.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:4].upper()}"
        if not self.invoice_number:
            self.invoice_number = f"INV-{self.order_number}"
        if not self.delivery_otp:
            self.delivery_otp = str(random.randint(1000, 9999))
        if not self.pickup_otp:
            self.pickup_otp = str(random.randint(1000, 9999))
        if not self.pickup_qr_token:
            self.pickup_qr_token = f"SHOPX-PICKUP:{self.order_number}:{self.pickup_otp}"
        super().save(*args, **kwargs)


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True)
    seller = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="sold_items")
    title = models.CharField(max_length=180)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(default=1)
    selected_size = models.CharField(max_length=20, blank=True)
    selected_color = models.CharField(max_length=30, blank=True)


class OrderCommissionSnapshot(models.Model):
    """
    IMMUTABLE financial snapshot locked at order creation.
    Later Admin commission rate changes NEVER affect historical orders or refund reversals.
    """
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="commission_snapshot")
    seller = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="commission_snapshots")
    product_price = models.DecimalField(max_digits=10, decimal_places=2)
    seller_discount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    applied_commission_rate = models.DecimalField(max_digits=5, decimal_places=2)
    shopx_commission_amount = models.DecimalField(max_digits=10, decimal_places=2)
    seller_gross_share = models.DecimalField(max_digits=10, decimal_places=2)
    total_line_item_deductions = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    seller_net_payable = models.DecimalField(max_digits=10, decimal_places=2)
    is_settled_to_available = models.BooleanField(default=False)
    is_reversed_on_refund = models.BooleanField(default=False)
    subscription_zero_deduction = models.BooleanField(default=False)
    locked_at = models.DateTimeField(auto_now_add=True)


class OrderChargeLineItem(models.Model):
    """Separate line items for Shipping, Taxes, Gateway Fee, and Other Charges."""
    CHARGE_TYPES = (
        ("SHIPPING_FEE", "Shipping / Delivery Charge"),
        ("TAX_GST", "Tax / GST"),
        ("PAYMENT_GATEWAY_FEE", "Payment Gateway Fee"),
        ("OTHER_CHARGE", "Other Platform / Handling Charge"),
    )
    CHARGED_TO = (
        ("SELLER", "Seller"),
        ("CUSTOMER", "Customer"),
        ("PLATFORM", "Platform"),
    )
    snapshot = models.ForeignKey(OrderCommissionSnapshot, on_delete=models.CASCADE, related_name="charge_items")
    charge_type = models.CharField(max_length=30, choices=CHARGE_TYPES)
    label = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    charged_to = models.CharField(max_length=16, choices=CHARGED_TO, default="SELLER")


class SellerWallet(models.Model):
    seller = models.OneToOneField(User, on_delete=models.CASCADE, related_name="wallet")
    pending_balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    available_balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_earned = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_withdrawn = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    updated_at = models.DateTimeField(auto_now=True)


class WalletLedger(models.Model):
    ENTRY_TYPES = (
        ("ORDER_CREDIT_PENDING", "Order Net Earning (Pending)"),
        ("SETTLEMENT_RELEASE", "Moved Pending → Available"),
        ("REFUND_REVERSAL", "Refund / Return Deduction"),
        ("COMMISSION_REVERSAL", "Commission Reversal on Refund"),
        ("PAYOUT_DEBIT", "Seller Bank/UPI Payout"),
    )
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="wallet_ledger")
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True)
    entry_type = models.CharField(max_length=30, choices=ENTRY_TYPES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    note = models.CharField(max_length=200, blank=True)
    utr_number = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class DeliveryBoyLedger(models.Model):
    ENTRY_TYPES = (
        ("COD_CASH_COLLECTED", "COD Cash Collected from Customer"),
        ("ADMIN_CASH_HANDOVER", "Cash Deposited to ShopX Admin"),
        ("DELIVERY_PAYOUT_EARNED", "Delivery Earning (₹35+ per order)"),
        ("DELIVERY_PAYOUT_PAID", "Earning Paid by Admin"),
    )
    delivery_boy = models.ForeignKey(User, on_delete=models.CASCADE, related_name="delivery_ledger")
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True)
    entry_type = models.CharField(max_length=30, choices=ENTRY_TYPES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Notification(models.Model):
    EVENT_TYPES = (
        ("LOGIN_OTP", "Login OTP"),
        ("ORDER_CONFIRMED", "Order Confirmed"),
        ("PAYMENT_SUCCESS", "Payment Success"),
        ("SELLER_NEW_ORDER", "Seller New Order"),
        ("PICKUP_SCHEDULED", "Pickup Scheduled"),
        ("OUT_FOR_DELIVERY", "Out for Delivery"),
        ("DELIVERED", "Delivered"),
        ("RETURN_APPROVED", "Return Approved"),
        ("REFUND_INITIATED", "Refund Initiated"),
        ("SELLER_PAYOUT", "Seller Payout"),
    )
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True)
    event_type = models.CharField(max_length=30, choices=EVENT_TYPES)
    title = models.CharField(max_length=140)
    body = models.TextField()
    channel = models.CharField(max_length=30, default="PUSH_AND_INAPP")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class PlatformSetting(models.Model):
    """Singleton settings managed dynamically from Admin Dashboard (zero hardcoded API keys or rates)."""
    razorpay_key_id = models.CharField(max_length=120, blank=True)
    razorpay_key_secret = models.CharField(max_length=160, blank=True)
    razorpay_enabled = models.BooleanField(default=True)
    pod_enabled = models.BooleanField(default=True)
    company_upi_id = models.CharField(max_length=100, default="shopx@upi")
    company_upi_name = models.CharField(max_length=100, default="ShopX Motihari")

    # Commission & Settlement Rules
    platform_commission_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("10.00"))
    payment_gateway_fee_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("2.00"))
    gst_on_commission_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("18.00"))
    settlement_cycle_days = models.PositiveIntegerField(default=7)
    seller_subscription_price = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("599.00"))
    seller_subscription_days = models.PositiveIntegerField(default=7)

    # Delivery Boy & Order Value Rules
    default_delivery_boy_payout = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("35.00"))
    high_value_order_threshold = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("2000.00"))
    high_value_boy_bonus = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("10.00"))
    free_delivery_min_order = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("499.00"))

    # AI Try-On Settings
    vton_provider = models.CharField(max_length=30, default="DEMO")
    vton_api_key = models.CharField(max_length=200, blank=True)
    daily_tryon_limit = models.PositiveIntegerField(default=5)

    # Notification Toggles & Keys
    push_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    sms_enabled = models.BooleanField(default=False)
    fcm_server_key = models.TextField(blank=True)
    sms_api_key = models.CharField(max_length=200, blank=True)
    google_client_id = models.CharField(max_length=200, blank=True)
    support_whatsapp = models.CharField(max_length=20, default="916302802976")
    food_order_open_hour = models.PositiveIntegerField(default=9, help_text="9 = 9:00 AM IST")
    food_order_close_hour = models.PositiveIntegerField(default=20, help_text="20 = 8:00 PM IST")
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class TryOnHistory(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tryon_history")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    color_variant = models.CharField(max_length=40, blank=True)
    user_photo_url = models.URLField(blank=True)
    result_image_url = models.URLField(blank=True)
    is_saved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class FootSizeScan(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    foot_length_cm = models.DecimalField(max_digits=5, decimal_places=2)
    recommended_uk = models.CharField(max_length=20)
    recommended_eu = models.CharField(max_length=20)
    fit_confidence = models.PositiveIntegerField(default=95)
    created_at = models.DateTimeField(auto_now_add=True)


class PhoneOTP(models.Model):
    """Secure expiring 6-digit OTP for real Phone Number Login/Registration (5-min expiry, max 5 tries)."""
    phone = models.CharField(max_length=20, db_index=True)
    otp_code = models.CharField(max_length=6)
    attempts = models.PositiveIntegerField(default=0)
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)


class SellerSubscription(models.Model):
    """₹599 / 7-Day Seller Pass: Zero delivery fee & zero commission deduction while active."""
    STATUS_CHOICES = (
        ("ACTIVE", "Active"),
        ("EXPIRED", "Expired"),
        ("CANCELLED", "Cancelled"),
    )
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="subscriptions")
    plan_name = models.CharField(max_length=80, default="7-Day Zero-Deduction Pro Pass")
    amount_paid = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("599.00"))
    duration_days = models.PositiveIntegerField(default=7)
    payment_ref = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="ACTIVE")
    starts_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    @classmethod
    def has_active_pass(cls, seller) -> bool:
        if not seller:
            return False
        return cls.objects.filter(seller=seller, status="ACTIVE", expires_at__gte=timezone.now()).exists()


class ProductReview(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    rating = models.PositiveIntegerField(default=5)
    comment = models.TextField(blank=True)
    photo_url = models.URLField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SupportTicket(models.Model):
    """Seller & Customer Support / Raise Complaint Tickets tracked end-to-end."""
    STATUS_CHOICES = (
        ("OPEN", "Open"),
        ("IN_PROGRESS", "In Progress"),
        ("RESOLVED", "Resolved"),
        ("CLOSED", "Closed"),
    )
    CATEGORY_CHOICES = (
        ("ORDER_ISSUE", "Order / Pickup Issue"),
        ("PAYOUT_SETTLEMENT", "Payout & Wallet"),
        ("PRODUCT_LISTING", "Product / Catalog"),
        ("DELIVERY_PARTNER", "Delivery Partner Complaint"),
        ("ACCOUNT_SECURITY", "Account & Security"),
        ("OTHER", "Other"),
    )
    ticket_number = models.CharField(max_length=24, unique=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="support_tickets")
    user_role = models.CharField(max_length=20, default="SELLER")
    category = models.CharField(max_length=32, choices=CATEGORY_CHOICES, default="ORDER_ISSUE")
    order_number = models.CharField(max_length=40, blank=True, default="")
    subject = models.CharField(max_length=160)
    message = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="OPEN")
    admin_reply = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.ticket_number:
            self.ticket_number = f"SXT-{timezone.now().strftime('%m%d')}-{uuid.uuid4().hex[:4].upper()}"
        super().save(*args, **kwargs)


class OrderIssue(models.Model):
    """Structured exception reporting for all 8 delivery & seller problem scenarios."""
    ISSUE_TYPES = (
        ("SELLER_NOT_READY", "Seller has not prepared the order"),
        ("BOY_NOT_ARRIVED", "Delivery Boy did not arrive at seller"),
        ("NO_PICKUP_OTP", "Seller unable to provide Pickup OTP / QR"),
        ("PACKAGE_MISSING", "Package missing or damaged"),
        ("CUSTOMER_NOT_HOME", "Customer not available at address"),
        ("CUSTOMER_NO_ANSWER", "Customer not answering phone call"),
        ("CUSTOMER_REFUSED", "Customer refused to accept package"),
        ("CUSTOMER_REFUSED_COD", "Customer refused COD payment"),
    )
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="issues")
    reported_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    reporter_role = models.CharField(max_length=24, default="DELIVERY_BOY")
    issue_type = models.CharField(max_length=40, choices=ISSUE_TYPES)
    notes = models.TextField(blank=True, default="")
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SecurityAuditLog(models.Model):
    """Centralized tamper-evident security audit log (NEVER stores passwords, OTPs, or secrets)."""
    SEVERITY_CHOICES = (
        ("INFO", "Info"),
        ("WARN", "Warning"),
        ("HIGH", "High"),
        ("CRITICAL", "Critical"),
    )
    event_type = models.CharField(max_length=60, db_index=True)
    severity = models.CharField(max_length=16, choices=SEVERITY_CHOICES, default="INFO")
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    ip_address = models.CharField(max_length=64, blank=True, default="")
    path = models.CharField(max_length=180, blank=True, default="")
    details = models.CharField(max_length=320, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
