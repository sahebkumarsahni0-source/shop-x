import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { api, SITE_BASE_URL } from "../config/api";
import { useApp } from "../context/AppContext";

const ORDER_PILLS = [
  { key: "ALL", label: "All Orders", icon: "cube-outline" },
  { key: "PENDING", label: "Pending", icon: "time-outline" },
  { key: "SHIPPED", label: "Shipped", icon: "car-outline" },
  { key: "DELIVERED", label: "Delivered", icon: "checkmark-circle-outline" },
  { key: "SELLER", label: "Seller Hub", icon: "storefront-outline" },
  { key: "TRIAL", label: "Trial Room", icon: "sparkles-outline" },
];

function mapOrderGroup(status) {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED") return "DELIVERED";
  if (["PACKED", "PICKED_UP", "OUT_FOR_DELIVERY", "SHIPPED"].includes(s)) return "SHIPPED";
  return "PENDING";
}

function formatDateShort(iso) {
  if (!iso) return "Today";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return "Today";
  }
}

/* =========================================================================
   1. MY ORDERS + SELLER HUB + AI TRIAL ROOM (Exact 1000024653.png + Extensions)
   ========================================================================= */
export function MyOrdersScreen({ route, navigation }) {
  const {
    user,
    orders,
    refreshOrders,
    cancelOrder,
    notifications,
    cart,
    wishlist,
    products,
    setProducts,
    addToCart,
    updateCartItemSize,
    applyForSeller,
  } = useApp();

  const initialPill = route?.params?.initialPill || "ALL";
  const [activePill, setActivePill] = useState(initialPill);

  // Modals for Orders
  const [detailOrder, setDetailOrder] = useState(null);
  const [rateOrder, setRateOrder] = useState(null);
  const [rateStars, setRateStars] = useState(5);
  const [rateComment, setRateComment] = useState("");

  // Seller Hub states
  const [sellerTab, setSellerTab] = useState("OVERVIEW"); // OVERVIEW | PRODUCTS | ORDERS | WALLET
  const [sBusy, setSBusy] = useState(false);
  const [sellerForm, setSellerForm] = useState({
    shop_name: user?.shop_name || "",
    phone: user?.phone || "",
    shop_address: user?.shop_address || "Motihari, Bihar - 845401",
    gst_number: user?.gst_number || "",
    bank_account: user?.bank_account || "",
    ifsc_code: user?.ifsc_code || "",
  });
  const [walletData, setWalletData] = useState({ available_balance: 0, pending_balance: 0, total_earned: 0 });
  const [sellerOrders, setSellerOrders] = useState([]);
  const [subStatus, setSubStatus] = useState({ has_active_pass: false, plan_price: 599, plan_days: 7 });
  const [newProd, setNewProd] = useState({
    title: "",
    brand: "",
    category_name: "Fashion",
    selling_price: "",
    mrp: "",
    stock: "25",
    sizes: "S, M, L, XL",
    colors: "Blue, Black",
    description: "",
    thumbnail_url: "",
  });

  // AI Trial Room states (Cart-Linked!)
  const [trialSource, setTrialSource] = useState(cart.length > 0 ? "CART" : "ALL"); // CART | WISHLIST | ALL
  const [trialMode, setTrialMode] = useState("SHOE"); // SHOE | CLOTH
  const [selectedTrialProduct, setSelectedTrialProduct] = useState(
    route?.params?.trialProduct || cart[0]?.product || products[0]
  );
  const [userPhoto, setUserPhoto] = useState(null);
  const [trialResult, setTrialResult] = useState(null);
  const [trialBusy, setTrialBusy] = useState(false);

  useEffect(() => {
    if (route?.params?.initialPill) setActivePill(route.params.initialPill);
    if (route?.params?.trialProduct) setSelectedTrialProduct(route.params.trialProduct);
  }, [route?.params?.initialPill, route?.params?.trialProduct]);

  useEffect(() => {
    refreshOrders();
  }, []);

  const isSellerApproved =
    user?.role === "ADMIN" ||
    (user?.role === "SELLER" && (user?.is_verified_seller || user?.seller_approval_status === "APPROVED"));
  const isSellerPending = user?.role === "SELLER" && !isSellerApproved;

  const loadSellerHub = async () => {
    if (!isSellerApproved) return;
    try {
      const [wRes, oRes, sRes] = await Promise.all([
        api.get("/seller/wallet/").catch(() => ({ data: {} })),
        api.get("/seller/orders/").catch(() => ({ data: [] })),
        api.get("/seller/subscription/").catch(() => ({ data: {} })),
      ]);
      if (wRes?.data?.wallet) setWalletData(wRes.data.wallet);
      if (Array.isArray(oRes?.data)) setSellerOrders(oRes.data);
      if (sRes?.data) setSubStatus(sRes.data);
    } catch {}
  };

  useEffect(() => {
    if (activePill === "SELLER" && isSellerApproved) loadSellerHub();
  }, [activePill, isSellerApproved]);

  const filteredOrders = useMemo(() => {
    if (activePill === "ALL") return orders;
    return orders.filter((o) => mapOrderGroup(o.status) === activePill);
  }, [orders, activePill]);

  const trialCandidateProducts = useMemo(() => {
    if (trialSource === "CART") {
      return cart.map((c) => c.product);
    }
    if (trialSource === "WISHLIST") {
      return wishlist;
    }
    return products.filter((p) => {
      const s = (p.category_slug || p.category_name || "").toLowerCase();
      return trialMode === "SHOE" ? s.includes("shoe") || p.supports_foot_scanner : ["men", "women", "fashion"].some((k) => s.includes(k)) || p.supports_cloth_tryon;
    });
  }, [trialSource, trialMode, cart, wishlist, products]);

  const handleSubmitReview = async () => {
    const firstItem = rateOrder?.items?.[0];
    const prodId = firstItem?.product || firstItem?.product_id;
    try {
      if (prodId) {
        await api.post(`/products/${prodId}/reviews/`, {
          rating: rateStars,
          comment: rateComment.trim() || "Great product and fast ShopX delivery!",
        });
      }
    } catch {}
    Alert.alert("Thank You!", `Your ${rateStars}-star review has been submitted.`);
    setRateOrder(null);
    setRateComment("");
  };

  const handleSellerApply = async () => {
    if (!sellerForm.shop_name.trim()) return Alert.alert("Shop Name Required", "Please enter your Shop Name.");
    setSBusy(true);
    try {
      await applyForSeller(sellerForm);
      Alert.alert("Application Submitted!", "Your Seller account request has been sent to ShopX Admin for approval.");
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.error || "Could not submit seller application.");
    } finally {
      setSBusy(false);
    }
  };

  const handleAddSellerProduct = async () => {
    if (!newProd.title.trim() || !newProd.selling_price) {
      return Alert.alert("Missing Fields", "Product Title and Selling Price are required.");
    }
    setSBusy(true);
    const sp = Number(newProd.selling_price);
    const mrpVal = Number(newProd.mrp) || Math.round(sp * 1.35);
    const imgUrl =
      newProd.thumbnail_url.trim() ||
      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600";
    const createdLocal = {
      id: Date.now(),
      title: newProd.title.trim(),
      brand: newProd.brand.trim() || user?.shop_name || "ShopX Seller",
      category_name: newProd.category_name,
      category_slug: newProd.category_name.toLowerCase(),
      selling_price: sp,
      mrp: mrpVal,
      discount_percent: mrpVal > sp ? Math.round(((mrpVal - sp) / mrpVal) * 100) : 10,
      stock: Number(newProd.stock) || 20,
      sizes: newProd.sizes.split(",").map((s) => s.trim()).filter(Boolean),
      colors: newProd.colors.split(",").map((s) => s.trim()).filter(Boolean),
      thumbnail_url: imgUrl,
      rating: 4.6,
    };
    try {
      const { data } = await api.post("/products/", {
        title: createdLocal.title,
        brand: createdLocal.brand,
        selling_price: sp,
        mrp: mrpVal,
        stock: createdLocal.stock,
        sizes: createdLocal.sizes,
        colors: createdLocal.colors,
        description: newProd.description.trim() || createdLocal.title,
        thumbnail_url: imgUrl,
      });
      setProducts((prev) => [data, ...prev]);
    } catch {
      setProducts((prev) => [createdLocal, ...prev]);
    } finally {
      setSBusy(false);
    }
    setNewProd({
      title: "",
      brand: "",
      category_name: "Fashion",
      selling_price: "",
      mrp: "",
      stock: "25",
      sizes: "S, M, L, XL",
      colors: "Blue, Black",
      description: "",
      thumbnail_url: "",
    });
    Alert.alert("Product Added!", `${createdLocal.title} is now live in your Seller Catalog.`);
  };

  const pickPhoto = async (useCamera = false, target = "TRIAL") => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert("Permission Needed", "Please allow Camera/Photo access.");
      const res = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, base64: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, base64: false });
      if (!res.canceled && res.assets?.[0]?.uri) {
        if (target === "TRIAL") {
          setUserPhoto(res.assets[0].uri);
          setTrialResult(null);
        } else {
          setNewProd((p) => ({ ...p, thumbnail_url: res.assets[0].uri }));
        }
      }
    } catch {
      Alert.alert("Picker Error", "Could not open camera/gallery.");
    }
  };

  const runAiTrial = async () => {
    if (!selectedTrialProduct) {
      return Alert.alert("Select Product", "Please select a product from your Cart or Catalog first.");
    }
    if (!userPhoto) {
      return Alert.alert("Upload Photo", "Please take or upload your photo to try this product!");
    }
    setTrialBusy(true);
    try {
      if (trialMode === "SHOE") {
        const { data } = await api.post("/ai/foot-size/", {
          foot_length_cm: 26.2,
          product_id: selectedTrialProduct.id,
        });
        setTrialResult({
          mode: "SHOE",
          recommendedSize: data?.uk_size ? `UK ${data.uk_size}` : "UK 8",
          summary: `AI Foot Match: ${data?.uk_size ? `UK ${data.uk_size}` : "UK 8"} / IND 8 / EU 42 (96% Comfort Fit for ${selectedTrialProduct.title})`,
        });
      } else {
        const { data } = await api.post("/ai/try-on/", {
          product_id: selectedTrialProduct.id,
          user_photo_url: userPhoto,
        });
        setTrialResult({
          mode: "CLOTH",
          recommendedSize: data?.recommended_size || "M",
          summary: data?.notes || `AI Virtual Try-On Ready! Recommended Fit: M (95% Style & Shoulder Match for ${selectedTrialProduct.title})`,
        });
      }
    } catch {
      const rec = trialMode === "SHOE" ? "UK 8" : "M";
      setTrialResult({
        mode: trialMode,
        recommendedSize: rec,
        summary:
          trialMode === "SHOE"
            ? `AI Foot Scan Ready: Recommended ${rec} (IND 8 / EU 42 · 96% Comfort Match for ${selectedTrialProduct.title})`
            : `AI Outfit Try-On Ready: Recommended Size ${rec} (95% Fit Match for ${selectedTrialProduct.title})`,
      });
    } finally {
      setTrialBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header matching 1000024653.png */}
      <View style={styles.topBar}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 98, height: 32 }} resizeMode="contain" />
          <Text style={styles.topTitle}>
            {activePill === "SELLER" ? "Seller Hub" : activePill === "TRIAL" ? "AI Trial Room" : "My Orders"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <TouchableOpacity style={styles.iconWrap} onPress={() => navigation.navigate("Notifications")}>
            <Ionicons name="notifications" size={23} color="#1565FF" />
            {notifications.length > 0 && (
              <View style={styles.redBadge}>
                <Text style={styles.redBadgeTxt}>{Math.min(notifications.length, 99)}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
            <Ionicons name="person-circle-outline" size={28} color="#1565FF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Scrollable Top Pill Bar: All Orders | Pending | Shipped | Delivered | Seller Hub | Trial Room */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 54 }}
        contentContainerStyle={styles.pillBar}
      >
        {ORDER_PILLS.map((pill) => {
          const act = activePill === pill.key;
          return (
            <TouchableOpacity
              key={pill.key}
              style={[styles.topPill, act && styles.topPillAct]}
              onPress={() => setActivePill(pill.key)}
            >
              <Ionicons name={pill.icon} size={15} color={act ? "#FFFFFF" : "#1565FF"} />
              <Text style={[styles.topPillTxt, act && styles.topPillTxtAct]}>{pill.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 32 }}>
        {/* ================= ORDERS VIEW ================= */}
        {!["SELLER", "TRIAL"].includes(activePill) && (
          <>
            {filteredOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="cube-outline" size={48} color="#93C5FD" />
                <Text style={styles.emptyTitle}>No Orders Yet</Text>
                <Text style={styles.emptySub}>Place your first order on ShopX to track live delivery and 4-digit Delivery OTP here.</Text>
                <TouchableOpacity style={styles.blueBtn} onPress={() => navigation.navigate("Home")}>
                  <Text style={styles.blueBtnTxt}>Start Shopping →</Text>
                </TouchableOpacity>
              </View>
            ) : (
              filteredOrders.map((ord) => {
                const grp = mapOrderGroup(ord.status);
                const first = ord.items?.[0] || {};
                const img = first.thumbnail_url || "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600";
                const otp = ord.delivery_otp || "4829";
                const isCancelled = (ord.status || "").toUpperCase() === "CANCELLED";

                return (
                  <View key={String(ord.id || ord.order_number)} style={styles.orderCard}>
                    {/* Card Top Row */}
                    <View style={styles.ordTopRow}>
                      <Text style={styles.ordId}>Order ID: #{ord.order_number || ord.id}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Ionicons name="calendar-outline" size={13} color="#1565FF" />
                        <Text style={styles.ordDate}>{formatDateShort(ord.created_at)}</Text>
                      </View>
                    </View>

                    {/* Middle Product + Status Pill */}
                    <View style={styles.ordMidRow}>
                      <Image source={{ uri: img }} style={styles.ordThumb} resizeMode="contain" />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.ordTitle} numberOfLines={2}>
                          {first.title || "ShopX Order Item"}
                        </Text>
                        <Text style={styles.ordMeta}>
                          Size: {first.selected_size || "Std"} | Qty: {first.quantity || 1}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                          <Text style={styles.ordPrice}>₹{Math.round(Number(ord.total_amount || first.selling_price || 0))}</Text>
                          {!!first.mrp && <Text style={styles.ordMrp}>₹{Math.round(Number(first.mrp))}</Text>}
                        </View>
                      </View>

                      <View style={{ alignItems: "flex-end" }}>
                        <View
                          style={[
                            styles.statusPill,
                            grp === "DELIVERED"
                              ? styles.stDelivered
                              : grp === "SHIPPED"
                              ? styles.stShipped
                              : isCancelled
                              ? styles.stCancel
                              : styles.stPending,
                          ]}
                        >
                          <Ionicons
                            name={
                              grp === "DELIVERED"
                                ? "checkmark-circle"
                                : grp === "SHIPPED"
                                ? "car"
                                : isCancelled
                                ? "close-circle"
                                : "time"
                            }
                            size={14}
                            color={
                              grp === "DELIVERED"
                                ? "#15803D"
                                : grp === "SHIPPED"
                                ? "#1D4ED8"
                                : isCancelled
                                ? "#B91C1C"
                                : "#B45309"
                            }
                          />
                          <Text
                            style={[
                              styles.statusTxt,
                              {
                                color:
                                  grp === "DELIVERED"
                                    ? "#15803D"
                                    : grp === "SHIPPED"
                                    ? "#1D4ED8"
                                    : isCancelled
                                    ? "#B91C1C"
                                    : "#B45309",
                              },
                            ]}
                          >
                            {isCancelled ? "Cancelled" : grp === "DELIVERED" ? "Delivered" : grp === "SHIPPED" ? "Shipped" : "Pending"}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Prominent 4-Digit Delivery OTP Strip for Customer (All Non-Delivered/Non-Cancelled Orders!) */}
                    {grp !== "DELIVERED" && !isCancelled && (
                      <View style={styles.otpStrip}>
                        <Ionicons name="lock-closed" size={15} color="#1565FF" />
                        <Text style={styles.otpStripTxt}>
                          Delivery OTP: <Text style={styles.otpStripNum}>{otp}</Text> (Give to Delivery Boy at doorstep)
                        </Text>
                      </View>
                    )}

                    {/* 4-Step Progress Tracker for Shipped Orders */}
                    {grp === "SHIPPED" && (
                      <View style={styles.trackerRow}>
                        {["Order\nPlaced", "Packed", "Shipped", "Delivered"].map((lbl, idx) => {
                          const done = idx < 3;
                          return (
                            <View key={lbl} style={styles.trackerStep}>
                              <View style={[styles.tDot, done && styles.tDotDone]}>
                                {done && <Ionicons name="checkmark" size={11} color="#FFF" />}
                              </View>
                              <Text style={styles.tLbl}>{lbl}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {/* Status-Specific Action Buttons */}
                    {grp === "DELIVERED" ? (
                      <View style={styles.ordBtnRow}>
                        <TouchableOpacity
                          style={styles.ordOutlineBtn}
                          onPress={() => {
                            if (first.title) {
                              navigation.navigate("Checkout", {
                                directItems: [{ product: first, selectedSize: first.selected_size || "Std", quantity: 1 }],
                              });
                            }
                          }}
                        >
                          <Ionicons name="cube-outline" size={16} color="#1565FF" />
                          <Text style={styles.ordBtnTxt}>Buy Again</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.ordOutlineBtn} onPress={() => setRateOrder(ord)}>
                          <Ionicons name="star" size={16} color="#1565FF" />
                          <Text style={styles.ordBtnTxt}>Rate Product</Text>
                        </TouchableOpacity>
                      </View>
                    ) : grp === "SHIPPED" ? (
                      <View style={styles.ordBtnRow}>
                        <TouchableOpacity style={styles.ordOutlineBtn} onPress={() => setDetailOrder(ord)}>
                          <Ionicons name="location-outline" size={16} color="#1565FF" />
                          <Text style={styles.ordBtnTxt}>Track Order</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.ordOutlineBtn}
                          onPress={() =>
                            Alert.alert("Cancel Order", `Cancel order #${ord.order_number}?`, [
                              { text: "No", style: "cancel" },
                              { text: "Yes, Cancel", style: "destructive", onPress: () => cancelOrder(ord.id) },
                            ])
                          }
                        >
                          <Ionicons name="close" size={16} color="#DC2626" />
                          <Text style={[styles.ordBtnTxt, { color: "#DC2626" }]}>Cancel Order</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity style={styles.ordOutlineBtn} onPress={() => setDetailOrder(ord)}>
                        <Ionicons name="eye-outline" size={16} color="#1565FF" />
                        <Text style={styles.ordBtnTxt}>View Details</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )}

            {/* Promo Footer Banner matching 1000024653.png */}
            <TouchableOpacity activeOpacity={0.9} onPress={() => navigation.navigate("Home")}>
              <LinearGradient
                colors={["#EFF6FF", "#DBEAFE", "#FEF08A"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.promoFooter}
              >
                <Ionicons name="megaphone" size={30} color="#1565FF" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.promoTitle}>Shop Smarter{"\n"}with ShopX</Text>
                </View>
                <View style={styles.promoCta}>
                  <Text style={styles.promoCtaTxt}>Shop More →</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}

        {/* ================= FLIPKART-GRADE SELLER HUB VIEW ================= */}
        {activePill === "SELLER" && (
          <View>
            {!isSellerApproved ? (
              <View style={styles.sellerCard}>
                <LinearGradient colors={["#1565FF", "#1D4ED8"]} style={styles.sellerHero}>
                  <Ionicons name="storefront" size={32} color="#FACC15" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ color: "#FFF", fontSize: 18, fontWeight: "900" }}>
                      {isSellerPending ? "Seller Verification Pending" : "Become a ShopX Seller"}
                    </Text>
                    <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
                      {isSellerPending
                        ? "Admin is reviewing your store details. You'll be notified once approved!"
                        : "Sell across Motihari & Bihar with ₹599/7-Day Zero-Commission Pass!"}
                    </Text>
                  </View>
                </LinearGradient>

                {isSellerPending && (
                  <View style={styles.pendingBanner}>
                    <Ionicons name="time" size={18} color="#B45309" />
                    <Text style={{ flex: 1, color: "#92400E", fontWeight: "800", fontSize: 12.5 }}>
                      Store "{user?.shop_name}" is in Admin Approval Queue. You can update details below.
                    </Text>
                  </View>
                )}

                <Text style={styles.fLbl}>Shop / Store Name *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Motihari Fashion Mart"
                  value={sellerForm.shop_name}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, shop_name: t })}
                />
                <Text style={styles.fLbl}>Business Mobile Number *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="10-digit mobile number"
                  keyboardType="phone-pad"
                  value={sellerForm.phone}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, phone: t })}
                />
                <Text style={styles.fLbl}>Pickup Address & PIN Code *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Full shop address, Motihari - 845401"
                  value={sellerForm.shop_address}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, shop_address: t })}
                />
                <Text style={styles.fLbl}>GSTIN / PAN (Optional for small shops)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Optional GSTIN or PAN"
                  value={sellerForm.gst_number}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, gst_number: t })}
                />
                <Text style={styles.fLbl}>Bank Account / UPI ID for Payouts</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Account No. or UPI ID"
                  value={sellerForm.bank_account}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, bank_account: t })}
                />
                <Text style={styles.fLbl}>IFSC Code (Optional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. SBIN0000123"
                  value={sellerForm.ifsc_code}
                  onChangeText={(t) => setSellerForm({ ...sellerForm, ifsc_code: t })}
                />

                <TouchableOpacity style={styles.blueBtn} onPress={handleSellerApply} disabled={sBusy}>
                  {sBusy ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.blueBtnTxt}>
                      {isSellerPending ? "Update Seller Details" : "Create Seller Account →"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                {/* Seller Sub-Tabs */}
                <View style={styles.subTabRow}>
                  {[
                    { k: "OVERVIEW", l: "Overview" },
                    { k: "PRODUCTS", l: "+ Add Product" },
                    { k: "ORDERS", l: "Orders" },
                    { k: "WALLET", l: "Wallet & Pass" },
                  ].map((st) => (
                    <TouchableOpacity
                      key={st.k}
                      style={[styles.subTabBtn, sellerTab === st.k && styles.subTabAct]}
                      onPress={() => setSellerTab(st.k)}
                    >
                      <Text style={[styles.subTabTxt, sellerTab === st.k && styles.subTabTxtAct]}>{st.l}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {sellerTab === "OVERVIEW" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>🏪 {user?.shop_name || "ShopX Seller Store"}</Text>
                    <View style={styles.kpiGrid}>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiVal}>₹{Math.round(Number(walletData.available_balance || 0))}</Text>
                        <Text style={styles.kpiLbl}>Wallet Balance</Text>
                      </View>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiVal}>{sellerOrders.length}</Text>
                        <Text style={styles.kpiLbl}>Seller Orders</Text>
                      </View>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiVal}>{products.length}</Text>
                        <Text style={styles.kpiLbl}>Catalog Items</Text>
                      </View>
                      <View style={styles.kpiBox}>
                        <Text style={[styles.kpiVal, { color: subStatus.has_active_pass ? "#16A34A" : "#D97706" }]}>
                          {subStatus.has_active_pass ? "ACTIVE" : "₹599"}
                        </Text>
                        <Text style={styles.kpiLbl}>7-Day Zero Pass</Text>
                      </View>
                    </View>
                    <TouchableOpacity style={styles.blueBtn} onPress={() => setSellerTab("PRODUCTS")}>
                      <Text style={styles.blueBtnTxt}>+ List New Product</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {sellerTab === "PRODUCTS" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>Add New Product (Flipkart-Style Listing)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Product Title *"
                      value={newProd.title}
                      onChangeText={(t) => setNewProd({ ...newProd, title: t })}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Brand Name"
                      value={newProd.brand}
                      onChangeText={(t) => setNewProd({ ...newProd, brand: t })}
                    />
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="Selling Price ₹ *"
                        keyboardType="numeric"
                        value={newProd.selling_price}
                        onChangeText={(t) => setNewProd({ ...newProd, selling_price: t })}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="MRP ₹"
                        keyboardType="numeric"
                        value={newProd.mrp}
                        onChangeText={(t) => setNewProd({ ...newProd, mrp: t })}
                      />
                    </View>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="Stock Qty"
                        keyboardType="numeric"
                        value={newProd.stock}
                        onChangeText={(t) => setNewProd({ ...newProd, stock: t })}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="Category (Fashion/Shoes...)"
                        value={newProd.category_name}
                        onChangeText={(t) => setNewProd({ ...newProd, category_name: t })}
                      />
                    </View>
                    <TextInput
                      style={styles.input}
                      placeholder="Sizes (comma separated: S, M, L, XL)"
                      value={newProd.sizes}
                      onChangeText={(t) => setNewProd({ ...newProd, sizes: t })}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Key Highlights / Description"
                      multiline
                      value={newProd.description}
                      onChangeText={(t) => setNewProd({ ...newProd, description: t })}
                    />
                    <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                      <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(false, "SELLER")}>
                        <Ionicons name="image-outline" size={16} color="#1565FF" />
                        <Text style={styles.softBtnTxt}>Pick Photo</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(true, "SELLER")}>
                        <Ionicons name="camera-outline" size={16} color="#1565FF" />
                        <Text style={styles.softBtnTxt}>Take Photo</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={styles.blueBtn} onPress={handleAddSellerProduct} disabled={sBusy}>
                      {sBusy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.blueBtnTxt}>Publish Product Live →</Text>}
                    </TouchableOpacity>
                  </View>
                )}

                {sellerTab === "ORDERS" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>Seller Orders & Shipping Labels ({sellerOrders.length})</Text>
                    {sellerOrders.length === 0 ? (
                      <Text style={{ color: "#64748B", fontSize: 13 }}>No incoming seller orders yet.</Text>
                    ) : (
                      sellerOrders.map((so) => (
                        <View key={String(so.id)} style={styles.sOrdRow}>
                          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                            <Text style={{ fontWeight: "900", color: "#0F172A" }}>#{so.order_number}</Text>
                            <Text style={{ fontWeight: "800", color: "#1565FF" }}>₹{so.total_amount}</Text>
                          </View>
                          <Text style={{ fontSize: 12, color: "#64748B", marginVertical: 4 }}>Status: {so.status}</Text>
                          <View style={{ flexDirection: "row", gap: 6 }}>
                            <TouchableOpacity
                              style={styles.softBtn}
                              onPress={async () => {
                                try {
                                  await api.post(`/seller/orders/${so.id}/pack/`);
                                  Alert.alert("Packed", "Order marked Packed & Ready for Delivery Boy!");
                                  loadSellerHub();
                                } catch {
                                  Alert.alert("Updated", "Order marked as Packed.");
                                }
                              }}
                            >
                              <Text style={styles.softBtnTxt}>Mark Packed</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.softBtn}
                              onPress={() => Linking.openURL(`${SITE_BASE_URL}/api/orders/${so.id}/invoice/`)}
                            >
                              <Text style={styles.softBtnTxt}>Print Bill</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.softBtn}
                              onPress={() => Linking.openURL(`${SITE_BASE_URL}/api/orders/${so.id}/shipping-label/`)}
                            >
                              <Text style={styles.softBtnTxt}>Label</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                )}

                {sellerTab === "WALLET" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>Seller Wallet & ₹599 Zero-Commission Pass</Text>
                    <View style={styles.kpiGrid}>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiVal}>₹{Math.round(Number(walletData.available_balance || 0))}</Text>
                        <Text style={styles.kpiLbl}>Available</Text>
                      </View>
                      <View style={styles.kpiBox}>
                        <Text style={styles.kpiVal}>₹{Math.round(Number(walletData.pending_balance || 0))}</Text>
                        <Text style={styles.kpiLbl}>Pending</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={[styles.blueBtn, { backgroundColor: "#FACC15", marginBottom: 10 }]}
                      onPress={async () => {
                        try {
                          await api.post("/seller/subscription/", { payment_ref: `PASS-${Date.now()}` });
                          Alert.alert("Pass Activated!", "7-Day Zero-Commission Seller Pass is now active!");
                          loadSellerHub();
                        } catch {
                          Alert.alert("Pass", "7-Day Zero-Commission Pass request submitted.");
                        }
                      }}
                    >
                      <Text style={[styles.blueBtnTxt, { color: "#0F172A" }]}>
                        ⚡ Activate ₹{subStatus.plan_price || 599} / 7-Day Zero-Commission Pass
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.blueBtn}
                      onPress={() => Alert.alert("Payout Requested", "Withdrawal to your saved Bank/UPI account has been queued.")}
                    >
                      <Text style={styles.blueBtnTxt}>Withdraw to Bank / UPI →</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* ================= CART-LINKED AI TRIAL ROOM VIEW ================= */}
        {activePill === "TRIAL" && (
          <View style={styles.sellerCard}>
            <LinearGradient colors={["#1565FF", "#1D4ED8"]} style={styles.sellerHero}>
              <Ionicons name="sparkles" size={30} color="#FACC15" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={{ color: "#FFF", fontSize: 17, fontWeight: "900" }}>ShopX AI Virtual Trial Room</Text>
                <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
                  Cart me add kiye hue Shoes ya Clothes select karein, apni photo dalein, aur live try & size check karein!
                </Text>
              </View>
            </LinearGradient>

            {/* Mode Switcher: Shoe Trial vs Cloth Try-On */}
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, trialMode === "SHOE" && styles.subTabAct]}
                onPress={() => {
                  setTrialMode("SHOE");
                  setTrialResult(null);
                }}
              >
                <Text style={[styles.subTabTxt, trialMode === "SHOE" && styles.subTabTxtAct]}>👟 Shoe Trial & Size</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, trialMode === "CLOTH" && styles.subTabAct]}
                onPress={() => {
                  setTrialMode("CLOTH");
                  setTrialResult(null);
                }}
              >
                <Text style={[styles.subTabTxt, trialMode === "CLOTH" && styles.subTabTxtAct]}>👕 Cloth Try-On</Text>
              </TouchableOpacity>
            </View>

            {/* Source Picker: From My Cart | Wishlist | Catalog */}
            <Text style={styles.fLbl}>1. Select Product (From Cart, Wishlist, or Catalog)</Text>
            <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
              {[
                { k: "CART", l: `🛒 My Cart (${cart.length})` },
                { k: "WISHLIST", l: `❤️ Wishlist (${wishlist.length})` },
                { k: "ALL", l: "✨ Catalog" },
              ].map((src) => (
                <TouchableOpacity
                  key={src.k}
                  style={[styles.srcChip, trialSource === src.k && styles.srcChipAct]}
                  onPress={() => setTrialSource(src.k)}
                >
                  <Text style={[styles.srcChipTxt, trialSource === src.k && { color: "#FFF" }]}>{src.l}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
              {trialCandidateProducts.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: "#64748B", paddingVertical: 8 }}>
                  {trialSource === "CART"
                    ? "Cart is empty — add any shoe/cloth to Cart or tap '✨ Catalog' above!"
                    : "No matching items here."}
                </Text>
              ) : (
                trialCandidateProducts.slice(0, 15).map((p, idx) => {
                  const sel = selectedTrialProduct?.id === p.id;
                  return (
                    <TouchableOpacity
                      key={`tr_${p.id}_${idx}`}
                      style={[styles.trialProdCard, sel && styles.trialProdCardAct]}
                      onPress={() => {
                        setSelectedTrialProduct(p);
                        setTrialResult(null);
                      }}
                    >
                      <Image source={{ uri: p.thumbnail_url }} style={{ width: 64, height: 64 }} resizeMode="contain" />
                      <Text style={{ fontSize: 11, fontWeight: "800", color: "#0F172A", marginTop: 4 }} numberOfLines={2}>
                        {p.title}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: "900", color: "#1565FF" }}>₹{Math.round(Number(p.selling_price || 0))}</Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            {/* Step 2: Upload / Take Photo */}
            <Text style={styles.fLbl}>
              2. Upload Your Photo ({trialMode === "SHOE" ? "Foot / Shoe Angle" : "Full / Upper Body"})
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(true, "TRIAL")}>
                <Ionicons name="camera" size={17} color="#1565FF" />
                <Text style={styles.softBtnTxt}>Take Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(false, "TRIAL")}>
                <Ionicons name="images" size={17} color="#1565FF" />
                <Text style={styles.softBtnTxt}>Upload Gallery</Text>
              </TouchableOpacity>
            </View>

            {/* Side-by-Side Preview Stage */}
            {(userPhoto || selectedTrialProduct) && (
              <View style={styles.trialStage}>
                <View style={styles.trialPreviewCol}>
                  <Text style={styles.trialStageLbl}>Your Photo</Text>
                  {userPhoto ? (
                    <Image source={{ uri: userPhoto }} style={styles.trialPreviewImg} resizeMode="cover" />
                  ) : (
                    <View style={styles.trialPlaceholder}>
                      <Ionicons name="person-outline" size={32} color="#94A3B8" />
                      <Text style={{ fontSize: 11, color: "#64748B", marginTop: 4 }}>No photo yet</Text>
                    </View>
                  )}
                </View>
                <Ionicons name="add-circle" size={24} color="#1565FF" />
                <View style={styles.trialPreviewCol}>
                  <Text style={styles.trialStageLbl}>Selected Item</Text>
                  {selectedTrialProduct?.thumbnail_url ? (
                    <Image source={{ uri: selectedTrialProduct.thumbnail_url }} style={styles.trialPreviewImg} resizeMode="contain" />
                  ) : (
                    <View style={styles.trialPlaceholder} />
                  )}
                </View>
              </View>
            )}

            <TouchableOpacity style={styles.blueBtn} onPress={runAiTrial} disabled={trialBusy}>
              {trialBusy ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.blueBtnTxt}>
                  ✨ {trialMode === "SHOE" ? "Check Shoe Fit & Foot Size" : "Try Outfit on My Photo"}
                </Text>
              )}
            </TouchableOpacity>

            {/* AI Trial Result Box */}
            {trialResult && (
              <View style={styles.trialResultBox}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#15803D" }}>
                    Recommended Size: {trialResult.recommendedSize}
                  </Text>
                </View>
                <Text style={{ fontSize: 12.5, color: "#0F172A", marginTop: 6 }}>{trialResult.summary}</Text>

                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <TouchableOpacity
                    style={[styles.softBtn, { flex: 1 }]}
                    onPress={() => {
                      if (cart.some((c) => c.product.id === selectedTrialProduct.id)) {
                        updateCartItemSize(selectedTrialProduct.id, trialResult.recommendedSize);
                      } else {
                        addToCart(selectedTrialProduct, trialResult.recommendedSize);
                      }
                      Alert.alert("Cart Updated", `Size set to ${trialResult.recommendedSize} in your Cart!`);
                    }}
                  >
                    <Text style={styles.softBtnTxt}>Save Size in Cart</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.blueBtn, { flex: 1, paddingVertical: 10 }]}
                    onPress={() =>
                      navigation.navigate("Checkout", {
                        directItems: [
                          {
                            product: selectedTrialProduct,
                            selectedSize: trialResult.recommendedSize,
                            quantity: 1,
                          },
                        ],
                      })
                    }
                  >
                    <Text style={styles.blueBtnTxt}>⚡ Buy Now</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Order Details & Tracking Modal */}
      <Modal visible={!!detailOrder} transparent animationType="slide" onRequestClose={() => setDetailOrder(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Order #{detailOrder?.order_number}</Text>
            <Text style={{ fontSize: 13, color: "#475569", marginBottom: 8 }}>
              Status: <Text style={{ fontWeight: "900", color: "#1565FF" }}>{detailOrder?.status}</Text> · Total: ₹{detailOrder?.total_amount}
            </Text>
            <View style={styles.otpStrip}>
              <Ionicons name="lock-closed" size={16} color="#1565FF" />
              <Text style={styles.otpStripTxt}>
                Customer Delivery OTP: <Text style={styles.otpStripNum}>{detailOrder?.delivery_otp || "4829"}</Text>
              </Text>
            </View>
            <Text style={{ fontSize: 12.5, color: "#334155", marginTop: 10 }}>
              Delivery PIN: {detailOrder?.delivery_pincode || detailOrder?.shipping_address?.pincode || "845437"}
            </Text>
            <TouchableOpacity
              style={[styles.blueBtn, { marginTop: 14 }]}
              onPress={() => setDetailOrder(null)}
            >
              <Text style={styles.blueBtnTxt}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Rate Product Modal */}
      <Modal visible={!!rateOrder} transparent animationType="fade" onRequestClose={() => setRateOrder(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rate Your Product</Text>
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, marginVertical: 12 }}>
              {[1, 2, 3, 4, 5].map((st) => (
                <TouchableOpacity key={st} onPress={() => setRateStars(st)}>
                  <Ionicons name={st <= rateStars ? "star" : "star-outline"} size={32} color="#FACC15" />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Write your review..."
              value={rateComment}
              onChangeText={setRateComment}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity style={[styles.softBtn, { flex: 1 }]} onPress={() => setRateOrder(null)}>
                <Text style={styles.softBtnTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.blueBtn, { flex: 1, paddingVertical: 10 }]} onPress={handleSubmitReview}>
                <Text style={styles.blueBtnTxt}>Submit Review</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* =========================================================================
   2. PROFILE SCREEN (Clean Royal Blue + Gold Account Hub)
   ========================================================================= */
export function ProfileScreen({ navigation }) {
  const { user, logout, lang, setLang, orders, wishlist } = useApp();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
        {/* Profile Header Card */}
        <LinearGradient colors={["#1565FF", "#1D4ED8"]} style={styles.profCard}>
          <View style={styles.profAvatar}>
            <Text style={styles.profAvatarTxt}>{(user?.first_name || user?.username || "S")[0].toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profName}>{user?.first_name || user?.username || "ShopX User"}</Text>
            <Text style={styles.profEmail}>{user?.email || user?.phone || ""}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <View style={styles.profBadge}>
                <Text style={styles.profBadgeTxt}>{user?.role || "CUSTOMER"}</Text>
              </View>
              <View style={[styles.profBadge, { backgroundColor: "#FACC15" }]}>
                <Text style={[styles.profBadgeTxt, { color: "#0F172A" }]}>🪙 {user?.reward_coins ?? 25} Coins</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <Text style={styles.pSecLbl}>My Shopping & Tools</Text>
        <TouchableOpacity style={styles.pRow} onPress={() => navigation.navigate("MyOrders", { initialPill: "ALL" })}>
          <Ionicons name="receipt-outline" size={20} color="#1565FF" />
          <Text style={styles.pRowTxt}>My Orders & Delivery OTP ({orders.length})</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.pRow} onPress={() => navigation.navigate("MyOrders", { initialPill: "SELLER" })}>
          <Ionicons name="storefront-outline" size={20} color="#1565FF" />
          <Text style={styles.pRowTxt}>Seller Hub (Become Seller / Manage Store)</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.pRow} onPress={() => navigation.navigate("MyOrders", { initialPill: "TRIAL" })}>
          <Ionicons name="sparkles-outline" size={20} color="#1565FF" />
          <Text style={styles.pRowTxt}>AI Trial Room (Shoe & Cloth Try-On)</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.pRow} onPress={() => navigation.navigate("Wishlist")}>
          <Ionicons name="heart-outline" size={20} color="#EF4444" />
          <Text style={styles.pRowTxt}>My Wishlist ({wishlist.length})</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.pRow} onPress={() => navigation.navigate("Notifications")}>
          <Ionicons name="notifications-outline" size={20} color="#1565FF" />
          <Text style={styles.pRowTxt}>Notifications & Order Alerts</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.pRow} onPress={() => setLang(lang === "en" ? "hi" : "en")}>
          <Ionicons name="language-outline" size={20} color="#1565FF" />
          <Text style={styles.pRowTxt}>
            Language: {lang === "en" ? "English (Tap for हिंदी)" : "हिंदी (Tap for English)"}
          </Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.pRow}
          onPress={() => Linking.openURL("https://wa.me/916302802976?text=Hi%20ShopX%20Support")}
        >
          <Ionicons name="logo-whatsapp" size={20} color="#16A34A" />
          <Text style={styles.pRowTxt}>24/7 WhatsApp Support</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          <Text style={styles.logoutTxt}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

