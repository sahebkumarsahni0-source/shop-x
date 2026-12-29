from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from . import invoice_views, views

router = DefaultRouter()
router.register(r"products", views.ProductViewSet, basename="products")
router.register(r"banners", views.HomeBannerViewSet, basename="banners")
router.register(r"zones", views.ServiceableZoneViewSet, basename="zones")

urlpatterns = [
    path("", include(router.urls)),
    path("auth/register/", views.register_view),
    path("auth/login/", views.login_view),
    path("auth/me/", views.auth_me_view),
    path("auth/token/refresh/", TokenRefreshView.as_view()),
    path("auth/send-otp/", views.send_phone_otp_view),
    path("auth/verify-otp/", views.verify_phone_otp_view),
    path("auth/google/", views.google_login_view),
    path("home/", views.home_feed),
    path("products/<int:product_id>/reviews/", views.product_reviews_view),
    path("auth/apply-referral/", views.apply_referral_view),
    path("delivery/quote/", views.delivery_quote_view),
    path("checkout/", views.checkout_view),
    path("orders/", views.my_orders_view),
    path("orders/<int:order_id>/cancel/", views.cancel_order_view),
    path("orders/<int:order_id>/invoice/", invoice_views.order_invoice_html),
    path("orders/<int:order_id>/shipping-label/", invoice_views.seller_shipping_label_html),
    path("notifications/", views.my_notifications_view),
    path("delivery-boy/dashboard/", views.delivery_boy_dashboard),
    path("delivery-boy/orders/<int:order_id>/status/", views.delivery_update_status),
    path("seller/wallet/", views.seller_wallet_dashboard),
    path("seller/orders/", views.seller_orders_view),
    path("seller/orders/<int:order_id>/pack/", views.seller_pack_order),
    path("seller/subscription/", views.seller_subscription_view),
    path("seller/apply/", views.seller_apply_view),
    path("seller/profile/", views.seller_profile_update_view),
    path("admin-panel/sellers/", views.admin_sellers_list_view),
    path("admin-panel/sellers/<int:seller_id>/review/", views.admin_approve_seller_view),
    path("admin-panel/dashboard/", views.admin_dashboard_view),
    path("admin-panel/settings/", views.admin_settings_view),
    path("admin-panel/orders/<int:order_id>/refund/", views.admin_approve_return_and_refund),
    path("admin-panel/payouts/release/", views.admin_release_seller_payout),
    path("admin-panel/delivery-cash/settle/", views.admin_settle_delivery_cash),
    path("ai/foot-size/", views.ai_foot_size_view),
    path("ai/try-on/", views.ai_cloth_tryon_view),
    path("ai/size-guide/", views.ai_size_guide_view),
]
