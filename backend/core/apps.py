from django.apps import AppConfig


def _ensure_v4_schema():
    """Universally syncs any missing tables or additive columns across all core models on PostgreSQL/SQLite."""
    from django.apps import apps
    from django.db import connection, models
    from django.utils import timezone

    try:
        core_models = list(apps.get_app_config("core").get_models())
        with connection.cursor() as cur:
            existing_tables = set(connection.introspection.table_names(cur))

        # Pass 1: Create any missing tables (schema_editor manages its own atomic DDL transaction)
        for model in core_models:
            table = model._meta.db_table
            if table in existing_tables:
                continue
            try:
                with connection.schema_editor() as editor:
                    editor.create_model(model)
                existing_tables.add(table)
            except Exception:
                pass

        # Pass 2: Add any missing columns on existing tables
        for model in core_models:
            table = model._meta.db_table
            if table not in existing_tables:
                continue
            try:
                with connection.cursor() as cur:
                    existing_cols = {
                        c.name for c in connection.introspection.get_table_description(cur, table)
                    }
            except Exception:
                continue

            for field in model._meta.local_fields:
                if field.column in existing_cols:
                    continue
                orig_default = field.default
                needs_temp_default = (
                    not field.null
                    and orig_default is models.NOT_PROVIDED
                )
                try:
                    if needs_temp_default:
                        if isinstance(field, models.DateTimeField):
                            field.default = timezone.now
                        elif isinstance(field, models.DateField):
                            field.default = timezone.localdate
                        elif isinstance(field, models.BooleanField):
                            field.default = False
                        elif isinstance(field, (models.IntegerField, models.BigIntegerField, models.SmallIntegerField, models.PositiveIntegerField, models.PositiveSmallIntegerField)):
                            field.default = 0
                        elif isinstance(field, (models.DecimalField, models.FloatField)):
                            field.default = 0
                        elif isinstance(field, models.JSONField):
                            field.default = dict
                        else:
                            field.default = ""
                    with connection.schema_editor() as editor:
                        editor.add_field(model, field)
                    existing_cols.add(field.column)
                except Exception:
                    pass
                finally:
                    if needs_temp_default:
                        field.default = orig_default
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
