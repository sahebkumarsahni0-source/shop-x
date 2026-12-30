from django.http import HttpResponse

def robots_txt(request):
    content = (
        "User-agent: *\n"
        "Disallow: /admin/\n"
        "Disallow: /admin-portal/\n"
        "Disallow: /delivery/\n"
        "Disallow: /api/\n"
        "Disallow: /media/\n"
        "Disallow: /.env\n"
        "Disallow: /.git/\n"
    )
    return HttpResponse(content, content_type="text/plain")

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from core.views import healthz
from core.delivery_web import delivery_partner_web_app
from core.admin_web import (
    admin_portal_action_api,
    admin_portal_data_api,
    admin_portal_export_csv,
    admin_portal_page,
)
from core.legal_views import privacy_policy_view, refund_policy_view, terms_view

urlpatterns = [
    path("robots.txt", robots_txt),
    path("healthz", healthz, name="healthz"),
    path("healthz/", healthz, name="healthz_slash"),
    path("delivery/", delivery_partner_web_app, name="delivery_web"),
    path("admin-portal/", admin_portal_page, name="admin_portal"),
    path("admin-portal/api/data/", admin_portal_data_api, name="admin_portal_data"),
    path("admin-portal/api/action/", admin_portal_action_api, name="admin_portal_action"),
    path("admin-portal/export/<str:kind>.csv", admin_portal_export_csv, name="admin_portal_export"),
    path("privacy/", privacy_policy_view, name="privacy_policy"),
    path("terms/", terms_view, name="terms_conditions"),
    path("refund-policy/", refund_policy_view, name="refund_policy"),
    path("admin/", admin.site.urls),
    path("api/", include("core.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
