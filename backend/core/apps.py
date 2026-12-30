from django.apps import AppConfig


def _ensure_v4_schema():
    """Safely adds additive v4/v5 columns & tables on PostgreSQL/SQLite if migrations haven't been run manually."""
    from django.db import connection
    try:
        vendor = connection.vendor
        with connection.cursor() as cur:
            if vendor == "postgresql":
                order_cols = [
                    ("pickup_otp", "VARCHAR(6) NOT NULL DEFAULT ''"),
                    ("pickup_qr_token", "VARCHAR(80) NOT NULL DEFAULT ''"),
                    ("pickup_verified", "BOOLEAN NOT NULL DEFAULT FALSE"),
                    ("pickup_verified_at", "TIMESTAMPTZ NULL"),
                    ("rejected_delivery_boy_ids", "JSONB NOT NULL DEFAULT '[]'::jsonb"),
                    ("delivery_boy_lat", "DOUBLE PRECISION NULL"),
                    ("delivery_boy_lng", "DOUBLE PRECISION NULL"),
                    ("delivery_boy_loc_updated_at", "TIMESTAMPTZ NULL"),
                    ("cod_cash_collected", "BOOLEAN NOT NULL DEFAULT FALSE"),
                    ("cod_collected_amount", "NUMERIC(10,2) NOT NULL DEFAULT 0.00"),
                    ("idempotency_key", "VARCHAR(80) NOT NULL DEFAULT ''"),
                    ("return_reason", "VARCHAR(255) NOT NULL DEFAULT ''"),
                ]
                for col, ddl in order_cols:
                    cur.execute(f"ALTER TABLE core_order ADD COLUMN IF NOT EXISTS {col} {ddl};")

                cur.execute("""
                    CREATE TABLE IF NOT EXISTS core_supportticket (
                        id BIGSERIAL PRIMARY KEY,
                        ticket_number VARCHAR(24) UNIQUE NOT NULL,
                        user_id BIGINT NOT NULL REFERENCES core_user(id) ON DELETE CASCADE,
                        user_role VARCHAR(20) NOT NULL DEFAULT 'SELLER',
                        category VARCHAR(32) NOT NULL DEFAULT 'ORDER_ISSUE',
                        order_number VARCHAR(40) NOT NULL DEFAULT '',
                        subject VARCHAR(160) NOT NULL,
                        message TEXT NOT NULL,
                        status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
                        admin_reply TEXT NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS core_orderissue (
                        id BIGSERIAL PRIMARY KEY,
                        order_id BIGINT NOT NULL REFERENCES core_order(id) ON DELETE CASCADE,
                        reported_by_id BIGINT NULL REFERENCES core_user(id) ON DELETE SET NULL,
                        reporter_role VARCHAR(24) NOT NULL DEFAULT 'DELIVERY_BOY',
                        issue_type VARCHAR(40) NOT NULL,
                        notes TEXT NOT NULL DEFAULT '',
                        resolved BOOLEAN NOT NULL DEFAULT FALSE,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS core_securityauditlog (
                        id BIGSERIAL PRIMARY KEY,
                        event_type VARCHAR(60) NOT NULL,
                        severity VARCHAR(16) NOT NULL DEFAULT 'INFO',
                        actor_id BIGINT NULL REFERENCES core_user(id) ON DELETE SET NULL,
                        ip_address VARCHAR(64) NOT NULL DEFAULT '',
                        path VARCHAR(180) NOT NULL DEFAULT '',
                        details VARCHAR(320) NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                """)
    except Exception:
        # Never crash boot if DB isn't initialized yet (e.g. during collectstatic)
        pass


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "core"

    def ready(self):
        import os
        if os.environ.get("RUN_MAIN") == "true" or os.environ.get("SERVER_SOFTWARE") or os.environ.get("DATABASE_URL"):
            _ensure_v4_schema()
