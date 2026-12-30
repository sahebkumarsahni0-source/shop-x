# ShopX Enterprise Architecture, Security, Scalability & Disaster Recovery Blueprint
**Platform:** ShopX Multi-Vendor AI E-Commerce (PIXORA TECHNOLOGY — Motihari, Bihar)
**Current Live Stack:** Voroa Web Service (`https://shopx-api.onvoroa.com`, Django/DRF) + Voroa Managed PostgreSQL (Mumbai, `shop_x`, SSL) + Expo React Native Android APK

---

## Part 1: Answers to the 7 Core Architecture & Cost Questions

### 1. Best Cloud Infrastructure for ShopX (Voroa-First, Zero-Breakage Path)
- **Stage 1 (0 – 1,000 Concurrent Users — Right Now):** Keep existing **Voroa Mumbai Web Service + Voroa PostgreSQL**, place **Cloudflare (Free/Pro)** in front for global DNS, SSL, Edge CDN, WAF, and L3/L4/L7 DDoS shielding, and store product/seller media in **Cloudflare R2** (₹0 egress fees).
- **Stage 2 (1,000 – 10,000 Concurrent Users):** Scale Voroa / AWS Mumbai (`ap-south-1`) to 2–4 autoscaled Gunicorn/Django containers behind an Application Load Balancer + **Managed Redis** (caching + Celery broker) + **Celery Background Workers** (notifications, invoices, AI Try-On, image compression) + PostgreSQL Primary + 1 Read Replica.
- **Stage 3 (50,000 – 100,000+ Concurrent Users):** Multi-AZ Kubernetes/ECS cluster in Mumbai (`ap-south-1`) + PgBouncer connection pooling + 2–4 Read Replicas + partitioned `Order` / `SecurityAuditLog` tables + Cloudflare Enterprise WAF + multi-region encrypted backup replication.

### 2. Required Cloud Services
| Layer | Stage 1 (Current Voroa) | Stage 2–3 (Scale-Out) | Why Needed |
|---|---|---|---|
| Edge WAF + DDoS + CDN | Cloudflare Free / Pro | Cloudflare Pro / Business | Blocks L3/L4/L7 floods before hitting Voroa |
| API & Web Portals | Voroa Web Service (Mumbai) | Multi-instance Auto Scaling | Zero downtime during traffic spikes |
| Primary Database | Voroa PostgreSQL (Mumbai SSL) | Managed Postgres HA + Read Replicas | ACID transactions, zero overselling |
| Cache & Queue | Django Cache (Redis-ready) | Managed Redis (Upstash / ElastiCache) | Sub-50ms Home/Catalog reads + Celery jobs |
| Object Storage | Local / R2 | Cloudflare R2 / AWS S3 + CDN | Never store images/videos in PostgreSQL |
| Payments | Razorpay (Server HMAC + Webhook) | Razorpay PCI-DSS Hosted Flow | Zero card data stored on ShopX servers |
| Monitoring & Alerts | Admin Security Control Center | Sentry + Prometheus/Grafana + UptimeRobot | Instant incident & failed-login alerts |

### 3. Essential Security Tools & Implemented Controls
- **Already Implemented in ShopX v4:** DRF Scoped Rate Limiting (`auth_login: 15/min`, `auth_otp: 8/min`, `checkout: 20/min`, `payment: 25/min`, `upload: 30/min`), Strict Dual-OTP Isolation (`CustomerOrderSerializer` hides `pickup_otp`, `SellerOrderSerializer` hides `delivery_otp`, `DeliveryBoyOrderSerializer` hides BOTH), Razorpay HMAC-SHA256 Webhook verification, `Idempotency-Key` checkout deduplication, PBKDF2 password hashing + Change Password API, `SecurityAuditLog` + `/admin-portal/` Security Control Center, HSTS/XSS/CSRF/Upload size caps.
- **External Edge Tools:** Cloudflare WAF + Bot Fight Mode, GitHub Dependabot + Secret Scanning, Bandit (Python SAST), Trivy (container scan).

### 4. Automated Database Backup & Disaster Recovery (RPO <= 15 min, RTO <= 60 min)
- **Daily Full Backup:** Scheduled `backend/scripts/backup_voroa_db.sh` (`pg_dump | gzip | openssl aes-256-cbc`) uploaded to separate Cloudflare R2 / S3 immutable bucket (Object Lock).
- **Incremental / PITR:** Continuous WAL archiving (15-min RPO) when upgraded to Managed Postgres HA.
- **Cross-Region Copy:** Replicate Mumbai (`ap-south-1`) backup bucket to Hyderabad (`ap-south-2`) or Singapore.
- **Mandatory Monthly Restore Drill:** Restore latest encrypted dump into Staging DB, verify row counts (`User`, `Order`, `Product`, `WalletLedger`), record RTO time.

