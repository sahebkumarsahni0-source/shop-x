import re
from django.http import HttpResponseForbidden, HttpResponseNotFound

# Sensitive dotfiles, backups, source files, and automated scanner probes
BLOCKED_PATH_RE = re.compile(
    r"(?i)("
    r"/\.(?:env|git|hg|svn|htaccess|htpasswd|DS_Store|aws|docker|npmrc|pypirc)"
    r"|\.\."
    r"|%2e%2e"
    r"|\.(?:sqlite3?|sql|bak|backup|old|orig|swp|pem|key|crt|log|ini|conf|cfg|py|pyc|pyo|sh|env|zip|tar|gz)$"
    r"|/(?:wp-admin|wp-login\.php|xmlrpc\.php|phpmyadmin|pma|adminer|phpinfo\.php|cgi-bin|etc/passwd|proc/self)"
    r")"
)

NOINDEX_PREFIXES = ("/admin-portal", "/delivery", "/admin", "/api", "/media")


class ShopXSecurityShieldMiddleware:
    """
    Enterprise Defense-in-Depth Middleware:
      1. Blocks .env, .git, DB dumps, source files, path traversal, and scanner probes.
      2. Prevents directory index browsing on /media/ or /static/.
      3. Adds strict security headers & X-Robots-Tag: noindex on sensitive routes.
      4. Logs blocked probes to SecurityAuditLog (never logs secrets/passwords).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        raw_path = request.path or "/"
        full_path = request.get_full_path() or raw_path

        # Block sensitive file probes & path traversal
        if BLOCKED_PATH_RE.search(raw_path) or BLOCKED_PATH_RE.search(full_path):
            self._log_probe(request, raw_path)
            return HttpResponseNotFound("Not Found")

        # Block bare directory listing on /media/ or /static/
        if raw_path in ("/media", "/media/", "/static", "/static/", "/staticfiles", "/staticfiles/"):
            return HttpResponseForbidden("Directory listing is disabled.")

        response = self.get_response(request)

        # Enterprise Security Headers
        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.setdefault("Permissions-Policy", "camera=(self), geolocation=(self), microphone=()")

        # Prevent search engines (Google/Bing) from indexing private portals & APIs
        if any(raw_path.startswith(p) for p in NOINDEX_PREFIXES):
            response["X-Robots-Tag"] = "noindex, nofollow, noarchive"

        return response

    def _log_probe(self, request, path):
        try:
            from .models import SecurityAuditLog
            xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
            ip = (xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR", ""))[:64]
            SecurityAuditLog.objects.create(
                event_type="SENSITIVE_FILE_PROBE_BLOCKED",
                severity="HIGH",
                ip_address=ip,
                path=path[:180],
                details="Blocked unauthorized attempt to access sensitive file or scanner path",
            )
        except Exception:
            pass
