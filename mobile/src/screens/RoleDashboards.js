import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, Switch, StyleSheet, Alert, Linking } from "react-native";
import { COLORS } from "../theme/theme";
import { API_BASE_URL, api } from "../config/api";
import { useApp } from "../context/AppContext";

export function DeliveryPartnerScreen() {
  const { logout } = useApp();
  const [orders, setOrders] = useState([]);
  const [cashInHand, setCashInHand] = useState(0);
  const [earnings, setEarnings] = useState(0);
  const [companyUpi, setCompanyUpi] = useState("shopx@upi");
  const [otpInputs, setOtpInputs] = useState({});
  const [podMode, setPodMode] = useState("CASH");
  const [utrInputs, setUtrInputs] = useState({});

  const loadData = async () => {
    try {
      const { data } = await api.get("/delivery-boy/dashboard/");
      setOrders(data.orders || []);
      setCashInHand(data.cash_in_hand || 0);
      setEarnings(data.total_earnings || 0);
      if (data.company_upi_id) setCompanyUpi(data.company_upi_id);
    } catch {}
  };

  useEffect(() => { loadData(); }, []);

  const updateOrderStatus = async (orderId, status, extra = {}) => {
    try {
      await api.post(`/delivery-boy/orders/${orderId}/status/`, { status, ...extra });
      Alert.alert("Updated", `Order marked as ${status}`);
      loadData();
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.error || "Could not update status");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.rowBetween}>
        <Text style={styles.heading}>Delivery Partner (Live)</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <TouchableOpacity onPress={loadData}><Text style={{ color: COLORS.primary, fontWeight: "700" }}>Refresh</Text></TouchableOpacity>
          <TouchableOpacity onPress={logout}><Text style={{ color: COLORS.danger, fontWeight: "700" }}>Logout</Text></TouchableOpacity>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <View style={styles.kpi}><Text style={styles.kpiVal}>₹{earnings}</Text><Text style={styles.muted}>Earnings (₹35+/order)</Text></View>
        <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.warning }]}>₹{cashInHand}</Text><Text style={styles.muted}>Cash in Hand</Text></View>
      </View>

      <View style={styles.card}>
        <Text style={styles.bold}>Pay on Delivery Mode (Doorstep)</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          {["CASH", "COMPANY_UPI_QR"].map((m) => (
            <TouchableOpacity key={m} onPress={() => setPodMode(m)} style={[styles.pill, podMode === m && styles.pillActive]}>
              <Text style={{ color: podMode === m ? "#FFF" : COLORS.text, fontWeight: "700", fontSize: 12 }}>
                {m === "CASH" ? "Cash (To Admin)" : `ShopX UPI (${companyUpi})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {orders.length === 0 ? <Text style={styles.muted}>No assigned orders yet.</Text> : orders.map((o) => (
        <View key={o.id} style={styles.card}>
          <Text style={styles.bold}>#{o.order_number} · {o.status}</Text>
          <Text style={styles.muted}>Address: {o.shipping_address?.line1 || ""} ({o.delivery_block} - {o.delivery_pincode})</Text>
          <Text style={{ fontWeight: "800", marginVertical: 4 }}>
            Collect: {o.payment_method === "POD" ? `₹${o.total_amount}` : "PREPAID (₹0)"} · Payout: ₹{o.delivery_boy_payout}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateOrderStatus(o.id, "PICKED_UP")}>
              <Text style={styles.smallBtnText}>Picked Up</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateOrderStatus(o.id, "OUT_FOR_DELIVERY")}>
              <Text style={styles.smallBtnText}>Out for Delivery</Text>
            </TouchableOpacity>
          </View>
          {o.status !== "DELIVERED" && (
            <>
              <TextInput
                style={styles.input}
                placeholder="Customer 4-Digit In-App OTP"
                keyboardType="numeric"
                value={otpInputs[o.id] || ""}
                onChangeText={(t) => setOtpInputs({ ...otpInputs, [o.id]: t })}
              />
              {podMode === "COMPANY_UPI_QR" && o.payment_method === "POD" && (
                <TextInput
                  style={styles.input}
                  placeholder={`UPI UTR (Paid to ${companyUpi})`}
                  value={utrInputs[o.id] || ""}
                  onChangeText={(t) => setUtrInputs({ ...utrInputs, [o.id]: t })}
                />
              )}
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => updateOrderStatus(o.id, "DELIVERED", {
                  otp: otpInputs[o.id] || "",
                  pod_collection_mode: o.payment_method === "POD" ? podMode : "NONE",
                  pod_upi_utr: utrInputs[o.id] || "",
                })}
              >
                <Text style={styles.primaryBtnText}>Verify OTP & Mark Delivered</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

export function SellerDashboardScreen() {
  const { logout } = useApp();
  const { user } = useApp();
  const [tab, setTab] = useState("WALLET"); // WALLET | ORDERS | PASS | ADD
  const [subInfo, setSubInfo] = useState({ has_active_pass: false, plan_price: 599, plan_days: 7, active_subscription: null });
  const [subRef, setSubRef] = useState("");
  const [wallet, setWallet] = useState({ pending_balance: 0, available_balance: 0, total_withdrawn: 0 });
  const [snapshots, setSnapshots] = useState([]);
  const [orders, setOrders] = useState([]);
  const [title, setTitle] = useState("");
  const [mrp, setMrp] = useState("");
  const [price, setPrice] = useState("");
  const [thumb, setThumb] = useState("");
  const [isCloth, setIsCloth] = useState(true);

  const loadAll = async () => {
    try {
      const [wRes, oRes, sRes] = await Promise.all([api.get("/seller/wallet/"), api.get("/seller/orders/"), api.get("/seller/subscription/")]);
      if (sRes?.data) setSubInfo(sRes.data);
      if (wRes.data?.wallet) setWallet(wRes.data.wallet);
      setSnapshots(wRes.data?.commission_snapshots || []);
      setOrders(oRes.data || []);
    } catch {}
  };

  useEffect(() => { loadAll(); }, []);

  const addProduct = async () => {
    if (!title || !price) return Alert.alert("Required", "Enter product title and selling price");
    try {
      await api.post("/products/", {
        title,
        mrp: Number(mrp || price),
        selling_price: Number(price),
        sizes: isCloth ? ["S", "M", "L", "XL"] : ["Standard"],
        colors: ["#1565FF", "#111827"],
        supports_cloth_tryon: isCloth,
        thumbnail_url: thumb || "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=600",
      });
      setTitle(""); setMrp(""); setPrice(""); setThumb("");
      Alert.alert("Added Live!", "Product saved to Voroa PostgreSQL database.");
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.detail || "Could not save product");
    }
  };

  const packOrder = async (orderId) => {
    try {
      await api.post(`/seller/orders/${orderId}/pack/`);
      Alert.alert("Packed", "Delivery Partner notified for pickup!");
      loadAll();
    } catch {}
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={styles.rowBetween}>
        <Text style={styles.heading}>Seller Panel (Live)</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <TouchableOpacity onPress={loadAll}><Text style={{ color: COLORS.primary, fontWeight: "700" }}>Refresh</Text></TouchableOpacity>
          <TouchableOpacity onPress={logout}><Text style={{ color: COLORS.danger, fontWeight: "700" }}>Logout</Text></TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabRow}>
        {["WALLET", "ORDERS", "PASS", "ADD"].map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[styles.pill, tab === t && styles.pillActive]}>
            <Text style={{ color: tab === t ? "#FFF" : COLORS.text, fontWeight: "700", fontSize: 12 }}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "WALLET" && (
        <>
          <View style={styles.kpiRow}>
            <View style={styles.kpi}><Text style={styles.kpiVal}>₹{wallet.pending_balance}</Text><Text style={styles.muted}>Pending Wallet</Text></View>
            <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.success }]}>₹{wallet.available_balance}</Text><Text style={styles.muted}>Available Payout</Text></View>
          </View>
          {snapshots.map((s) => (
            <View key={s.id} style={styles.card}>
              <Text style={styles.bold}>Order Snapshot #{s.order} ({s.applied_commission_rate}% Locked)</Text>
              <Text style={styles.line}>Product Price: ₹{s.product_price} | Discount: -₹{s.seller_discount}</Text>
              <Text style={styles.line}>ShopX Commission: -₹{s.shopx_commission_amount} | Gross Share: ₹{s.seller_gross_share}</Text>
              <Text style={styles.line}>Line Items (Shipping/GST/Gateway): -₹{s.total_line_item_deductions}</Text>
              <Text style={[styles.bold, { color: COLORS.success, marginTop: 4 }]}>Net Payable: ₹{s.seller_net_payable}</Text>
            </View>
          ))}
        </>
      )}

      {tab === "ORDERS" && orders.map((o) => (
        <View key={o.id} style={styles.card}>
          <Text style={styles.bold}>#{o.order_number} · {o.status}</Text>
          <Text style={styles.muted}>Total: ₹{o.total_amount} · {o.delivery_block} ({o.delivery_pincode})</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <TouchableOpacity style={styles.smallBtn} onPress={() => packOrder(o.id)}>
              <Text style={styles.smallBtnText}>Mark Packed</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => Linking.openURL(`${API_BASE_URL}/orders/${o.id}/invoice/`)}>
              <Text style={styles.smallBtnText}>📄 Print Bill</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => Linking.openURL(`${API_BASE_URL}/orders/${o.id}/shipping-label/`)}>
              <Text style={styles.smallBtnText}>🏷️ Label</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {tab === "PASS" && (
        <View style={styles.card}>
          <Text style={styles.bold}>₹{subInfo.plan_price} / {subInfo.plan_days}-Day Zero-Deduction Pass</Text>
          <Text style={styles.muted}>Active hone par {subInfo.plan_days} din tak Free Delivery & ₹0 Commission — aapke order ka 100% paisa seedha aapke wallet me!</Text>
          {subInfo.has_active_pass ? (
            <View style={{ backgroundColor: "#DCFCE7", padding: 12, borderRadius: 10, marginVertical: 10 }}>
              <Text style={{ color: "#15803D", fontWeight: "800" }}>✓ PASS ACTIVE — Zero Delivery & Commission Deductions!</Text>
              <Text style={{ color: "#166534", fontSize: 12 }}>Expires: {subInfo.active_subscription?.expires_at?.slice(0, 10)}</Text>
            </View>
          ) : (
            <Text style={{ color: COLORS.warning, fontWeight: "700", marginVertical: 8 }}>Status: Inactive</Text>
          )}
          <TextInput style={styles.input} placeholder="UPI / Payment Reference No. (₹599)" value={subRef} onChangeText={setSubRef} />
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={async () => {
              try {
                await api.post("/seller/subscription/", { payment_ref: subRef || "UPI-599" });
                Alert.alert("Activated!", "7-Day Zero-Deduction Seller Pass active ho gaya!");
                setSubRef("");
                loadAll();
              } catch (e) {
                Alert.alert("Error", e?.response?.data?.error || "Activation failed");
              }
            }}
          >
            <Text style={styles.primaryBtnText}>{subInfo.has_active_pass ? "Extend +7 Days (₹599)" : "Activate 7-Day Pass (₹599)"}</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === "ADD" && (
        <View style={styles.card}>
          <Text style={styles.bold}>Add Live Product</Text>
          <TextInput style={styles.input} placeholder="Product Title" value={title} onChangeText={setTitle} />
          <TextInput style={styles.input} placeholder="MRP (₹)" value={mrp} onChangeText={setMrp} keyboardType="numeric" />
          <TextInput style={styles.input} placeholder="Selling Price (₹)" value={price} onChangeText={setPrice} keyboardType="numeric" />
          <TextInput style={styles.input} placeholder="Image URL (optional)" value={thumb} onChangeText={setThumb} />
          <View style={[styles.rowBetween, { marginVertical: 8 }]}>
            <Text>Enable AI Cloth Try-On</Text>
            <Switch value={isCloth} onValueChange={setIsCloth} />
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={addProduct}>
            <Text style={styles.primaryBtnText}>Publish Product Live</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

export function AdminPanelScreen() {
  const { updateBannerLive, logout } = useApp();
  const [tab, setTab] = useState("OVERVIEW"); // OVERVIEW | SELLERS | BANNERS | API_KEYS
  const [sellers, setSellers] = useState([]);
  const [dash, setDash] = useState({ total_users: 0, total_sellers: 0, total_orders: 0, total_sales: 0, total_commission_earned: 0, banners: [], ledger: [] });
  const [settings, setSettings] = useState({
    razorpay_key_id: "", razorpay_key_secret: "", company_upi_id: "shopx@upi",
    platform_commission_percent: "10.00", default_delivery_boy_payout: "35.00",
    free_delivery_min_order: "499.00", vton_provider: "DEMO", vton_api_key: "",
    fcm_server_key: "", sms_api_key: "", push_enabled: true, sms_enabled: false,
  });
  const [bTitle, setBTitle] = useState("Mega Sale");
  const [bDisc, setBDisc] = useState("UP TO 70% OFF");
  const [bSub, setBSub] = useState("Motihari 2-Day Express");
  const [bActive, setBActive] = useState(true);

  const loadAdmin = async () => {
    try {
      const [dRes, sRes, selRes] = await Promise.all([api.get("/admin-panel/dashboard/"), api.get("/admin-panel/settings/"), api.get("/admin-panel/sellers/")]);
      setSellers(selRes.data || []);
      setDash(dRes.data);
      if (dRes.data?.banners?.[0]) {
        const b = dRes.data.banners[0];
        setBTitle(b.title); setBDisc(b.discount_text); setBSub(b.subtitle || ""); setBActive(b.is_active);
      }
      if (sRes.data) setSettings((prev) => ({ ...prev, ...sRes.data }));
    } catch {}
  };

  useEffect(() => { loadAdmin(); }, []);

  const saveBanner = async () => {
    const id = dash.banners?.[0]?.id || 1;
    await updateBannerLive(id, { title: bTitle, discount_text: bDisc, subtitle: bSub, is_active: bActive });
    Alert.alert("Live Updated!", "Home Screen Top Offer Banner saved to database.");
  };

  const saveSettings = async () => {
    try {
      await api.patch("/admin-panel/settings/", settings);
      Alert.alert("Saved Live!", "All API Keys, Commission % & ₹35 Delivery Rules updated in database.");
    } catch {
      Alert.alert("Error", "Could not connect to backend. Check API_BASE_URL.");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.rowBetween}>
        <Text style={styles.heading}>ShopX Super Admin (Live)</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <TouchableOpacity onPress={loadAdmin}><Text style={{ color: COLORS.primary, fontWeight: "700" }}>Refresh</Text></TouchableOpacity>
          <TouchableOpacity onPress={logout}><Text style={{ color: COLORS.danger, fontWeight: "700" }}>Logout</Text></TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabRow}>
        {["OVERVIEW", "SELLERS", "BANNERS", "API_KEYS"].map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[styles.pill, tab === t && styles.pillActive]}>
            <Text style={{ color: tab === t ? "#FFF" : COLORS.text, fontWeight: "700", fontSize: 12 }}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "OVERVIEW" && (
        <>
          <View style={styles.kpiRow}>
            <View style={styles.kpi}><Text style={styles.kpiVal}>₹{dash.total_sales}</Text><Text style={styles.muted}>Total Sales</Text></View>
            <View style={styles.kpi}><Text style={[styles.kpiVal, { color: COLORS.success }]}>₹{dash.total_commission_earned}</Text><Text style={styles.muted}>Commission</Text></View>
          </View>
          <View style={styles.kpiRow}>
            <View style={styles.kpi}><Text style={styles.kpiVal}>{dash.total_orders}</Text><Text style={styles.muted}>Orders</Text></View>
            <View style={styles.kpi}><Text style={styles.kpiVal}>{dash.total_sellers}</Text><Text style={styles.muted}>Sellers</Text></View>
          </View>
          <View style={styles.card}>
            <Text style={styles.bold}>Recent Wallet & Commission Audit Ledger</Text>
            {(dash.ledger || []).slice(0, 8).map((l) => (
              <Text key={l.id} style={styles.line}>• {l.entry_type}: ₹{l.amount} — {l.note}</Text>
            ))}
          </View>
        </>
      )}

      {tab === "SELLERS" && (
        <View>
          {sellers.map((s) => (
            <View key={s.id} style={styles.card}>
              <Text style={styles.bold}>{s.shop_name || s.first_name} ({s.seller_approval_status})</Text>
              <Text style={styles.muted}>{s.email} · {s.phone}</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: "#DCFCE7" }]}
                  onPress={async () => { await api.post(`/admin-panel/sellers/${s.id}/review/`, { action: "APPROVE" }); loadAdmin(); }}
                >
                  <Text style={{ color: "#15803D", fontWeight: "800", fontSize: 12 }}>✓ Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: "#FEE2E2" }]}
                  onPress={async () => { await api.post(`/admin-panel/sellers/${s.id}/review/`, { action: "REJECT" }); loadAdmin(); }}
                >
                  <Text style={{ color: "#B91C1C", fontWeight: "800", fontSize: 12 }}>✕ Reject</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {tab === "BANNERS" && (
        <View style={styles.card}>
          <Text style={styles.bold}>Edit Home Screen Top Banner (Live)</Text>
          <TextInput style={styles.input} value={bTitle} onChangeText={setBTitle} placeholder="Banner Title" />
          <TextInput style={styles.input} value={bDisc} onChangeText={setBDisc} placeholder="UP TO 70% OFF" />
          <TextInput style={styles.input} value={bSub} onChangeText={setBSub} placeholder="Subtitle / Offer Details" />
          <View style={[styles.rowBetween, { marginVertical: 8 }]}>
            <Text>Show Live on Home</Text>
            <Switch value={bActive} onValueChange={setBActive} />
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={saveBanner}>
            <Text style={styles.primaryBtnText}>Save & Push Live</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === "API_KEYS" && (
        <View style={styles.card}>
          <Text style={styles.bold}>Dynamic API Keys & Commission Settings (Zero Hardcoding)</Text>
          <Text style={styles.muted}>Razorpay Key ID</Text>
          <TextInput style={styles.input} value={String(settings.razorpay_key_id || "")} onChangeText={(v) => setSettings({ ...settings, razorpay_key_id: v })} placeholder="rzp_live_..." />
          <Text style={styles.muted}>Razorpay Key Secret</Text>
          <TextInput style={styles.input} value={String(settings.razorpay_key_secret || "")} onChangeText={(v) => setSettings({ ...settings, razorpay_key_secret: v })} placeholder="Secret Key" secureTextEntry />
          <Text style={styles.muted}>Company Official UPI ID (Pay-on-Delivery QR)</Text>
          <TextInput style={styles.input} value={String(settings.company_upi_id || "")} onChangeText={(v) => setSettings({ ...settings, company_upi_id: v })} placeholder="shopx@upi" />
          <Text style={styles.muted}>AI Virtual Try-On API Key (FASHN_AI / REPLICATE)</Text>
          <TextInput style={styles.input} value={String(settings.vton_api_key || "")} onChangeText={(v) => setSettings({ ...settings, vton_api_key: v, vton_provider: v ? "FASHN_AI" : "DEMO" })} placeholder="Paste FASHN AI Key" />
          <Text style={styles.muted}>Firebase Push (FCM Server Key)</Text>
          <TextInput style={styles.input} value={String(settings.fcm_server_key || "")} onChangeText={(v) => setSettings({ ...settings, fcm_server_key: v })} placeholder="FCM Key (₹0 Push)" />
          <Text style={styles.muted}>Default Commission % | Delivery Boy Base Payout (₹35)</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={String(settings.platform_commission_percent)} onChangeText={(v) => setSettings({ ...settings, platform_commission_percent: v })} keyboardType="numeric" />
            <TextInput style={[styles.input, { flex: 1 }]} value={String(settings.default_delivery_boy_payout)} onChangeText={(v) => setSettings({ ...settings, default_delivery_boy_payout: v })} keyboardType="numeric" />
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={saveSettings}>
            <Text style={styles.primaryBtnText}>Save All Keys & Rules Live</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, padding: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  tabRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  heading: { fontSize: 18, fontWeight: "900", color: COLORS.text },
  bold: { fontWeight: "800", color: COLORS.text, marginBottom: 6 },
  muted: { fontSize: 12, color: COLORS.muted },
  line: { fontSize: 12, color: COLORS.text, marginTop: 3 },
  kpiRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  kpi: { flex: 1, backgroundColor: "#FFF", padding: 14, borderRadius: 14, alignItems: "center" },
  kpiVal: { fontSize: 19, fontWeight: "900", color: COLORS.primary },
  card: { backgroundColor: "#FFF", padding: 14, borderRadius: 14, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, marginVertical: 5 },
  pill: { flex: 1, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", backgroundColor: "#FFF" },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  smallBtn: { flex: 1, backgroundColor: COLORS.primaryLight, paddingVertical: 9, borderRadius: 9, alignItems: "center" },
  smallBtnText: { color: COLORS.primaryDark, fontWeight: "800", fontSize: 12 },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: "center", marginTop: 6 },
  primaryBtnText: { color: "#FFF", fontWeight: "800" },
});
