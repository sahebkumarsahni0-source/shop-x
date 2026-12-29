# ShopX v2 — Complete Deployment (Voroa) & Android APK Guide

## What's New in ShopX v2
1. **Immutable Order Commission Snapshot** (`OrderCommissionSnapshot` + `OrderChargeLineItem` for Shipping, GST, Gateway Fee, Other Charges) — Admin ke baad me rate badalne se purane orders aur refunds ka hisaab nahi badlega.
2. **Seller Wallet & Settlement Ledger** (`Pending → Available → Payout with UTR` + Automatic Refund Reversal).
3. **Motihari District (East Champaran) 2-Day Delivery Engine** (10 pre-seeded blocks/pincodes, address & order-value delivery fee, and fixed **₹35+ Delivery Boy payout**).
4. **Delivery Partner Panel (4th Role)** with **Pay on Delivery (Cash → Cash-in-Hand OR ShopX Official UPI QR)** and **₹0-Cost In-App 4-Digit Delivery OTP**.
5. **Printable Customer Bill/Invoice** (`/api/orders/<id>/invoice/`) & **Seller Shipping Label** (`/api/orders/<id>/shipping-label/`, OTP hidden).
6. **10-Event Notification System** (Free In-App Bell + FCM Push + Admin-toggleable Email/SMS).

## Voroa (getvoroa.com) Deploy Commands
- **Root Directory:** `/backend`
- **Build Command:** `SECRET_KEY=collectstatic-only python manage.py collectstatic --noinput`
- **Pre-deploy Command:** `python manage.py migrate --noinput && python manage.py seed_shopx`
- **Start Command:** `gunicorn shopx_backend.wsgi --bind 0.0.0.0:$PORT`
- **Health Check:** `/healthz`

## Default Seed Accounts
- **Admin:** `admin@shopx.in` / `admin123`
- **Seller:** `seller@shopx.in` / `seller123`
- **Delivery Boy:** `delivery@shopx.in` / `delivery123`
- **Customer:** `6302802976` / `user123`

## Build Android APK
Update `API_BASE_URL` in `mobile/src/config/api.js` with your Voroa HTTPS URL, then run:
```bash
cd mobile
npm install
eas build -p android --profile preview
```

## Delivery Boy Web Portal (Zero Extra Hosting)
Deploy hone ke baad kisi bhi phone ke Chrome me kholein:
`https://YOUR-VOROA-URL/delivery/`
Login: `delivery@shopx.in` / `delivery123`
