from rest_framework import serializers
from .models import (
    Address,
    CartItem,
    Category,
    DeliveryBoyLedger,
    HomeBanner,
    Notification,
    Order,
    OrderChargeLineItem,
    OrderCommissionSnapshot,
    OrderIssue,
    OrderItem,
    PlatformSetting,
    Product,
    ProductReview,
    SecurityAuditLog,
    SellerSubscription,
    SellerWallet,
    ServiceableZone,
    SupportTicket,
    TryOnHistory,
    User,
    WalletLedger,
)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "phone",
            "role", "avatar_url", "height_cm", "weight_kg",
            "shop_name", "shop_address", "gst_number", "bank_account", "ifsc_code", "is_verified_seller", "seller_approval_status",
            "assigned_block", "vehicle_number", "referral_code", "reward_coins",
        ]


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = "__all__"
        read_only_fields = ["user"]


class ServiceableZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceableZone
        fields = "__all__"


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = "__all__"


class HomeBannerSerializer(serializers.ModelSerializer):
    is_live_now = serializers.SerializerMethodField()

    class Meta:
        model = HomeBanner
        fields = "__all__"

    def get_is_live_now(self, obj):
        return obj.is_live_now()


class ProductSerializer(serializers.ModelSerializer):
    discount_percent = serializers.IntegerField(read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    seller_name = serializers.CharField(source="seller.shop_name", read_only=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Product
        fields = "__all__"
        read_only_fields = ["seller"]


class OrderChargeLineItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderChargeLineItem
        fields = "__all__"


class OrderCommissionSnapshotSerializer(serializers.ModelSerializer):
    charge_items = OrderChargeLineItemSerializer(many=True, read_only=True)

    class Meta:
        model = OrderCommissionSnapshot
        fields = "__all__"


class OrderItemSerializer(serializers.ModelSerializer):
    thumbnail_url = serializers.CharField(source="product.thumbnail_url", read_only=True, default="")

    class Meta:
        model = OrderItem
        fields = "__all__"


class OrderIssueSerializer(serializers.ModelSerializer):
    issue_label = serializers.CharField(source="get_issue_type_display", read_only=True)

    class Meta:
        model = OrderIssue
        fields = "__all__"


class CustomerOrderSerializer(serializers.ModelSerializer):
    """SECURITY: Shows delivery_otp ONLY to Customer; hides Seller pickup_otp & pickup_qr_token."""
    items = OrderItemSerializer(many=True, read_only=True)
    commission_snapshot = OrderCommissionSnapshotSerializer(read_only=True)
    delivery_boy_name = serializers.SerializerMethodField()
    delivery_boy_phone = serializers.SerializerMethodField()

    class Meta:
        model = Order
        exclude = ["pickup_otp", "pickup_qr_token"]

    def get_delivery_boy_name(self, obj):
        if not obj.assigned_delivery_boy:
            return ""
        return (obj.assigned_delivery_boy.first_name or obj.assigned_delivery_boy.username or "ShopX Partner").strip()

    def get_delivery_boy_phone(self, obj):
        if not obj.assigned_delivery_boy:
            return ""
        return obj.assigned_delivery_boy.phone or ""


class SellerOrderSerializer(serializers.ModelSerializer):
    """SECURITY: Shows pickup_otp & pickup_qr_token ONLY to Seller; hides Customer delivery_otp."""
    items = OrderItemSerializer(many=True, read_only=True)
    commission_snapshot = OrderCommissionSnapshotSerializer(read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    delivery_boy_name = serializers.SerializerMethodField()
    delivery_boy_phone = serializers.SerializerMethodField()

    class Meta:
        model = Order
        exclude = ["delivery_otp"]

    def get_customer_name(self, obj):
        return (obj.shipping_address.get("name") if isinstance(obj.shipping_address, dict) else None) or obj.customer.first_name or obj.customer.username

    def get_customer_phone(self, obj):
        return (obj.shipping_address.get("phone") if isinstance(obj.shipping_address, dict) else None) or obj.customer.phone or ""

    def get_delivery_boy_name(self, obj):
        if not obj.assigned_delivery_boy:
            return ""
        return (obj.assigned_delivery_boy.first_name or obj.assigned_delivery_boy.username or "ShopX Partner").strip()

    def get_delivery_boy_phone(self, obj):
        if not obj.assigned_delivery_boy:
            return ""
        return obj.assigned_delivery_boy.phone or ""


class DeliveryBoyOrderSerializer(serializers.ModelSerializer):
    """SECURITY: Hides BOTH delivery_otp AND pickup_otp/pickup_qr_token from Delivery Boy API!"""
    items = OrderItemSerializer(many=True, read_only=True)
    seller_shop_name = serializers.SerializerMethodField()
    seller_pickup_address = serializers.SerializerMethodField()
    seller_phone = serializers.SerializerMethodField()
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    estimated_distance_km = serializers.SerializerMethodField()
    cod_amount_to_collect = serializers.SerializerMethodField()

    class Meta:
        model = Order
        exclude = ["delivery_otp", "pickup_otp", "pickup_qr_token"]

    def _first_seller(self, obj):
        first = obj.items.select_related("seller").first()
        return first.seller if first and first.seller else None

    def get_seller_shop_name(self, obj):
        s = self._first_seller(obj)
        return (s.shop_name or s.first_name or "ShopX Partner Store") if s else "ShopX Motihari Hub"

    def get_seller_pickup_address(self, obj):
        s = self._first_seller(obj)
        return (s.shop_address or "Main Market, Motihari, Bihar") if s else "Main Market, Motihari, Bihar"

    def get_seller_phone(self, obj):
        s = self._first_seller(obj)
        return (s.phone or "") if s else ""

    def get_customer_name(self, obj):
        return (obj.shipping_address.get("name") if isinstance(obj.shipping_address, dict) else None) or obj.customer.first_name or obj.customer.username

    def get_customer_phone(self, obj):
        return (obj.shipping_address.get("phone") if isinstance(obj.shipping_address, dict) else None) or obj.customer.phone or ""

    def get_estimated_distance_km(self, obj):
        # Deterministic local Motihari distance estimate (2.1 - 6.8 km)
        return round(2.1 + ((obj.id * 13) % 47) / 10.0, 1)

    def get_cod_amount_to_collect(self, obj):
        if obj.payment_method == "POD" and obj.payment_status != "PAID":
            return float(obj.total_amount)
        return 0.0


class SellerWalletSerializer(serializers.ModelSerializer):
    class Meta:
        model = SellerWallet
        fields = "__all__"


class WalletLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = WalletLedger
        fields = "__all__"


class DeliveryBoyLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryBoyLedger
        fields = "__all__"


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = "__all__"


class PlatformSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformSetting
        fields = "__all__"


class TryOnHistorySerializer(serializers.ModelSerializer):
    product_title = serializers.CharField(source="product.title", read_only=True)

    class Meta:
        model = TryOnHistory
        fields = "__all__"


class SellerSubscriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = SellerSubscription
        fields = "__all__"


class ProductReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source="user.first_name", read_only=True)

    class Meta:
        model = ProductReview
        fields = "__all__"
        read_only_fields = ["user", "product"]


class SupportTicketSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = "__all__"
        read_only_fields = ["ticket_number", "user", "user_role", "status", "admin_reply"]

    def get_user_name(self, obj):
        return obj.user.shop_name or obj.user.first_name or obj.user.username


class SecurityAuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = SecurityAuditLog
        fields = "__all__"

    def get_actor_name(self, obj):
        return obj.actor.username if obj.actor else "System / Anon"
