from django.http import HttpResponse


def _wrap(title: str, body: str):
    return HttpResponse(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} — ShopX</title>
<style>
body{{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:760px;margin:24px auto;padding:18px;color:#111827;line-height:1.6}}
h1{{color:#1565FF;margin-top:8px}} h2{{color:#1D4ED8;font-size:17px;margin-top:20px}}
.box{{background:#F8FAFC;border:1px solid #E5E7EB;border-radius:12px;padding:16px;margin-top:16px}}
</style></head><body>
<img src="/static/core/shopx_logo.png" alt="ShopX" style="height:44px;object-fit:contain" />
<h1>{title}</h1>
{body}
<div class="box"><b>Support Contact:</b> ShopX (Motihari, East Champaran, Bihar) · Email: sahebkumarsahni0@gmail.com · WhatsApp: +91 6302802976</div>
</body></html>""")


def privacy_policy_view(request):
    return _wrap("Privacy Policy", """
<p><b>Effective Date:</b> December 2026</p>
<p>ShopX ("Everything You Need, One Place.") respects your privacy and protects your personal information.</p>
<h2>1. Information We Collect</h2>
<p>We collect your name, phone number, email (for Phone OTP or Google Sign-In), delivery address (Motihari district pincode/block), and order history strictly to fulfill deliveries and generate invoices.</p>
<h2>2. Camera &amp; Photo Usage (AI Foot Size &amp; Virtual Try-On)</h2>
<p>Photos uploaded for AI Foot Size scanning or AI Clothing Virtual Try-On are used solely to compute your recommended fit or preview outfits. You may delete your Try-On Gallery photos at any time from the app.</p>
<h2>3. Data Security &amp; Deletion</h2>
<p>Authentication uses encrypted JWT tokens and HTTPS. To request account or data deletion, email <b>sahebkumarsahni0@gmail.com</b>.</p>
""")


def terms_view(request):
    return _wrap("Terms & Conditions", """
<h2>1. Marketplace &amp; Delivery SLA</h2>
<p>ShopX connects customers with verified local sellers across Motihari (East Champaran, Bihar) with a 2-Day Express delivery target, and 1-Hour Express Food delivery in Bijulpur &amp; Mahanwa nearby villages (PIN 845435, 845437).</p>
<h2>2. Seller Onboarding &amp; ₹599 / 7-Day Pass</h2>
<p>New sellers require Admin approval before listing products. Active 7-Day Zero-Deduction Pass holders receive 0% commission and ₹0 seller delivery deductions during the active pass window, locked per order via immutable commission snapshots.</p>
<h2>3. Delivery Verification</h2>
<p>Customers must share their 4-digit In-App Delivery OTP only upon receiving their parcel in good condition.</p>
""")


def refund_policy_view(request):
    return _wrap("Return & Refund Policy", """
<h2>1. General Products (Fashion, Footwear, Electronics, Home)</h2>
<p>Eligible unused items with original tags/packaging can be requested for return or exchange within 7 days of delivery.</p>
<h2>2. Fresh 1-Hour Food &amp; Snacks</h2>
<p>Freshly prepared food items are non-returnable unless delivered damaged, spilled, or incorrect. Report within 30 minutes of delivery via WhatsApp Support with a photo.</p>
<h2>3. Refund Processing</h2>
<p>Approved refunds are processed back to the original payment method or ShopX Wallet within 3–5 business days, with automatic seller commission reversal.</p>
""")
