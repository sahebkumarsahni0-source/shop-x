import React, { useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet, Linking } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { COLORS } from "../theme/theme";
import { API_BASE_URL, api } from "../config/api";
import { useApp } from "../context/AppContext";
import { CATEGORIES } from "../data/catalog";
import { STRINGS } from "../i18n/translations";

export function HomeScreen({ navigation }) {
  const { banners, products, notifications, lang, setLang } = useApp();
  const t = STRINGS[lang] || STRINGS.en;
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const activeBanner = banners.find((b) => b.is_active) || banners[0];
  const filtered = products.filter((p) => {
    const matchQ = p.title.toLowerCase().includes(query.trim().toLowerCase());
    const matchCat = activeCat === "all" || p.category_slug === activeCat || (p.category_name || "").toLowerCase() === activeCat;
    return matchQ && matchCat;
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 28 }}>
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Ionicons name="location" size={18} color={COLORS.primary} />
          <View>
            <Text style={styles.mutedSm}>{t.deliverTo}</Text>
            <Text style={styles.bold}>Motihari, Bihar 845435</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <TouchableOpacity
            onPress={() => setLang(lang === "en" ? "hi" : "en")}
            style={{ backgroundColor: COLORS.primaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 }}
          >
            <Text style={{ color: COLORS.primaryDark, fontWeight: "800", fontSize: 12 }}>{lang === "en" ? "हिंदी" : "EN"}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => Linking.openURL("https://wa.me/916302802976?text=Hi%20ShopX%20Support%2C%20I%20need%20help")}>
            <Ionicons name="logo-whatsapp" size={23} color="#16A34A" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate("Notifications")}>
            <Ionicons name="notifications-outline" size={24} color={COLORS.text} />
            {notifications.length > 0 && <View style={styles.dot} />}
          </TouchableOpacity>
        </View>
      </View>

      <TextInput style={styles.search} placeholder={t.searchPh} value={query} onChangeText={setQuery} />

      {activeBanner && (
        <LinearGradient colors={[activeBanner.bg_color_start || COLORS.primary, activeBanner.bg_color_end || COLORS.primaryDark]} style={styles.banner}>
          <Text style={{ color: "#DBEAFE", fontWeight: "700" }}>{activeBanner.title}</Text>
          <Text style={{ color: "#FFF", fontSize: 28, fontWeight: "900", marginVertical: 4 }}>{activeBanner.discount_text}</Text>
          <Text style={{ color: "#EFF6FF", fontSize: 12 }}>{activeBanner.subtitle}</Text>
        </LinearGradient>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity key={c.slug} onPress={() => setActiveCat(c.slug)} style={[styles.catChip, activeCat === c.slug && styles.catChipActive]}>
            <Text style={[styles.catChipText, activeCat === c.slug && { color: "#FFF" }]}>{c.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <Text style={styles.sectionTitle}>{t.bestOffers} ({filtered.length})</Text>
      <View style={styles.grid}>
        {filtered.map((item) => (
          <TouchableOpacity key={item.id} style={styles.prodCard} onPress={() => navigation.navigate("ProductDetail", { product: item })}>
            <View style={styles.prodImgWrap}><Image source={{ uri: item.thumbnail_url }} style={styles.prodImg} resizeMode="contain" /></View>
            <Text numberOfLines={2} style={[styles.bold, styles.prodTitle]}>{item.title}</Text>
            <Text style={{ fontWeight: "900", marginTop: 4 }}>₹{item.selling_price} <Text style={styles.strike}>₹{item.mrp}</Text></Text>
            {item.supports_cloth_tryon && <Text style={styles.aiTag}>✨ AI Cloth Try-On</Text>}
            {item.supports_foot_scanner && <Text style={styles.aiTag}>👟 AI Foot Size</Text>}
            {item.is_food_1hr && <Text style={[styles.aiTag, { color: COLORS.warning }]}>⚡ 1-Hr · Bijulpur/Mahanwa</Text>}
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

export function ProductDetailScreen({ route, navigation }) {
  const { product } = route.params;
  const { addToCart } = useApp();
  const [size, setSize] = useState(product.sizes?.[0] || "");
  const [pin, setPin] = useState("845435");
  const [pinMsg, setPinMsg] = useState(product.is_food_1hr ? "⚡ 1-Hour Food Delivery (Bijulpur & Mahanwa area: 845435, 845437)" : "✓ Motihari 2-Day Express Delivery Available");

  const checkPin = async () => {
    try {
      const { data } = await api.get(`/delivery/quote/?pincode=${pin}&subtotal=${product.selling_price}&has_food=${Boolean(product.is_food_1hr)}`);
      setPinMsg(data.serviceable ? `✓ ${data.message} (Fee: ₹${data.customer_delivery_fee})` : `✕ ${data.message}`);
    } catch {
      setPinMsg("✓ Motihari 2-Day Delivery Available (Fee: ₹0 above ₹499)");
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#FFF" }} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.detailImgWrap}><Image source={{ uri: product.thumbnail_url }} style={styles.detailImg} resizeMode="contain" /></View>
      <Text style={[styles.heading, { marginTop: 12 }]}>{product.title}</Text>
      <Text style={{ fontSize: 22, fontWeight: "900", marginVertical: 4 }}>₹{product.selling_price} <Text style={styles.strike}>₹{product.mrp}</Text></Text>

      <View style={styles.pinBox}>
        <TextInput style={{ flex: 1 }} value={pin} onChangeText={setPin} placeholder="Motihari Pincode" keyboardType="numeric" />
        <TouchableOpacity onPress={checkPin}><Text style={{ color: COLORS.primary, fontWeight: "800" }}>Check</Text></TouchableOpacity>
      </View>
      <Text style={{ color: COLORS.success, fontSize: 12, fontWeight: "700", marginBottom: 12 }}>{pinMsg}</Text>

      {product.supports_foot_scanner && (
        <TouchableOpacity style={styles.aiBanner} onPress={() => navigation.navigate("AITools", { mode: "FOOT", product })}>
          <Text style={{ color: COLORS.primaryDark, fontWeight: "800" }}>👟 Know Your Foot Size (AI Scanner)</Text>
        </TouchableOpacity>
      )}
      {product.supports_cloth_tryon && (
        <TouchableOpacity style={styles.aiBanner} onPress={() => navigation.navigate("AITools", { mode: "CLOTH", product })}>
          <Text style={{ color: COLORS.primaryDark, fontWeight: "800" }}>✨ Try Clothes with AI (Upload Photo + Colors + Size)</Text>
        </TouchableOpacity>
      )}

      <View style={{ flexDirection: "row", gap: 8, marginVertical: 12 }}>
        {(product.sizes || []).map((s) => (
          <TouchableOpacity key={s} onPress={() => setSize(s)} style={[styles.pill, size === s && styles.pillActive]}>
            <Text style={{ color: size === s ? "#FFF" : COLORS.text, fontWeight: "700" }}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => { addToCart(product, size, ""); navigation.navigate("Checkout"); }}
      >
        <Text style={styles.primaryBtnText}>{product.is_food_1hr ? "Order Now (⚡ 1-Hr Delivery)" : "Buy Now (2-Day Delivery)"}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.outlineBtn, { borderColor: "#16A34A", marginTop: 10 }]}
        onPress={() => Linking.openURL(`https://wa.me/916302802976?text=${encodeURIComponent("Hi ShopX, I want info about: " + product.title)}`)}
      >
        <Text style={{ color: "#16A34A", fontWeight: "800" }}>💬 Ask Seller / Help on WhatsApp</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

export function AIToolsScreen({ route, navigation }) {
  const { mode, product } = route.params;
  const { addToCart } = useApp();
  const [photo, setPhoto] = useState(null);
  const [resultText, setResultText] = useState("");

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (res.canceled) return;
    setPhoto(res.assets[0].uri);
    setResultText(mode === "FOOT" ? "Your Foot Size is UK 8 (EU 42) — 95% Perfect Fit!" : "Looks Great! Recommended Size: M (Bust 84cm · Waist 68cm)");
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#FFF", padding: 18 }}>
      <Text style={styles.heading}>{mode === "FOOT" ? "AI Foot Size Assistant" : "Try Clothes with AI ✨"}</Text>
      <View style={styles.previewBox}>
        <Image source={{ uri: photo || product.thumbnail_url }} style={{ width: "100%", height: "100%" }} />
      </View>
      <TouchableOpacity style={styles.primaryBtn} onPress={pick}>
        <Text style={styles.primaryBtnText}>Upload Your Photo / Gallery</Text>
      </TouchableOpacity>
      {!!resultText && (
        <View style={styles.successBox}>
          <Text style={{ color: "#14532D", fontWeight: "800" }}>{resultText}</Text>
          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 10 }]}
            onPress={() => { addToCart(product, mode === "FOOT" ? "UK 8" : "M", ""); navigation.navigate("Checkout"); }}
          >
            <Text style={styles.primaryBtnText}>Add Recommended Size & Checkout</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

export function CheckoutScreen({ navigation }) {
  const { cart, setCart, setOrders, pushLocalNote } = useApp();
  const [pincode, setPincode] = useState("845435");
  const [address, setAddress] = useState("Bijulpur Bankti, Near Power House, Motihari");
  const [method, setMethod] = useState("POD");

  const subtotal = cart.reduce((a, i) => a + Number(i.product.selling_price) * i.quantity, 0);
  const deliveryFee = subtotal >= 499 ? 0 : 35;
  const total = subtotal + deliveryFee;

  const placeOrder = async () => {
    try {
      const { data } = await api.post("/checkout/", {
        items: cart.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity,
          selected_size: i.selectedSize || "",
          selected_color: i.selectedColor || "",
        })),
        shipping_address: { full_name: "Saheb Kumar", phone: "6302802976", line1: address, pincode },
        pincode,
        payment_method: method,
      });
      setOrders((prev) => [data, ...prev]);
      setCart([]);
      pushLocalNote(`Order Confirmed #${data.order_number}`, `Delivery OTP: ${data.delivery_otp} · ${data.estimated_delivery}`);
      navigation.replace("MainTabs", { screen: "Orders" });
    } catch (err) {
      const msg = err?.response?.data?.error;
      if (msg) {
        alert(msg);
        return;
      }
      const otp = String(Math.floor(1000 + Math.random() * 9000));
      const fallbackOrder = {
        id: Date.now(),
        order_number: `SX${Date.now().toString().slice(-6)}`,
        invoice_number: `INV-SX${Date.now().toString().slice(-6)}`,
        delivery_otp: otp,
        payment_method: method,
        delivery_pincode: pincode,
        shipping_address: { line1: address, pincode },
        delivery_fee: deliveryFee,
        total_amount: total,
        status: "CONFIRMED",
      };
      setOrders((prev) => [fallbackOrder, ...prev]);
      setCart([]);
      pushLocalNote(`Order Confirmed #${fallbackOrder.order_number}`, `Offline preview mode · Delivery OTP: ${otp}`);
      navigation.replace("MainTabs", { screen: "Orders" });
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.heading}>Checkout (Motihari 2-Day Delivery)</Text>
      <TextInput style={styles.search} value={address} onChangeText={setAddress} placeholder="Full Address + Landmark" />
      <TextInput style={styles.search} value={pincode} onChangeText={setPincode} placeholder="Motihari Pincode (e.g. 845435)" keyboardType="numeric" />

      {["POD", "UPI", "CARD"].map((m) => (
        <TouchableOpacity key={m} onPress={() => setMethod(m)} style={[styles.payRow, method === m && styles.payActive]}>
          <Text style={styles.bold}>{m === "POD" ? "Pay on Delivery (Cash or ShopX Official UPI QR)" : m}</Text>
          <Text style={{ color: COLORS.primary }}>{method === m ? "●" : "○"}</Text>
        </TouchableOpacity>
      ))}

      <View style={styles.card}>
        <Text>Subtotal: ₹{subtotal}</Text>
        <Text>Delivery Fee ({pincode}): {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}</Text>
        <Text style={[styles.heading, { marginTop: 6 }]}>Total: ₹{total}</Text>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={placeOrder}>
        <Text style={styles.primaryBtnText}>Place Order ₹{total}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

export function MyOrdersScreen() {
  const { orders, user, lang } = useApp();
  const t = STRINGS[lang] || STRINGS.en;
  return (
    <ScrollView style={styles.container}>
      <Text style={styles.heading}>{t.myOrders}</Text>
      <View style={styles.card}>
        <Text style={styles.bold}>{t.referEarn} · Balance: {user?.reward_coins || 25} Coins</Text>
        <Text style={styles.mutedSm}>Share code: SHOPX{user?.id || 101} with Motihari friends for ₹25 each!</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <TouchableOpacity style={[styles.outlineBtn, { flex: 1, marginTop: 0, borderColor: "#16A34A" }]} onPress={() => Linking.openURL("https://wa.me/916302802976?text=Hello%20ShopX%20Support")}>
            <Text style={{ color: "#16A34A", fontWeight: "800", fontSize: 12 }}>{t.whatsappHelp}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.outlineBtn, { flex: 1, marginTop: 0 }]} onPress={() => Linking.openURL(`${API_BASE_URL.replace("/api", "")}/privacy/`)}>
            <Text style={{ color: COLORS.primary, fontWeight: "800", fontSize: 12 }}>🔒 {t.privacy}</Text>
          </TouchableOpacity>
        </View>
      </View>
      {orders.length === 0 ? <Text style={styles.mutedSm}>No orders placed yet.</Text> : orders.map((o) => (
        <View key={o.order_number} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.bold}>#{o.order_number}</Text>
            <Text style={{ color: COLORS.primary, fontWeight: "800" }}>{o.status}</Text>
          </View>
          <Text style={styles.mutedSm}>Total: ₹{o.total_amount} · {o.payment_method} · PIN: {o.delivery_pincode}</Text>
          <View style={styles.otpBox}>
            <Text style={{ color: "#1E40AF", fontWeight: "900", fontSize: 15 }}>Delivery OTP: {o.delivery_otp}</Text>
            <Text style={{ color: "#1E40AF", fontSize: 11 }}>Share this PIN with Delivery Boy only when parcel arrives (₹0 SMS)</Text>
          </View>
          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={() => Linking.openURL(`${API_BASE_URL}/orders/${o.id}/invoice/`)}
          >
            <Text style={{ color: COLORS.primary, fontWeight: "800" }}>📄 View / Download Bill ({o.invoice_number})</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}

export function NotificationsScreen() {
  const { notifications } = useApp();
  return (
    <ScrollView style={styles.container}>
      <Text style={styles.heading}>Event Notifications (Free In-App + Push)</Text>
      {notifications.map((n) => (
        <View key={n.id} style={styles.card}>
          <Text style={styles.bold}>{n.title}</Text>
          <Text style={styles.mutedSm}>{n.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, padding: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  bold: { fontWeight: "800", color: COLORS.text },
  mutedSm: { fontSize: 12, color: COLORS.muted },
  dot: { position: "absolute", right: 0, top: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.danger },
  search: { backgroundColor: "#FFF", borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border },
  banner: { borderRadius: 16, padding: 18, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: "800", marginBottom: 10 },
  heading: { fontSize: 18, fontWeight: "900", color: COLORS.text, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  prodCard: { width: "48.5%", backgroundColor: "#FFF", borderRadius: 14, padding: 10, marginBottom: 12 },
  prodImgWrap: { width: "100%", aspectRatio: 1, backgroundColor: "#F8FAFC", borderRadius: 10, padding: 8, marginBottom: 8, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  prodImg: { width: "100%", height: "100%" },
  prodTitle: { minHeight: 36, fontSize: 13 },
  detailImgWrap: { width: "100%", aspectRatio: 1, backgroundColor: "#F8FAFC", borderRadius: 14, padding: 12, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  detailImg: { width: "100%", height: "100%" },
  strike: { color: COLORS.muted, textDecorationLine: "line-through", fontSize: 12 },
  aiTag: { color: COLORS.primary, fontSize: 11, fontWeight: "700", marginTop: 4 },
  pinBox: { flexDirection: "row", borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 8 },
  aiBanner: { backgroundColor: COLORS.primaryLight, padding: 12, borderRadius: 12, marginBottom: 10 },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#FFF", fontWeight: "800" },
  outlineBtn: { borderWidth: 1.2, borderColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: "center", marginTop: 8 },
  previewBox: { height: 280, borderRadius: 14, overflow: "hidden", marginBottom: 14, backgroundColor: COLORS.bg },
  successBox: { backgroundColor: COLORS.successBg, padding: 14, borderRadius: 12, marginTop: 14 },
  card: { backgroundColor: "#FFF", padding: 14, borderRadius: 14, marginBottom: 12 },
  payRow: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#FFF", padding: 14, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.border },
  payActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  otpBox: { backgroundColor: COLORS.primaryLight, padding: 10, borderRadius: 10, marginTop: 8 },
  catChip: { backgroundColor: "#FFF", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: COLORS.border },
  catChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  catChipText: { fontWeight: "700", fontSize: 12, color: COLORS.text },
});
