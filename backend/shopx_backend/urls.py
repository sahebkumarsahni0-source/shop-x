from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from core.views import healthz
from core.delivery_web import delivery_partner_web_app
from core.legal_views import privacy_policy_view, refund_policy_view, terms_view

urlpatterns = [
    path("healthz", healthz, name="healthz"),
    path("healthz/", healthz, name="healthz_slash"),
    path("delivery/", delivery_partner_web_app, name="delivery_web"),
    path("privacy/", privacy_policy_view, name="privacy_policy"),
    path("terms/", terms_view, name="terms_conditions"),
    path("refund-policy/", refund_policy_view, name="refund_policy"),
    path("admin/", admin.site.urls),
    path("api/", include("core.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