### 5. DDoS & Server Overload Protection
- **Edge (Cloudflare):** Absorbs L3/L4 SYN/UDP floods + L7 HTTP floods + Geo/IP reputation blocks + JS Challenge for suspicious bots.
- **Application (Django/DRF):** Per-endpoint rate limits + 10MB payload cap + `conn_max_age=600` + `conn_health_checks=True`.
- **Crash Prevention:** Offload heavy tasks (AI Try-On, bulk notifications, PDF/CSV exports) to Redis + Celery workers with Dead Letter Queue (DLQ) and circuit breakers.

### 6. Capacity Planning (1,000 → 100,000 Concurrent Users) & Estimated Monthly Cost (India)
| Concurrent Users | App Servers | PostgreSQL | Redis Cache | Storage + CDN | Est. Monthly Cost (INR / USD) |
|---|---|---|---|---|---|
| **Up to 1,000** (Current Voroa) | 1x Voroa Web + Cloudflare Free | Voroa Mumbai Postgres | LocMem / Upstash Free | Cloudflare R2 (10GB Free) | **₹0 – ₹2,500 / mo** ($0–$30) |
| **10,000 Concurrent** | 3x 4vCPU/8GB Auto-Scaled | 4vCPU/16GB Primary + 1 Replica | 2GB Managed Redis | R2 + Cloudflare Pro | **₹18,000 – ₹32,000 / mo** ($220–$380) |
| **50,000 Concurrent** | 10x 4vCPU/8GB + Workers | 8vCPU/32GB Primary + 2 Replicas | 8GB Redis Cluster | R2 + CDN (5TB) | **₹75,000 – ₹1.2L / mo** ($900–$1,450) |
| **100,000 Concurrent** | 20x Multi-AZ + PgBouncer | 16vCPU/64GB + 4 Replicas | 16GB Redis HA | R2 + Cloudflare Business | **₹1.8L – ₹3.0L / mo** ($2,200–$3,600) |

*(Note: True production capacity must always be validated via k6 / Locust load & spike testing in Staging before declaring readiness.)*

---

## Part 2: Complete 12-Document Enterprise Checklists
1. **Infrastructure Architecture:** Cloudflare WAF/CDN → Load Balancer → Gunicorn/Django → PgBouncer → PostgreSQL (Primary + Replicas) + Redis + Celery + R2 Object Storage.
2. **Security Architecture (Defense-in-Depth):** Edge WAF → TLS 1.3 → JWT Auth + RBAC → Per-API Throttling → Role-Isolated Serializers → Parameterized Django ORM → Encrypted DB & Backups → Tamper-Evident `SecurityAuditLog`.
3. **Database Backup & Recovery Plan:** Daily AES-256 encrypted `pg_dump` + 14-day retention + Staging restore drill.
4. **DDoS Protection Plan:** Cloudflare Under-Attack Mode playbook + DRF scoped throttles + request size/timeout caps.
5. **Database Security Plan:** SSL-only (`ssl_require=True`), zero public unauthenticated access, least-privilege DB user, atomic `transaction.atomic()` for orders/wallets/COD ledgers.
6. **API Security Checklist:** Auth & object-ownership check on every route, zero secrets in mobile bundle, strict Dual-OTP exclusion, idempotency keys on checkout/payments.
7. **Deployment Checklist:** Separate Git branch → `py_compile` + `manage.py check` → reversible `makemigrations` → staging smoke test → rolling Voroa deploy → `/healthz` verify.
8. **Incident Response Plan:** Detect (`SecurityAuditLog`/Admin Alert) → Isolate affected service → Rotate compromised keys (Admin Portal / env vars) → Preserve logs → Restore from verified backup → Root Cause Analysis (RCA).
9. **Load Testing Plan:** Authorized Staging k6/Locust runs — Baseline (500 VU), Stress (5K VU), Spike (flash sale 10x), Soak (24h memory leak check).
10. **Disaster Recovery Plan:** RPO <= 15m, RTO <= 60m, automated DB failover, DNS switchover via Cloudflare (<60s TTL).
11. **Production Readiness Checklist:** `DEBUG=False`, strict `ALLOWED_HOSTS`, Razorpay live webhook secret configured, backup script tested, regression tests passed on Login/Catalog/Cart/Checkout/Razorpay/Seller/Delivery/Admin.
12. **Monthly Security Audit Checklist:** Review `SecurityAuditLog` warnings, rotate admin passwords/API keys if needed, run `pip-audit` & `npm audit`, verify Staging DB restore drill.
