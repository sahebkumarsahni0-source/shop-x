from django.utils.html import escape
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from .models import Order


def order_invoice_html(request, order_id):
    """Printable Customer Tax Invoice / Bill of Supply with full Motihari address & itemized breakdown."""
    order = get_object_or_404(Order.objects.prefetch_related("items__seller"), pk=order_id)
    addr = order.shipping_address or {}
    first_item = order.items.first()
    seller = first_item.seller if first_item else None

    rows = "".join(
        f"<tr><td>{escape(str(i.title))} ({escape(str(i.selected_size or 'Std'))})</td><td>{i.quantity}</td>"
        f"<td style='text-align:right'>₹{i.price}</td>"
        f"<td style='text-align:right'>₹{i.price * i.quantity}</td></tr>"
        for i in order.items.all()
    )

    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Invoice {order.invoice_number}</title>
<style>
body{{font-family:Arial,sans-serif;max-width:720px;margin:24px auto;color:#111827;padding:16px;border:1px solid #E5E7EB;border-radius:10px}}
.top{{display:flex;justify-content:space-between;border-bottom:2px solid #1565FF;padding-bottom:12px}}
.brand{{color:#1565FF;font-size:24px;font-weight:800}}
.grid{{display:flex;justify-content:space-between;margin:16px 0;gap:16px}}
.box{{flex:1;background:#F9FAFB;padding:12px;border-radius:8px;font-size:13px}}
table{{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}}
th,td{{border-bottom:1px solid #E5E7EB;padding:8px;text-align:left}}
th{{background:#EFF6FF;color:#1D4ED8}}
.totals{{margin-top:16px;text-align:right;font-size:14px}}
</style></head><body>
<div class="top">
  <div><img src="/static/core/shopx_logo.png" alt="ShopX" style="height:46px;object-fit:contain;margin-bottom:4px" /><div>Tax Invoice / Bill of Supply</div></div>
  <div style="text-align:right;font-size:13px">
    <b>Invoice:</b> {order.invoice_number}<br>
    <b>Order ID:</b> #{order.order_number}<br>
    <b>Date:</b> {order.created_at.strftime('%d %b %Y')}
  </div>
</div>
<div class="grid">
  <div class="box"><b>Sold By:</b><br>{getattr(seller, 'shop_name', 'ShopX Partner')}<br>{getattr(seller, 'shop_address', 'Motihari, Bihar')}<br>GSTIN: {getattr(seller, 'gst_number', 'Unregistered / Bill of Supply') or 'Unregistered'}</div>
  <div class="box"><b>Deliver To:</b><br>{addr.get('full_name', order.customer.first_name)}<br>{addr.get('line1', '')} {addr.get('landmark', '')}<br>{order.delivery_block or addr.get('city', 'Motihari')}, Bihar - {order.delivery_pincode or addr.get('pincode', '')}<br>Phone: {addr.get('phone', order.customer.phone)}</div>
</div>
<table>
  <thead><tr><th>Item</th><th>Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Amount</th></tr></thead>
  <tbody>{rows}</tbody>
</table>
<div class="totals">
  Subtotal: ₹{order.product_subtotal}<br>
  Discount: -₹{order.discount_amount}<br>
  Delivery Charge ({order.delivery_block or 'Motihari'}): ₹{order.delivery_fee}<br>
  <b>Grand Total: ₹{order.total_amount}</b><br>
  <span style="color:#16A34A;font-size:12px">Payment: {order.get_payment_method_display()} ({order.payment_status})</span>
</div>
</body></html>"""
    return HttpResponse(html)


def seller_shipping_label_html(request, order_id):
    """1-Click Seller Packing Slip / Shipping Label (Note: Delivery OTP is NEVER printed on the parcel!)."""
    order = get_object_or_404(Order.objects.prefetch_related("items"), pk=order_id)
    addr = order.shipping_address or {}
    cod_banner = f"COLLECT PAY ON DELIVERY: ₹{order.total_amount} (CASH / SHOPX UPI QR)" if order.payment_method == "POD" else "PREPAID ORDER — DO NOT COLLECT CASH"

    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Label {order.order_number}</title>
<style>
body{{font-family:Arial,sans-serif;max-width:420px;margin:20px auto;border:2px solid #111827;padding:14px}}
.hdr{{background:#1565FF;color:#FFF;padding:8px 12px;font-weight:800;display:flex;justify-content:space-between}}
.cod{{background:#FEF3C7;border:1px dashed #D97706;padding:8px;margin:10px 0;font-weight:800;text-align:center;font-size:13px}}
.sec{{border-top:1px solid #D1D5DB;padding-top:8px;margin-top:8px;font-size:13px}}
</style></head><body>
<div class="hdr"><span>ShopX Motihari Express</span><span>2-DAY SLA</span></div>
<div class="cod">{cod_banner}</div>
<div class="sec"><b>Order:</b> #{order.order_number} | <b>Invoice:</b> {order.invoice_number}</div>
<div class="sec">
  <b>DELIVER TO:</b><br>
  {addr.get('full_name', order.customer.first_name)} ({addr.get('phone', order.customer.phone)})<br>
  {addr.get('line1', '')}, {addr.get('landmark', '')}<br>
  <b>Block:</b> {order.delivery_block or 'Motihari'} | <b>PIN:</b> {order.delivery_pincode or addr.get('pincode', '')}
</div>
<div class="sec" style="font-size:11px;color:#6B7280">Note: Delivery Boy must verify customer's 4-digit In-App OTP before handing over parcel.</div>
</body></html>"""
    return HttpResponse(html)
