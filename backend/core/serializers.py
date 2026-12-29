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
    OrderItem,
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


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "phone",
            "role", "avatar_url", "height_cm", "weight_kg",
            "shop_name", "shop_address", "gst_number", "bank_account", "ifsc_code", "is_verified_seller", "seller_approval_status",
            "assigned_block", "vehicle_number", "referral_code", "reward_coins",
        ]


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
    seller_name = serializers.CharField(source="seller.shop_name", read_only=True)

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
    class Meta:
        model = OrderItem
        fields = "__all__"


class CustomerOrderSerializer(serializers.ModelSerializer):
    """Includes delivery_otp so Customer sees it right inside the app (₹0 SMS cost)."""
    items = OrderItemSerializer(many=True, read_only=True)
    commission_snapshot = OrderCommissionSnapshotSerializer(read_only=True)

    class Meta:
        model = Order
        fields = "__all__"


class DeliveryBoyOrderSerializer(serializers.ModelSerializer):
    """SECURITY: Hides delivery_otp from Delivery Boy API response!"""
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        exclude = ["delivery_otp"]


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