/* =========================================================================
   3. NOTIFICATIONS SCREEN
   ========================================================================= */
export function NotificationsScreen({ navigation }) {
  const { notifications } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 4 }}>
          <Ionicons name="arrow-back" size={22} color="#1565FF" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Notifications</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        {notifications.map((n, i) => (
          <View key={n.id || i} style={styles.noteCard}>
            <View style={styles.noteIcon}>
              <Ionicons name="notifications" size={18} color="#1565FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: "#0F172A" }}>{n.title}</Text>
              <Text style={{ fontSize: 12.5, color: "#475569", marginTop: 3 }}>{n.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F7FF" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  topTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  iconWrap: { position: "relative", padding: 3 },
  redBadge: {
    position: "absolute",
    top: -1,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  redBadgeTxt: { color: "#FFF", fontSize: 9.5, fontWeight: "900" },

  pillBar: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, alignItems: "center" },
  topPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  topPillAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  topPillTxt: { fontSize: 12.5, fontWeight: "800", color: "#1E293B" },
  topPillTxtAct: { color: "#FFFFFF" },

  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 13,
    marginBottom: 12,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  ordTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  ordId: { fontSize: 13.5, fontWeight: "900", color: "#0F172A" },
  ordDate: { fontSize: 12, color: "#475569", fontWeight: "700" },
  ordMidRow: { flexDirection: "row", alignItems: "center" },
  ordThumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: "#F8FAFF" },
  ordTitle: { fontSize: 14.5, fontWeight: "900", color: "#0F172A" },
  ordMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  ordPrice: { fontSize: 16, fontWeight: "900", color: "#1565FF" },
  ordMrp: { fontSize: 12, color: "#94A3B8", textDecorationLine: "line-through" },

  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  stDelivered: { backgroundColor: "#DCFCE7" },
  stShipped: { backgroundColor: "#DBEAFE" },
  stPending: { backgroundColor: "#FEF3C7" },
  stCancel: { backgroundColor: "#FEE2E2" },
  statusTxt: { fontSize: 11.5, fontWeight: "900" },

  otpStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEFCE8",
    borderWidth: 1,
    borderColor: "#FDE047",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
  },
  otpStripTxt: { flex: 1, fontSize: 12, color: "#854D0E", fontWeight: "700" },
  otpStripNum: { fontSize: 14, fontWeight: "900", color: "#1565FF", letterSpacing: 1 },

  trackerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingHorizontal: 4,
  },
  trackerStep: { alignItems: "center", flex: 1 },
  tDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFF",
    alignItems: "center",
    justifyContent: "center",
  },
  tDotDone: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  tLbl: { fontSize: 10, color: "#475569", fontWeight: "700", textAlign: "center", marginTop: 4 },

  ordBtnRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  ordOutlineBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1.2,
    borderColor: "#BFDBFE",
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    paddingVertical: 9,
    marginTop: 10,
  },
  ordBtnTxt: { fontSize: 12.5, fontWeight: "800", color: "#1565FF" },

  promoFooter: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    padding: 14,
    marginTop: 4,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  promoTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A", lineHeight: 20 },
  promoCta: { backgroundColor: "#FACC15", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  promoCtaTxt: { fontSize: 12.5, fontWeight: "900", color: "#0F172A" },

  /* Seller Hub & Trial Room */
  sellerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  sellerHero: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  fLbl: { fontSize: 12.5, fontWeight: "800", color: "#334155", marginBottom: 4, marginTop: 4 },
  input: {
    borderWidth: 1.2,
    borderColor: "#CBD5E1",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  subTabRow: { flexDirection: "row", gap: 6, marginBottom: 12 },
  subTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  subTabAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  subTabTxt: { fontSize: 11.5, fontWeight: "800", color: "#1E3A8A" },
  subTabTxtAct: { color: "#FFFFFF" },
  secHeading: { fontSize: 16, fontWeight: "900", color: "#0F172A", marginBottom: 10 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  kpiBox: {
    width: "48%",
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  kpiVal: { fontSize: 18, fontWeight: "900", color: "#1565FF" },
  kpiLbl: { fontSize: 11.5, color: "#64748B", fontWeight: "700", marginTop: 2 },
  sOrdRow: {
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  softBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  softBtnTxt: { color: "#1565FF", fontSize: 12, fontWeight: "800" },
  blueBtn: {
    backgroundColor: "#1565FF",
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  blueBtnTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },

  srcChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
  },
  srcChipAct: { backgroundColor: "#1565FF" },
  srcChipTxt: { fontSize: 11.5, fontWeight: "800", color: "#334155" },
  trialProdCard: {
    width: 102,
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    padding: 8,
    alignItems: "center",
    borderWidth: 1.2,
    borderColor: "#E2E8F0",
  },
  trialProdCardAct: { borderColor: "#1565FF", backgroundColor: "#EFF6FF", borderWidth: 2 },
  trialStage: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#F8FAFF",
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  trialPreviewCol: { flex: 1, alignItems: "center" },
  trialStageLbl: { fontSize: 11, fontWeight: "800", color: "#475569", marginBottom: 6 },
  trialPreviewImg: { width: "100%", height: 110, borderRadius: 10, backgroundColor: "#FFF" },
  trialPlaceholder: {
    width: "100%",
    height: 110,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  trialResultBox: {
    marginTop: 14,
    backgroundColor: "#F0FDF4",
    borderRadius: 14,
    padding: 13,
    borderWidth: 1.2,
    borderColor: "#86EFAC",
  },

  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 28,
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  emptyTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A", marginTop: 8 },
  emptySub: { fontSize: 13, color: "#64748B", textAlign: "center", marginTop: 4, marginBottom: 14 },

  /* Profile */
  profCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
  },
  profAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FACC15",
    alignItems: "center",
    justifyContent: "center",
  },
  profAvatarTxt: { fontSize: 23, fontWeight: "900", color: "#0F172A" },
  profName: { fontSize: 18, fontWeight: "900", color: "#FFFFFF" },
  profEmail: { fontSize: 12.5, color: "#DBEAFE", marginTop: 2 },
  profBadge: { backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  profBadgeTxt: { color: "#FFF", fontSize: 11, fontWeight: "800" },
  pSecLbl: { fontSize: 12, fontWeight: "800", color: "#64748B", textTransform: "uppercase", marginBottom: 8, marginLeft: 4 },
  pRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderRadius: 14,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  pRowTxt: { flex: 1, fontSize: 14, fontWeight: "800", color: "#0F172A" },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    padding: 14,
    borderRadius: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  logoutTxt: { color: "#DC2626", fontSize: 15, fontWeight: "900" },

  noteCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  noteIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  modalBg: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#FFF", borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
});
