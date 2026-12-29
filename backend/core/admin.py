from django.contrib import admin
from .models import (
    Category,
    Coupon,
    DeliveryBoyLedger,
    HomeBanner,
    Notification,
    Order,
    OrderChargeLineItem,
    OrderCommissionSnapshot,
    PlatformSetting,
    Product,
    SellerWallet,
    ServiceableZone,
    User,
    WalletLedger,
)

for m in [
    User, ServiceableZone, Category, HomeBanner, Product, Order, Coupon,
    OrderCommissionSnapshot, OrderChargeLineItem, SellerWallet, WalletLedger,
    DeliveryBoyLedger, Notification, PlatformSetting,
]:
    admin.site.register(m)
