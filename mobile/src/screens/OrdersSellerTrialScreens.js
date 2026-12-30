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
  Switch,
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

const SELLER_CATS = ["Fashion", "Food 1-Hr", "Shoes", "Electronics", "Mobiles", "Beauty", "Home"];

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
   1. MY ORDERS + PREMIUM FLIPKART SELLER HUB + CART-LINKED AI TRIAL ROOM
   ========================================================================= */

function resolveOrderThumb(order, catalog) {
  const first = (order?.items && order.items[0]) || null;
  if (first?.thumbnail_url && String(first.thumbnail_url).startsWith("http")) return first.thumbnail_url;
  if (first && Array.isArray(catalog)) {
    const byId = catalog.find((p) => String(p.id) === String(first.product));
    if (byId?.thumbnail_url) return byId.thumbnail_url;
    const tLow = String(first.title || "").toLowerCase();
    const byTitle = catalog.find((p) => String(p.title || "").toLowerCase() === tLow || tLow.includes(String(p.brand || "___").toLowerCase()));
    if (byTitle?.thumbnail_url) return byTitle.thumbnail_url;
  }
  return "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=600";
}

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

  // Order Modals
  const [detailOrder, setDetailOrder] = useState(null);
  const [rateOrder, setRateOrder] = useState(null);
  const [rateStars, setRateStars] = useState(5);
  const [rateComment, setRateComment] = useState("");

  // Seller Hub States
  const [sellerTab, setSellerTab] = useState("OVERVIEW");
  const [sellerOrderFilter, setSellerOrderFilter] = useState("ALL");
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ category: "ORDER_ISSUE", order_number: "", subject: "", message: "" });
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [faqSearch, setFaqSearch] = useState("");
  const [openFaq, setOpenFaq] = useState(0);
  const [activePolicy, setActivePolicy] = useState(null);
  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [changingPw, setChangingPw] = useState(false);

  const loadSupportTickets = async () => {
    try {
      const { data } = await api.get("/support/tickets/");
      setTickets(Array.isArray(data) ? data : []);
    } catch {}
  };

  const handleSubmitTicket = async () => {
    if (!ticketForm.subject.trim() || !ticketForm.message.trim()) {
      showToast({ type: "warning", title: "Missing Details", message: "Please enter a subject and complaint details." });
      return;
    }
    setSubmittingTicket(true);
    try {
      const { data } = await api.post("/support/tickets/", ticketForm);
      setTicketForm({ category: "ORDER_ISSUE", order_number: "", subject: "", message: "" });
      loadSupportTickets();
      showToast({ type: "success", title: "Complaint Raised", message: data?.message || "Ticket created successfully!" });
    } catch (err) {
      showToast({ type: "error", title: "Could Not Submit", message: err?.response?.data?.error || "Try again in a moment." });
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleChangePassword = async () => {
    if (pwForm.new_password.length < 6) {
      showToast({ type: "warning", title: "Weak Password", message: "New password must be at least 6 characters." });
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      showToast({ type: "error", title: "Mismatch", message: "New password and Confirm password do not match." });
      return;
    }
    setChangingPw(true);
    try {
      const { data } = await api.post("/auth/change-password/", {
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      });
      setPwForm({ current_password: "", new_password: "", confirm_password: "" });
      showToast({ type: "success", title: "Password Updated", message: data?.message || "Your account password is updated." });
    } catch (err) {
      showToast({ type: "error", title: "Update Failed", message: err?.response?.data?.error || "Check current password." });
    } finally {
      setChangingPw(false);
    }
  };

  const handleSellerWorkflow = async (orderId, action, reason = "") => {
    try {
      const { data } = await api.post(`/seller/orders/${orderId}/workflow/`, { action, reason });
      loadSellerData();
      showToast({ type: "success", title: "Order Updated", message: data?.message || `Updated (${action})` });
    } catch (err) {
      showToast({ type: "error", title: "Action Failed", message: err?.response?.data?.error || "Please try again." });
    }
  }; // OVERVIEW | LISTINGS | ADD | ORDERS | WALLET
  const [sBusy, setSBusy] = useState(false);
  const [sellerForm, setSellerForm] = useState({
    shop_name: user?.shop_name || "",
    phone: user?.phone || "",
    shop_address: user?.shop_address || "Motihari, Bihar - 845401",
    gst_number: user?.gst_number || "",
    bank_account: user?.bank_account || "",
    ifsc_code: user?.ifsc_code || "",
  });
  const [myProducts, setMyProducts] = useState([]);
  const [myProdSearch, setMyProdSearch] = useState("");
  const [editProdModal, setEditProdModal] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editMrp, setEditMrp] = useState("");
  const [editStock, setEditStock] = useState("");
  const [walletData, setWalletData] = useState({ available_balance: 0, pending_balance: 0, total_earned: 0 });
  const [sellerOrders, setSellerOrders] = useState([]);
  const [subStatus, setSubStatus] = useState({ has_active_pass: false, plan_price: 599, plan_days: 7 });
  const [newProd, setNewProd] = useState({
    title: "",
    brand: user?.shop_name || "",
    category_name: "Fashion",
    selling_price: "",
    mrp: "",
    stock: "25",
    sizes: "S, M, L, XL",
    colors: "Blue, Black",
    description: "",
    thumbnail_url: "",
    supports_cloth_tryon: false,
    supports_foot_scanner: false,
  });

  // AI Trial Room States (Cart-Linked)
  const [trialSource, setTrialSource] = useState(cart.length > 0 ? "CART" : "ALL");
  const [trialMode, setTrialMode] = useState("SHOE");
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
      const [pRes, wRes, oRes, sRes] = await Promise.all([
        api.get("/seller/products/").catch(() => ({ data: { products: [] } })),
        api.get("/seller/wallet/").catch(() => ({ data: {} })),
        api.get("/seller/orders/").catch(() => ({ data: [] })),
        api.get("/seller/subscription/").catch(() => ({ data: {} })),
      ]);
      if (Array.isArray(pRes?.data?.products)) setMyProducts(pRes.data.products);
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

  const filteredMyProducts = useMemo(() => {
    if (!myProdSearch.trim()) return myProducts;
    const q = myProdSearch.trim().toLowerCase();
    return myProducts.filter(
      (p) =>
        (p.title || "").toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.category_name || "").toLowerCase().includes(q)
    );
  }, [myProducts, myProdSearch]);

  const trialCandidateProducts = useMemo(() => {
    if (trialSource === "CART") return cart.map((c) => c.product);
    if (trialSource === "WISHLIST") return wishlist;
    return products.filter((p) => {
      const s = (p.category_slug || p.category_name || "").toLowerCase();
      return trialMode === "SHOE"
        ? s.includes("shoe") || p.supports_foot_scanner
        : ["men", "women", "fashion"].some((k) => s.includes(k)) || p.supports_cloth_tryon;
    });
  }, [trialSource, trialMode, cart, wishlist, products]);

  const liveSp = Number(newProd.selling_price || 0);
  const liveMrp = Number(newProd.mrp || 0);
  const liveSave = liveMrp > liveSp && liveSp > 0 ? liveMrp - liveSp : 0;
  const livePct = liveMrp > liveSp && liveSp > 0 ? Math.round(((liveMrp - liveSp) / liveMrp) * 100) : 0;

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
      supports_cloth_tryon: newProd.supports_cloth_tryon,
      supports_foot_scanner: newProd.supports_foot_scanner,
      is_approved: true,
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
        supports_cloth_tryon: newProd.supports_cloth_tryon,
        supports_foot_scanner: newProd.supports_foot_scanner,
      });
      setMyProducts((prev) => [data, ...prev]);
      setProducts((prev) => [data, ...prev]);
    } catch {
      setMyProducts((prev) => [createdLocal, ...prev]);
      setProducts((prev) => [createdLocal, ...prev]);
    } finally {
      setSBusy(false);
    }
    setNewProd({
      title: "",
      brand: user?.shop_name || "",
      category_name: "Fashion",
      selling_price: "",
      mrp: "",
      stock: "25",
      sizes: "S, M, L, XL",
      colors: "Blue, Black",
      description: "",
      thumbnail_url: "",
      supports_cloth_tryon: false,
      supports_foot_scanner: false,
    });
    setSellerTab("LISTINGS");
    Alert.alert("Product Published!", `${createdLocal.title} is now live in your My Listings tab.`);
  };

  const handleSaveEditProduct = async () => {
    if (!editProdModal) return;
    const upd = {
      selling_price: Number(editPrice) || Number(editProdModal.selling_price),
      mrp: Number(editMrp) || Number(editProdModal.mrp),
      stock: Number(editStock) >= 0 ? Number(editStock) : Number(editProdModal.stock || 0),
    };
    try {
      await api.patch(`/products/${editProdModal.id}/`, upd);
    } catch {}
    setMyProducts((prev) => prev.map((p) => (p.id === editProdModal.id ? { ...p, ...upd } : p)));
    setProducts((prev) => prev.map((p) => (p.id === editProdModal.id ? { ...p, ...upd } : p)));
    setEditProdModal(null);
    Alert.alert("Updated!", "Product price & stock updated live.");
  };

  const handleQuickAddStock = async (prod, addQty = 5) => {
    const nextStock = Number(prod.stock || 0) + addQty;
    try {
      await api.patch(`/products/${prod.id}/`, { stock: nextStock });
    } catch {}
    setMyProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, stock: nextStock } : p)));
  };

  const handleDeleteProduct = (prod) => {
    Alert.alert("Delete Product", `Remove "${prod.title}" from your listings?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.delete(`/products/${prod.id}/`);
          } catch {}
          setMyProducts((prev) => prev.filter((p) => p.id !== prod.id));
          setProducts((prev) => prev.filter((p) => p.id !== prod.id));
        },
      },
    ]);
  };

  const handleActivatePassRazorpay = async () => {
    const price = Number(subStatus.plan_price || 599);
    try {
      const { data } = await api.post("/payments/razorpay/create-order/", {
        amount: price,
        receipt: `PASS-${Date.now()}`,
      });
      if (data?.checkout_url) {
        await Linking.openURL(data.checkout_url);
      }
    } catch {
      // Fallback direct activation if Razorpay keys not pasted yet in Admin
      try {
        await api.post("/seller/subscription/", { payment_ref: `PASS-${Date.now()}` });
        Alert.alert("Pass Activated!", "₹599 / 7-Day Zero-Commission Seller Pass is now active!");
        loadSellerHub();
      } catch {
        Alert.alert("Pass", "Add Razorpay keys in Admin Portal -> Roles & Settings for live payment.");
      }
    }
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
    if (!selectedTrialProduct) return Alert.alert("Select Product", "Select a product from Cart or Catalog first.");
    if (!userPhoto) return Alert.alert("Upload Photo", "Take or upload your photo to try this product!");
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
          summary: data?.notes || `AI Virtual Try-On Ready! Recommended Fit: M (95% Style Match for ${selectedTrialProduct.title})`,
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
      {/* Top Header */}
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

      {/* Scrollable Top Pill Bar */}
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

      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 36 }}>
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
                    <View style={styles.ordTopRow}>
                      <Text style={styles.ordId}>Order ID: #{ord.order_number || ord.id}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Ionicons name="calendar-outline" size={13} color="#1565FF" />
                        <Text style={styles.ordDate}>{formatDateShort(ord.created_at)}</Text>
                      </View>
                    </View>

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

                    {grp !== "DELIVERED" && !isCancelled && (
                      <View style={styles.otpStrip}>
                        <Ionicons name="lock-closed" size={15} color="#1565FF" />
                        <Text style={styles.otpStripTxt}>
                          Delivery OTP: <Text style={styles.otpStripNum}>{otp}</Text> (Give to Delivery Boy at doorstep)
                        </Text>
                      </View>
                    )}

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

        {/* ================= PREMIUM FLIPKART-GRADE SELLER HUB ================= */}
        {activePill === "SELLER" && (
          <View>
            {!isSellerApproved ? (
              <View style={styles.sellerCard}>
                <LinearGradient colors={["#0F172A", "#1565FF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sellerHero}>
                  <View style={styles.storeIconCircle}>
                    <Ionicons name="storefront" size={28} color="#0F172A" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ color: "#FFF", fontSize: 18, fontWeight: "900" }}>
                      {isSellerPending ? "Seller KYC Under Review" : "Start Selling on ShopX"}
                    </Text>
                    <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
                      {isSellerPending
                        ? "Admin is verifying your store. You'll get notified once approved!"
                        : "Reach Motihari & Bihar buyers with ₹599/7-Day Zero-Commission Pass!"}
                    </Text>
                  </View>
                </LinearGradient>

                {isSellerPending && (
                  <View style={styles.pendingBanner}>
                    <Ionicons name="time" size={18} color="#B45309" />
                    <Text style={{ flex: 1, color: "#92400E", fontWeight: "800", fontSize: 12.5 }}>
                      Store "{user?.shop_name}" is in Admin Approval Queue.
                    </Text>
                  </View>
                )}

                <Text style={styles.fLbl}>Shop / Store Name *</Text>
                <TextInput style={styles.input} placeholder="e.g. Motihari Fashion Mart" value={sellerForm.shop_name} onChangeText={(t) => setSellerForm({ ...sellerForm, shop_name: t })} />
                <Text style={styles.fLbl}>Business Mobile Number *</Text>
                <TextInput style={styles.input} placeholder="10-digit mobile number" keyboardType="phone-pad" value={sellerForm.phone} onChangeText={(t) => setSellerForm({ ...sellerForm, phone: t })} />
                <Text style={styles.fLbl}>Pickup Address & PIN Code *</Text>
                <TextInput style={styles.input} placeholder="Full shop address, Motihari - 845401" value={sellerForm.shop_address} onChangeText={(t) => setSellerForm({ ...sellerForm, shop_address: t })} />
                <Text style={styles.fLbl}>GSTIN / PAN (Optional)</Text>
                <TextInput style={styles.input} placeholder="Optional GSTIN or PAN" value={sellerForm.gst_number} onChangeText={(t) => setSellerForm({ ...sellerForm, gst_number: t })} />
                <Text style={styles.fLbl}>Bank Account / UPI ID for Payouts</Text>
                <TextInput style={styles.input} placeholder="Account No. or UPI ID" value={sellerForm.bank_account} onChangeText={(t) => setSellerForm({ ...sellerForm, bank_account: t })} />
                <Text style={styles.fLbl}>IFSC Code (Optional)</Text>
                <TextInput style={styles.input} placeholder="e.g. SBIN0000123" value={sellerForm.ifsc_code} onChangeText={(t) => setSellerForm({ ...sellerForm, ifsc_code: t })} />

                <TouchableOpacity style={styles.blueBtn} onPress={handleSellerApply} disabled={sBusy}>
                  {sBusy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.blueBtnTxt}>{isSellerPending ? "Update Seller Details" : "Create Seller Account →"}</Text>}
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                {/* Premium Royal Blue + Gold Storefront Header */}
                <LinearGradient colors={["#0F172A", "#1565FF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.storeBanner}>
                  <View style={styles.storeIconCircle}>
                    <Ionicons name="storefront" size={26} color="#0F172A" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={styles.storeBannerName} numberOfLines={1}>
                        {user?.shop_name || "ShopX Seller Store"}
                      </Text>
                      <Ionicons name="checkmark-circle" size={16} color="#FACC15" />
                    </View>
                    <Text style={styles.storeBannerSub}>
                      ⭐ 4.8 Seller Rating · {myProducts.length} Live Listings
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.passPill} onPress={() => setSellerTab("WALLET")}>
                    <Ionicons name="flash" size={13} color="#0F172A" />
                    <Text style={styles.passPillTxt}>{subStatus.has_active_pass ? "PASS ON" : "₹599 PASS"}</Text>
                  </TouchableOpacity>
                </LinearGradient>

                {/* Scrollable Seller Sub-Tabs (5 Rich Sections) */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabScroll}>
                  {[
                    { k: "OVERVIEW", l: "Dashboard", ico: "stats-chart" },
                    { k: "LISTINGS", l: `My Listings (${myProducts.length})`, ico: "pricetag" },
                    { k: "ADD", l: "+ Add Product", ico: "add-circle" },
                    { k: "ORDERS", l: `Orders (${sellerOrders.length})`, ico: "receipt" },
                    { k: "WALLET", l: "Wallet & Pass", ico: "wallet" },
                    { k: "SUPPORT", l: "Support & Security", ico: "shield-checkmark" },
                  ].map((st) => {
                    const act = sellerTab === st.k;
                    return (
                      <TouchableOpacity
                        key={st.k}
                        style={[styles.sSubPill, act && styles.sSubPillAct]}
                        onPress={() => { setSellerTab(st.k); if (st.k === "SUPPORT") loadSupportTickets(); }}
                      >
                        <Ionicons name={st.ico} size={14} color={act ? "#FFF" : "#1565FF"} />
                        <Text style={[styles.sSubPillTxt, act && { color: "#FFF" }]}>{st.l}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* TAB 1: PREMIUM OVERVIEW DASHBOARD */}
                {sellerTab === "OVERVIEW" && (
                  <View>
                    <View style={styles.kpiGrid}>
                      <TouchableOpacity style={styles.kpiCardRich} onPress={() => setSellerTab("LISTINGS")}>
                        <View style={[styles.kpiIconBox, { backgroundColor: "#DBEAFE" }]}>
                          <Ionicons name="cube" size={20} color="#1565FF" />
                        </View>
                        <Text style={styles.kpiValBig}>{myProducts.length}</Text>
                        <Text style={styles.kpiLblRich}>My Listed Products</Text>
                        <Text style={styles.kpiLink}>View & Edit →</Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.kpiCardRich} onPress={() => setSellerTab("ORDERS")}>
                        <View style={[styles.kpiIconBox, { backgroundColor: "#FEF3C7" }]}>
                          <Ionicons name="bag-check" size={20} color="#D97706" />
                        </View>
                        <Text style={[styles.kpiValBig, { color: "#D97706" }]}>{sellerOrders.length}</Text>
                        <Text style={styles.kpiLblRich}>Seller Orders</Text>
                        <Text style={styles.kpiLink}>Pack & Ship →</Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.kpiCardRich} onPress={() => setSellerTab("WALLET")}>
                        <View style={[styles.kpiIconBox, { backgroundColor: "#DCFCE7" }]}>
                          <Ionicons name="wallet" size={20} color="#16A34A" />
                        </View>
                        <Text style={[styles.kpiValBig, { color: "#16A34A" }]}>
                          ₹{Math.round(Number(walletData.available_balance || 0))}
                        </Text>
                        <Text style={styles.kpiLblRich}>Available Wallet</Text>
                        <Text style={styles.kpiLink}>Withdraw →</Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.kpiCardRich} onPress={() => setSellerTab("WALLET")}>
                        <View style={[styles.kpiIconBox, { backgroundColor: "#F3E8FF" }]}>
                          <Ionicons name="flash" size={20} color="#7C3AED" />
                        </View>
                        <Text style={[styles.kpiValBig, { color: subStatus.has_active_pass ? "#16A34A" : "#7C3AED" }]}>
                          {subStatus.has_active_pass ? "ACTIVE" : "₹599"}
                        </Text>
                        <Text style={styles.kpiLblRich}>7-Day Zero Pass</Text>
                        <Text style={styles.kpiLink}>Razorpay →</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Quick Actions Card */}
                    <View style={styles.sellerCard}>
                      <Text style={styles.secHeading}>Quick Seller Actions</Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <TouchableOpacity style={[styles.blueBtn, { flex: 1 }]} onPress={() => setSellerTab("ADD")}>
                          <Text style={styles.blueBtnTxt}>+ Add New Product</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.softBtn, { flex: 1 }]} onPress={() => setSellerTab("LISTINGS")}>
                          <Ionicons name="list" size={16} color="#1565FF" />
                          <Text style={styles.softBtnTxt}>My Listings ({myProducts.length})</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                )}

                {/* TAB 2: MY LISTED PRODUCTS MANAGER */}
                {sellerTab === "LISTINGS" && (
                  <View style={styles.sellerCard}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <Text style={styles.secHeading}>My Listed Products ({myProducts.length})</Text>
                      <TouchableOpacity style={styles.miniAddBtn} onPress={() => setSellerTab("ADD")}>
                        <Text style={{ color: "#FFF", fontSize: 12, fontWeight: "900" }}>+ Add</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.searchMini}>
                      <Ionicons name="search" size={16} color="#1565FF" />
                      <TextInput
                        style={{ flex: 1, fontSize: 13.5, color: "#0F172A" }}
                        placeholder="Search your listed products..."
                        value={myProdSearch}
                        onChangeText={setMyProdSearch}
                      />
                    </View>

                    {filteredMyProducts.length === 0 ? (
                      <View style={{ alignItems: "center", paddingVertical: 26 }}>
                        <Ionicons name="cube-outline" size={42} color="#93C5FD" />
                        <Text style={{ fontWeight: "800", color: "#0F172A", marginTop: 8 }}>No Products Listed Yet</Text>
                        <Text style={{ fontSize: 12.5, color: "#64748B", marginTop: 3, marginBottom: 12 }}>
                          Tap "+ Add Product" to publish your first item on ShopX!
                        </Text>
                        <TouchableOpacity style={[styles.blueBtn, { paddingHorizontal: 20 }]} onPress={() => setSellerTab("ADD")}>
                          <Text style={styles.blueBtnTxt}>+ Add First Product</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      filteredMyProducts.map((p) => {
                        const sp = Math.round(Number(p.selling_price || 0));
                        const mrp = Math.round(Number(p.mrp || sp));
                        const pct = mrp > sp ? Math.round(((mrp - sp) / mrp) * 100) : 0;
                        const lowStock = Number(p.stock || 0) <= 5;
                        return (
                          <View key={String(p.id)} style={styles.listingCard}>
                            <Image source={{ uri: p.thumbnail_url }} style={styles.listingImg} resizeMode="contain" />
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                                <Text style={styles.listingTitle} numberOfLines={2}>{p.title}</Text>
                                <View style={[styles.liveBadge, { backgroundColor: lowStock ? "#FEF3C7" : "#DCFCE7" }]}>
                                  <Text style={{ fontSize: 10, fontWeight: "900", color: lowStock ? "#B45309" : "#15803D" }}>
                                    {p.stock ?? 0} in stock
                                  </Text>
                                </View>
                              </View>
                              <Text style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                {p.category_name || "ShopX"} · {p.is_approved === false ? "Pending Approval" : "Live on App"}
                              </Text>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                                <Text style={{ fontSize: 15, fontWeight: "900", color: "#1565FF" }}>₹{sp}</Text>
                                {mrp > sp && <Text style={{ fontSize: 12, color: "#94A3B8", textDecorationLine: "line-through" }}>₹{mrp}</Text>}
                                {pct > 0 && <Text style={{ fontSize: 11, fontWeight: "900", color: "#16A34A" }}>{pct}% OFF</Text>}
                              </View>

                              <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
                                <TouchableOpacity
                                  style={styles.listActBtn}
                                  onPress={() => {
                                    setEditProdModal(p);
                                    setEditPrice(String(sp));
                                    setEditMrp(String(mrp));
                                    setEditStock(String(p.stock ?? 20));
                                  }}
                                >
                                  <Ionicons name="create-outline" size={14} color="#1565FF" />
                                  <Text style={styles.listActTxt}>Edit</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.listActBtn} onPress={() => handleQuickAddStock(p, 5)}>
                                  <Ionicons name="add-circle-outline" size={14} color="#16A34A" />
                                  <Text style={[styles.listActTxt, { color: "#16A34A" }]}>+5 Stock</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.listActBtn, { borderColor: "#FECACA", backgroundColor: "#FEF2F2" }]}
                                  onPress={() => handleDeleteProduct(p)}
                                >
                                  <Ionicons name="trash-outline" size={14} color="#DC2626" />
                                </TouchableOpacity>
                              </View>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* TAB 3: PREMIUM FLIPKART-STYLE ADD PRODUCT FORM */}
                {sellerTab === "ADD" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>List New Product</Text>

                    <View style={{ backgroundColor: "#F8FAFF", borderRadius: 14, padding: 10, borderWidth: 1, borderColor: "#DBEAFE", marginBottom: 12 }}>
                      <Text style={{ fontSize: 11, fontWeight: "900", color: "#1565FF", marginBottom: 6 }}>LIVE CUSTOMER PREVIEW (HOW BUYERS SEE IT)</Text>
                      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#FFF", borderRadius: 12, padding: 8, borderWidth: 1, borderColor: "#E2E8F0" }}>
                        <Image
                          source={{ uri: newProd.thumbnail_url || "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600" }}
                          style={{ width: 74, height: 74, borderRadius: 10, backgroundColor: "#F1F5F9" }}
                          resizeMode="cover"
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }} numberOfLines={2}>
                            {newProd.title || "Your Product Name Preview"}
                          </Text>
                          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                            <Text style={{ fontSize: 15, fontWeight: "900", color: "#1565FF" }}>₹{newProd.selling_price || "499"}</Text>
                            <Text style={{ fontSize: 11.5, color: "#94A3B8", textDecorationLine: "line-through" }}>₹{newProd.mrp || "999"}</Text>
                          </View>
                          <Text style={{ fontSize: 10.5, color: "#16A34A", fontWeight: "700", marginTop: 2 }}>
                            Sizes: {newProd.sizes || "S, M, L, XL"} · Stock: {newProd.stock_qty || "25"}
                          </Text>
                        </View>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
                        {["S, M, L, XL", "UK 6, UK 7, UK 8, UK 9, UK 10", "128GB, 256GB", "Half, Full", "Free Size"].map((sz) => (
                          <TouchableOpacity
                            key={sz}
                            onPress={() => setNewProd((p) => ({ ...p, sizes: sz }))}
                            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: newProd.sizes === sz ? "#1565FF" : "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE" }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: "800", color: newProd.sizes === sz ? "#FFF" : "#1E3A8A" }}>{sz}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>

                    {/* Photo Upload Preview Box */}
                    <View style={styles.photoUploadBox}>
                      {newProd.thumbnail_url ? (
                        <Image source={{ uri: newProd.thumbnail_url }} style={styles.uploadPreviewImg} resizeMode="contain" />
                      ) : (
                        <View style={{ alignItems: "center" }}>
                          <Ionicons name="cloud-upload-outline" size={34} color="#1565FF" />
                          <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A", marginTop: 4 }}>
                            Upload Product Photo
                          </Text>
                          <Text style={{ fontSize: 11.5, color: "#64748B" }}>Clear white-background photo sells 3x faster</Text>
                        </View>
                      )}
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 10, width: "100%" }}>
                        <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(false, "SELLER")}>
                          <Ionicons name="image-outline" size={16} color="#1565FF" />
                          <Text style={styles.softBtnTxt}>Gallery</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.softBtn} onPress={() => pickPhoto(true, "SELLER")}>
                          <Ionicons name="camera-outline" size={16} color="#1565FF" />
                          <Text style={styles.softBtnTxt}>Camera</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text style={styles.fLbl}>Select Category</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                      {SELLER_CATS.map((c) => {
                        const act = newProd.category_name === c;
                        return (
                          <TouchableOpacity
                            key={c}
                            style={[styles.catChip, act && styles.catChipAct]}
                            onPress={() => setNewProd({ ...newProd, category_name: c })}
                          >
                            <Text style={[styles.catChipTxt, act && { color: "#FFF" }]}>{c}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    <Text style={styles.fLbl}>Product Title *</Text>
                    <TextInput style={styles.input} placeholder="e.g. Men's Slim Fit Denim Shirt" value={newProd.title} onChangeText={(t) => setNewProd({ ...newProd, title: t })} />

                    <Text style={styles.fLbl}>Brand / Shop Name</Text>
                    <TextInput style={styles.input} placeholder="e.g. ShopX Original" value={newProd.brand} onChangeText={(t) => setNewProd({ ...newProd, brand: t })} />

                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fLbl}>Selling Price ₹ *</Text>
                        <TextInput style={styles.input} placeholder="499" keyboardType="numeric" value={newProd.selling_price} onChangeText={(t) => setNewProd({ ...newProd, selling_price: t })} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fLbl}>MRP ₹</Text>
                        <TextInput style={styles.input} placeholder="999" keyboardType="numeric" value={newProd.mrp} onChangeText={(t) => setNewProd({ ...newProd, mrp: t })} />
                      </View>
                    </View>

                    {/* Live Discount Calculator Strip */}
                    {liveSave > 0 && (
                      <View style={styles.calcStrip}>
                        <Ionicons name="pricetag" size={15} color="#15803D" />
                        <Text style={{ color: "#15803D", fontWeight: "900", fontSize: 12.5 }}>
                          Live Badge: {livePct}% OFF · Customer Saves ₹{liveSave}
                        </Text>
                      </View>
                    )}

                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fLbl}>Stock Quantity</Text>
                        <TextInput style={styles.input} placeholder="25" keyboardType="numeric" value={newProd.stock} onChangeText={(t) => setNewProd({ ...newProd, stock: t })} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fLbl}>Sizes / Variants</Text>
                        <TextInput style={styles.input} placeholder="S, M, L, XL" value={newProd.sizes} onChangeText={(t) => setNewProd({ ...newProd, sizes: t })} />
                      </View>
                    </View>

                    <Text style={styles.fLbl}>Key Highlights & Description</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 72, textAlignVertical: "top" }]}
                      placeholder="Fabric, warranty, special features..."
                      multiline
                      value={newProd.description}
                      onChangeText={(t) => setNewProd({ ...newProd, description: t })}
                    />

                    {/* AI Trial Room Toggles */}
                    <View style={styles.toggleRow}>
                      <Text style={styles.toggleLbl}>✨ Enable AI Cloth Try-On</Text>
                      <Switch
                        value={newProd.supports_cloth_tryon}
                        onValueChange={(v) => setNewProd({ ...newProd, supports_cloth_tryon: v })}
                        trackColor={{ true: "#93C5FD" }}
                        thumbColor={newProd.supports_cloth_tryon ? "#1565FF" : "#CBD5E1"}
                      />
                    </View>
                    <View style={styles.toggleRow}>
                      <Text style={styles.toggleLbl}>👟 Enable AI Foot Size Scanner</Text>
                      <Switch
                        value={newProd.supports_foot_scanner}
                        onValueChange={(v) => setNewProd({ ...newProd, supports_foot_scanner: v })}
                        trackColor={{ true: "#93C5FD" }}
                        thumbColor={newProd.supports_foot_scanner ? "#1565FF" : "#CBD5E1"}
                      />
                    </View>

                    <TouchableOpacity style={[styles.blueBtn, { marginTop: 10 }]} onPress={handleAddSellerProduct} disabled={sBusy}>
                      {sBusy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.blueBtnTxt}>Publish Product Live →</Text>}
                    </TouchableOpacity>
                  </View>
                )}

                {/* TAB 4: SELLER ORDERS */}
                {sellerTab === "ORDERS" && (
                  <View style={styles.sellerCard}>
                    <Text style={styles.secHeading}>Seller Order Receiving & Pickup ({sellerOrders.length})</Text>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
                      {[
                        { k: "ALL", l: `All (${sellerOrders.length})` },
                        { k: "NEW", l: "Order Received" },
                        { k: "PICKUP", l: "Ready & Pickup OTP" },
                        { k: "DONE", l: "Handed Over / Delivered" },
                      ].map((f) => (
                        <TouchableOpacity
                          key={f.k}
                          onPress={() => setSellerOrderFilter(f.k)}
                          style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: sellerOrderFilter === f.k ? "#1565FF" : "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE" }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: "800", color: sellerOrderFilter === f.k ? "#FFF" : "#1E3A8A" }}>{f.l}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    {sellerOrders
                      .filter((so) => {
                        if (sellerOrderFilter === "NEW") return ["NEW_ORDER", "PLACED", "CONFIRMED"].includes(so.status);
                        if (sellerOrderFilter === "PICKUP") return ["SELLER_ACCEPTED", "PREPARING", "PACKED", "READY_FOR_PICKUP", "DELIVERY_BOY_ASSIGNED", "DELIVERY_BOY_ACCEPTED", "ARRIVED_AT_SELLER"].includes(so.status);
                        if (sellerOrderFilter === "DONE") return ["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER", "DELIVERED"].includes(so.status);
                        return true;
                      })
                      .map((so) => {
                        const isNew = ["NEW_ORDER", "PLACED", "CONFIRMED"].includes(so.status);
                        const isAccepted = so.status === "SELLER_ACCEPTED";
                        const isPreparing = so.status === "PREPARING";
                        const isWaitingPickup = ["PACKED", "READY_FOR_PICKUP", "DELIVERY_BOY_ASSIGNED", "DELIVERY_BOY_ACCEPTED", "ARRIVED_AT_SELLER"].includes(so.status);
                        const isHandedOver = !!so.pickup_verified || ["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER", "DELIVERED"].includes(so.status);
                        const qrUrl = so.pickup_qr_token
                          ? `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(so.pickup_qr_token)}`
                          : null;

                        return (
                          <View key={String(so.id)} style={[styles.sOrdRow, { borderLeftWidth: 4, borderLeftColor: isHandedOver ? "#16A34A" : isNew ? "#F59E0B" : "#1565FF" }]}>
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                              <Text style={{ fontWeight: "900", color: "#0F172A", fontSize: 14 }}>#{so.order_number}</Text>
                              <View style={{ backgroundColor: isHandedOver ? "#DCFCE7" : "#EFF6FF", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 }}>
                                <Text style={{ fontSize: 10.5, fontWeight: "900", color: isHandedOver ? "#15803D" : "#1565FF" }}>
                                  {(so.status || "").replace(/_/g, " ")}
                                </Text>
                              </View>
                            </View>

                            <Text style={{ fontSize: 12, color: "#334155", marginTop: 4, fontWeight: "700" }}>
                              Customer: {so.customer_name || "Buyer"} · Total: ₹{so.total_amount} ({so.payment_method})
                            </Text>
                            {(so.items || []).map((it, idx) => (
                              <Text key={idx} style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                • {it.title} × {it.quantity} {it.selected_size ? `(${it.selected_size})` : ""}
                              </Text>
                            ))}

                            {!!so.delivery_boy_name && (
                              <Text style={{ fontSize: 11.5, color: "#1D4ED8", fontWeight: "700", marginTop: 4 }}>
                                🛵 Assigned Partner: {so.delivery_boy_name} {so.delivery_boy_phone ? `(${so.delivery_boy_phone})` : ""}
                              </Text>
                            )}

                            {isNew && (
                              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                                <TouchableOpacity style={[styles.sOrdBtn, { backgroundColor: "#16A34A" }]} onPress={() => handleSellerWorkflow(so.id, "ACCEPT")}>
                                  <Text style={styles.sOrdBtnTxt}>✓ Accept Order</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.sOrdBtn, { backgroundColor: "#EF4444" }]} onPress={() => handleSellerWorkflow(so.id, "REJECT", "Out of stock")}>
                                  <Text style={styles.sOrdBtnTxt}>✕ Reject</Text>
                                </TouchableOpacity>
                              </View>
                            )}

                            {isAccepted && (
                              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                                <TouchableOpacity style={[styles.sOrdBtn, { backgroundColor: "#2563EB" }]} onPress={() => handleSellerWorkflow(so.id, "PREPARING")}>
                                  <Text style={styles.sOrdBtnTxt}>📦 Start Preparing</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.sOrdBtn, { backgroundColor: "#0F172A" }]} onPress={() => handleSellerWorkflow(so.id, "READY_FOR_PICKUP")}>
                                  <Text style={styles.sOrdBtnTxt}>🛵 Ready for Pickup</Text>
                                </TouchableOpacity>
                              </View>
                            )}

                            {isPreparing && (
                              <TouchableOpacity style={[styles.sOrdBtn, { backgroundColor: "#1565FF", marginTop: 10 }]} onPress={() => handleSellerWorkflow(so.id, "READY_FOR_PICKUP")}>
                                <Text style={styles.sOrdBtnTxt}>🛵 Mark Ready for Pickup (Notify Delivery Boys)</Text>
                              </TouchableOpacity>
                            )}

                            {isWaitingPickup && !isHandedOver && (
                              <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#93C5FD" }}>
                                <Text style={{ fontSize: 11, fontWeight: "900", color: "#1D4ED8" }}>🔐 IN-APP PICKUP VERIFICATION (SHOW TO DELIVERY BOY)</Text>
                                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 11, color: "#475569" }}>4-Digit Pickup OTP:</Text>
                                    <Text style={{ fontSize: 24, fontWeight: "900", color: "#0F172A", letterSpacing: 4 }}>{so.pickup_otp || "----"}</Text>
                                    <Text style={{ fontSize: 10, color: "#64748B", marginTop: 2 }}>Do not hand over package without OTP/QR verify</Text>
                                  </View>
                                  {qrUrl && <Image source={{ uri: qrUrl }} style={{ width: 74, height: 74, borderRadius: 8, backgroundColor: "#FFF" }} />}
                                </View>
                              </View>
                            )}

                            {isHandedOver && (
                              <View style={{ marginTop: 8, padding: 8, borderRadius: 10, backgroundColor: "#DCFCE7", flexDirection: "row", alignItems: "center", gap: 6 }}>
                                <Ionicons name="checkmark-circle" size={16} color="#15803D" />
                                <Text style={{ fontSize: 12, fontWeight: "800", color: "#15803D" }}>
                                  {so.status === "DELIVERED" ? "Delivered to Customer (Verified)" : "Package Handed Over (Pickup Verified)"}
                                </Text>
                              </View>
                            )}

                            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                              <TouchableOpacity
                                style={[styles.sOrdBtn, { backgroundColor: "#EFF6FF" }]}
                                onPress={() => Linking.openURL(`${API_ORIGIN}/api/orders/${so.id}/shipping-label/`)}
                              >
                                <Text style={[styles.sOrdBtnTxt, { color: "#1565FF" }]}>🏷️ Shipping Label</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.sOrdBtn, { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0" }]}
                                onPress={() => Linking.openURL(`${API_ORIGIN}/api/orders/${so.id}/invoice/`)}
                              >
                                <Text style={[styles.sOrdBtnTxt, { color: "#0F172A" }]}>📄 Tax Invoice</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })}
                    {sellerOrders.length === 0 && <Text style={{ color: "#64748B", fontSize: 13 }}>No incoming seller orders yet.</Text>}
                  </View>
                )}

                {sellerTab === "WALLET" && (
                  <View>
                    <LinearGradient colors={["#0F172A", "#1E3A8A"]} style={styles.payoutCard}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ color: "#93C5FD", fontSize: 12, fontWeight: "800" }}>SHOPX SELLER WALLET</Text>
                        <Ionicons name="shield-checkmark" size={18} color="#FACC15" />
                      </View>
                      <Text style={{ color: "#FFF", fontSize: 30, fontWeight: "900", marginTop: 8 }}>
                        ₹{Math.round(Number(walletData.available_balance || 0))}
                      </Text>
                      <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
                        Pending Settlement: ₹{Math.round(Number(walletData.pending_balance || 0))}
                      </Text>
                      <TouchableOpacity
                        style={styles.withdrawBtn}
                        onPress={() => Alert.alert("Payout Requested", "Withdrawal to your saved Bank/UPI account has been queued.")}
                      >
                        <Text style={{ color: "#0F172A", fontWeight: "900", fontSize: 13.5 }}>Withdraw to Bank / UPI →</Text>
                      </TouchableOpacity>
                    </LinearGradient>

                    <View style={styles.sellerCard}>
                      <Text style={styles.secHeading}>⚡ ₹{subStatus.plan_price || 599} / 7-Day Zero-Commission Pass</Text>
                      <Text style={{ fontSize: 12.5, color: "#475569", marginBottom: 12 }}>
                        Pay once via Razorpay and enjoy 0% commission & zero delivery deduction for 7 full days!
                      </Text>
                      <TouchableOpacity style={[styles.blueBtn, { backgroundColor: "#0F172A" }]} onPress={handleActivatePassRazorpay}>
                        <Text style={[styles.blueBtnTxt, { color: "#FACC15" }]}>
                          Pay ₹{subStatus.plan_price || 599} via Razorpay →
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {sellerTab === "SUPPORT" && (
                  <View>
                    <View style={styles.sellerCard}>
                      <Text style={styles.secHeading}>🎧 Seller Support Center</Text>
                      <Text style={{ fontSize: 12, color: "#64748B", marginBottom: 10 }}>
                        Need help with orders, pickup OTP, or settlements? Reach ShopX Seller Care directly:
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: "#16A34A", borderRadius: 12, paddingVertical: 11, alignItems: "center" }}
                          onPress={() => Linking.openURL("https://wa.me/916302802976?text=Hello%20ShopX%20Seller%20Support")}
                        >
                          <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 12 }}>💬 WhatsApp</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: "#1565FF", borderRadius: 12, paddingVertical: 11, alignItems: "center" }}
                          onPress={() => Linking.openURL("tel:+916302802976")}
                        >
                          <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 12 }}>📞 Call Desk</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: "#0F172A", borderRadius: 12, paddingVertical: 11, alignItems: "center" }}
                          onPress={() => Linking.openURL("mailto:sahebkumarsahni0@gmail.com?subject=ShopX%20Seller%20Support")}
                        >
                          <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 12 }}>✉️ Email</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={[styles.sellerCard, { marginTop: 12 }]}>
                      <Text style={styles.secHeading}>🚨 Raise a Complaint / Ticket</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                        {[
                          { k: "ORDER_ISSUE", l: "Order / Pickup" },
                          { k: "PAYOUT_SETTLEMENT", l: "Payout / Wallet" },
                          { k: "DELIVERY_PARTNER", l: "Delivery Boy" },
                          { k: "PRODUCT_LISTING", l: "Catalog" },
                          { k: "ACCOUNT_SECURITY", l: "Account" },
                        ].map((c) => (
                          <TouchableOpacity
                            key={c.k}
                            onPress={() => setTicketForm((f) => ({ ...f, category: c.k }))}
                            style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: ticketForm.category === c.k ? "#1565FF" : "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE" }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: "800", color: ticketForm.category === c.k ? "#FFF" : "#1E3A8A" }}>{c.l}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                      <TextInput
                        style={styles.fInput}
                        placeholder="Order Number (Optional, e.g. SX2026...)"
                        value={ticketForm.order_number}
                        onChangeText={(v) => setTicketForm((f) => ({ ...f, order_number: v }))}
                      />
                      <TextInput
                        style={styles.fInput}
                        placeholder="Complaint Subject *"
                        value={ticketForm.subject}
                        onChangeText={(v) => setTicketForm((f) => ({ ...f, subject: v }))}
                      />
                      <TextInput
                        style={[styles.fInput, { height: 78, textAlignVertical: "top" }]}
                        multiline
                        placeholder="Describe your issue clearly *"
                        value={ticketForm.message}
                        onChangeText={(v) => setTicketForm((f) => ({ ...f, message: v }))}
                      />
                      <TouchableOpacity
                        style={{ backgroundColor: "#1565FF", borderRadius: 12, paddingVertical: 12, alignItems: "center" }}
                        disabled={submittingTicket}
                        onPress={handleSubmitTicket}
                      >
                        <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 13 }}>
                          {submittingTicket ? "Submitting..." : "Submit Complaint Ticket →"}
                        </Text>
                      </TouchableOpacity>

                      {tickets.length > 0 && (
                        <View style={{ marginTop: 12 }}>
                          <Text style={{ fontSize: 12, fontWeight: "900", color: "#0F172A", marginBottom: 6 }}>Your Tickets ({tickets.length})</Text>
                          {tickets.slice(0, 6).map((t) => (
                            <View key={String(t.id)} style={{ backgroundColor: "#F8FAFF", borderRadius: 10, padding: 9, marginBottom: 6, borderWidth: 1, borderColor: "#E2E8F0" }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                <Text style={{ fontWeight: "900", fontSize: 12, color: "#1565FF" }}>{t.ticket_number}</Text>
                                <Text style={{ fontWeight: "900", fontSize: 11, color: t.status === "RESOLVED" ? "#16A34A" : "#D97706" }}>{t.status}</Text>
                              </View>
                              <Text style={{ fontWeight: "800", fontSize: 12.5, color: "#0F172A", marginTop: 2 }}>{t.subject}</Text>
                              <Text style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>{t.message}</Text>
                              {!!t.admin_reply && <Text style={{ fontSize: 11.5, color: "#15803D", fontWeight: "700", marginTop: 4 }}>Admin Reply: {t.admin_reply}</Text>}
                            </View>
                          ))}
                        </View>
                      )}
                    </View>

                    <View style={[styles.sellerCard, { marginTop: 12 }]}>
                      <Text style={styles.secHeading}>📚 Seller Help Center (FAQs)</Text>
                      <TextInput
                        style={styles.fInput}
                        placeholder="Search help topics (OTP, payout, ₹599 pass)..."
                        value={faqSearch}
                        onChangeText={setFaqSearch}
                      />
                      {[
                        { q: "How does Seller Pickup OTP & QR work?", a: "When you mark an order Ready for Pickup, a nearby Delivery Partner is assigned. At your shop, show the 4-digit Pickup OTP or QR Code from Seller Orders. Without verification, the package cannot be marked Picked Up." },
                        { q: "When do I receive my Seller Wallet payout?", a: "Once the Delivery Partner verifies the Customer's 4-digit Delivery OTP, your net earnings credit directly to your Seller Wallet and settle to your bank/UPI account." },
                        { q: "How does the ₹599 7-Day Zero-Commission Pass work?", a: "Activate the pass via Razorpay inside Wallet & Pass to enjoy 0% platform commission and ₹0 delivery deductions on all orders for 7 full days." },
                        { q: "What if a Delivery Boy rejects or doesn't arrive?", a: "If a partner rejects, ShopX automatically reassigns the next available partner. You can also raise an urgent ticket in Raise Complaint." },
                      ]
                        .filter((f) => !faqSearch.trim() || (f.q + f.a).toLowerCase().includes(faqSearch.toLowerCase()))
                        .map((f, idx) => (
                          <TouchableOpacity
                            key={idx}
                            onPress={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                            style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" }}
                          >
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                              <Text style={{ fontWeight: "800", fontSize: 12.5, color: "#0F172A", flex: 1 }}>{f.q}</Text>
                              <Ionicons name={openFaq === idx ? "chevron-up" : "chevron-down"} size={16} color="#1565FF" />
                            </View>
                            {openFaq === idx && <Text style={{ fontSize: 12, color: "#475569", marginTop: 6, lineHeight: 18 }}>{f.a}</Text>}
                          </TouchableOpacity>
                        ))}
                    </View>

                    <View style={[styles.sellerCard, { marginTop: 12 }]}>
                      <Text style={styles.secHeading}>📜 ShopX Seller Policies</Text>
                      {[
                        { k: "AGREEMENT", t: "Seller Partner Agreement", b: "Sellers must list genuine products with accurate pricing, stock counts, and clear photos. Counterfeit or prohibited goods result in immediate suspension." },
                        { k: "COMMISSION", t: "Commission & Payout Policy", b: "Standard commission snapshots are locked immutably at checkout. Active ₹599 7-Day Pass holders enjoy 0% commission. Payouts release after OTP-verified delivery." },
                        { k: "SHIPPING", t: "Packaging & Pickup OTP Policy", b: "Pack items securely before tapping Ready for Pickup. Never hand over any parcel without the Delivery Partner verifying your in-app Pickup OTP or QR Code." },
                        { k: "RETURN", t: "Return & Refund Policy", b: "Verified return requests are reviewed by ShopX Admin. Approved refunds reverse cleanly using the order's locked commission snapshot." },
                      ].map((pol) => (
                        <TouchableOpacity
                          key={pol.k}
                          onPress={() => setActivePolicy(activePolicy === pol.k ? null : pol.k)}
                          style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" }}
                        >
                          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                            <Text style={{ fontWeight: "800", fontSize: 13, color: "#1E3A8A" }}>• {pol.t}</Text>
                            <Ionicons name={activePolicy === pol.k ? "chevron-up" : "chevron-forward"} size={15} color="#64748B" />
                          </View>
                          {activePolicy === pol.k && <Text style={{ fontSize: 12, color: "#475569", marginTop: 6, lineHeight: 18 }}>{pol.b}</Text>}
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={[styles.sellerCard, { marginTop: 12 }]}>
                      <Text style={styles.secHeading}>🔐 Account Security & Password / Login</Text>
                      <View style={{ backgroundColor: "#F0FDF4", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "#BBF7D0", marginBottom: 10 }}>
                        <Text style={{ fontSize: 12, fontWeight: "900", color: "#15803D" }}>✓ Verified ShopX Seller Session (JWT Protected)</Text>
                        <Text style={{ fontSize: 11.5, color: "#334155", marginTop: 2 }}>
                          Login ID: {user?.email || user?.phone || user?.username} · Role: {user?.role}
                        </Text>
                      </View>
                      <TextInput
                        style={styles.fInput}
                        secureTextEntry
                        placeholder="Current Password"
                        value={pwForm.current_password}
                        onChangeText={(v) => setPwForm((p) => ({ ...p, current_password: v }))}
                      />
                      <TextInput
                        style={styles.fInput}
                        secureTextEntry
                        placeholder="New Password (min 6 chars)"
                        value={pwForm.new_password}
                        onChangeText={(v) => setPwForm((p) => ({ ...p, new_password: v }))}
                      />
                      <TextInput
                        style={styles.fInput}
                        secureTextEntry
                        placeholder="Confirm New Password"
                        value={pwForm.confirm_password}
                        onChangeText={(v) => setPwForm((p) => ({ ...p, confirm_password: v }))}
                      />
                      <TouchableOpacity
                        style={{ backgroundColor: "#0F172A", borderRadius: 12, paddingVertical: 12, alignItems: "center" }}
                        disabled={changingPw}
                        onPress={handleChangePassword}
                      >
                        <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 13 }}>
                          {changingPw ? "Updating Password..." : "Update Password Securely"}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={{ marginTop: 14, marginBottom: 24, backgroundColor: "#FEF2F2", borderWidth: 1.5, borderColor: "#FECACA", borderRadius: 14, paddingVertical: 14, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}
                      onPress={() => {
                        logout();
                        showToast({ type: "info", title: "Logged Out", message: "You have been safely signed out of ShopX." });
                      }}
                    >
                      <Ionicons name="log-out-outline" size={18} color="#DC2626" />
                      <Text style={{ color: "#DC2626", fontWeight: "900", fontSize: 14 }}>Logout Seller Account</Text>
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

      {/* Edit Seller Product Modal */}
      <Modal visible={!!editProdModal} transparent animationType="fade" onRequestClose={() => setEditProdModal(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Listing</Text>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 10 }}>{editProdModal?.title}</Text>
            <Text style={styles.fLbl}>Selling Price ₹</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={editPrice} onChangeText={setEditPrice} />
            <Text style={styles.fLbl}>MRP ₹</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={editMrp} onChangeText={setEditMrp} />
            <Text style={styles.fLbl}>Stock Quantity</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={editStock} onChangeText={setEditStock} />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              <TouchableOpacity style={[styles.softBtn, { flex: 1 }]} onPress={() => setEditProdModal(null)}>
                <Text style={styles.softBtnTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.blueBtn, { flex: 1, paddingVertical: 10 }]} onPress={handleSaveEditProduct}>
                <Text style={styles.blueBtnTxt}>Save Changes</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Premium Mockup-Matched ShopX Track Order Modal */}
      <Modal visible={!!detailOrder} animationType="slide" onRequestClose={() => setDetailOrder(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#F3F7FF" }}>
          {detailOrder && (() => {
            const firstIt = (detailOrder.items && detailOrder.items[0]) || {};
            const thumb = resolveOrderThumb(detailOrder, products);
            const otpStr = String(detailOrder.delivery_otp || "----").padEnd(4, "-");
            const st = String(detailOrder.status || "CONFIRMED").toUpperCase();
            const steps = [
              { label: "Order Placed & Accepted", sub: "Confirmed by ShopX Seller", done: true },
              { label: "Packed & Pickup OTP Verified", sub: detailOrder.pickup_verified ? "Verified via Seller Pickup OTP" : "Preparing at Seller Store", done: !!detailOrder.pickup_verified || ["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER", "DELIVERED"].includes(st) },
              { label: "Picked Up by Partner", sub: detailOrder.delivery_boy_name ? `${detailOrder.delivery_boy_name} · ShopX Express` : "ShopX Motihari Express", done: ["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER", "DELIVERED"].includes(st) },
              { label: "Out for Delivery — Live Now", sub: "On the way to your doorstep", done: ["OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER", "DELIVERED"].includes(st), active: ["OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER"].includes(st) },
              { label: "Delivered via OTP", sub: st === "DELIVERED" ? "Delivered & Verified ✓" : "Pending customer OTP verification", done: st === "DELIVERED" },
            ];
            const canCancel = !["DELIVERED", "CANCELLED", "REFUNDED"].includes(st);
            const addr = detailOrder.shipping_address || {};
            const mapQ = encodeURIComponent(`${addr.line1 || ""} ${detailOrder.delivery_block || "Motihari"} Bihar ${detailOrder.delivery_pincode || ""}`);

            return (
              <View style={{ flex: 1 }}>
                {/* Header */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#FFF", paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#E2E8F0" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <TouchableOpacity onPress={() => setDetailOrder(null)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name="arrow-back" size={20} color="#1565FF" />
                    </TouchableOpacity>
                    <View>
                      <Text style={{ fontSize: 16, fontWeight: "900", color: "#0F172A" }}>ShopX Track Order</Text>
                      <Text style={{ fontSize: 11, color: "#64748B", fontWeight: "700" }}>#{detailOrder.order_number}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={{ backgroundColor: "#1565FF", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99 }}
                    onPress={() => Linking.openURL("https://wa.me/916302802976?text=Help%20with%20Order%20" + detailOrder.order_number)}
                  >
                    <Text style={{ color: "#FFF", fontSize: 12, fontWeight: "800" }}>? Help</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 96 }}>
                  {/* Product Summary Card */}
                  <View style={{ backgroundColor: "#FFF", borderRadius: 18, padding: 14, borderWidth: 1, borderColor: "#E2EBF8" }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: "#475569" }}>Order ID: #{detailOrder.order_number}</Text>
                      <View style={{ backgroundColor: st === "CANCELLED" ? "#FEE2E2" : "#DCFCE7", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
                        <Text style={{ fontSize: 11, fontWeight: "900", color: st === "CANCELLED" ? "#DC2626" : "#15803D" }}>{st.replace(/_/g, " ")}</Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                      <Image source={{ uri: thumb }} style={{ width: 76, height: 76, borderRadius: 14, backgroundColor: "#F1F5F9" }} resizeMode="cover" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: "900", color: "#0F172A" }} numberOfLines={2}>{firstIt.title || "ShopX Order"}</Text>
                        <Text style={{ fontSize: 12, color: "#64748B", marginTop: 3 }}>
                          Size: {firstIt.selected_size || "Std"} · Qty: {firstIt.quantity || 1}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 }}>
                          <Text style={{ fontSize: 17, fontWeight: "900", color: "#1565FF" }}>₹{Math.round(Number(detailOrder.total_amount || 0))}</Text>
                          <View style={{ backgroundColor: "#ECFDF5", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                            <Text style={{ fontSize: 10.5, fontWeight: "800", color: "#15803D" }}>{detailOrder.payment_method}</Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Highlighted Royal Blue + Gold In-App Delivery OTP Card */}
                  <LinearGradient colors={["#0E34A0", "#1565FF"]} style={{ borderRadius: 18, padding: 14, marginTop: 12, borderWidth: 1.5, borderColor: "#FACC15" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Ionicons name="lock-closed" size={20} color="#FACC15" />
                        <Text style={{ color: "#FFF", fontSize: 13.5, fontWeight: "900" }}>In-App Delivery OTP:</Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {otpStr.slice(0, 4).split("").map((d, i) => (
                          <View key={i} style={{ width: 32, height: 34, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1.2, borderColor: "#FACC15", alignItems: "center", justifyContent: "center" }}>
                            <Text style={{ color: "#FFF", fontSize: 17, fontWeight: "900" }}>{d}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                    <Text style={{ color: "#DBEAFE", fontSize: 11, marginTop: 8, fontWeight: "600" }}>
                      🛡️ Share only with ShopX Delivery Partner at your doorstep to verify delivery.
                    </Text>
                  </LinearGradient>

                  {/* Live Delivery Partner + Call / Live Map Card */}
                  <View style={{ backgroundColor: "#FFF", borderRadius: 18, padding: 14, marginTop: 12, borderWidth: 1, borderColor: "#E2EBF8" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#DBEAFE", alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="bicycle" size={22} color="#1565FF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: "900", color: "#0F172A" }}>
                          {detailOrder.delivery_boy_name || "ShopX Motihari Express"}
                        </Text>
                        <Text style={{ fontSize: 12, color: "#64748B", marginTop: 1 }}>
                          {detailOrder.estimated_delivery || "Motihari 2-Day Express"} · PIN {detailOrder.delivery_pincode || "845401"}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                      <TouchableOpacity
                        style={{ flex: 1, backgroundColor: "#EFF6FF", borderRadius: 12, paddingVertical: 11, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6 }}
                        onPress={() => Linking.openURL(`tel:${detailOrder.delivery_boy_phone || "+916302802976"}`)}
                      >
                        <Ionicons name="call" size={16} color="#1565FF" />
                        <Text style={{ color: "#1565FF", fontWeight: "900", fontSize: 13 }}>Call Partner</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, backgroundColor: "#1565FF", borderRadius: 12, paddingVertical: 11, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6 }}
                        onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${mapQ}`)}
                      >
                        <Ionicons name="navigate" size={16} color="#FFF" />
                        <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 13 }}>Live Map</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Vertical Delivery Progress Timeline */}
                  <View style={{ backgroundColor: "#FFF", borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1, borderColor: "#E2EBF8" }}>
                    <Text style={{ fontSize: 15, fontWeight: "900", color: "#0F172A", marginBottom: 14 }}>Delivery Progress</Text>
                    {steps.map((s, idx) => (
                      <View key={idx} style={{ flexDirection: "row", gap: 12, marginBottom: idx === steps.length - 1 ? 0 : 14 }}>
                        <View style={{ alignItems: "center" }}>
                          <View style={{
                            width: 24, height: 24, borderRadius: 12,
                            backgroundColor: s.active ? "#1565FF" : s.done ? "#16A34A" : "#E2E8F0",
                            alignItems: "center", justifyContent: "center",
                          }}>
                            <Ionicons name={s.active ? "bicycle" : s.done ? "checkmark" : "ellipse-outline"} size={13} color={s.done || s.active ? "#FFF" : "#94A3B8"} />
                          </View>
                          {idx < steps.length - 1 && (
                            <View style={{ width: 2, height: 24, backgroundColor: s.done ? "#16A34A" : "#E2E8F0", marginTop: 2 }} />
                          )}
                        </View>
                        <View style={{ flex: 1, paddingTop: 1 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: "800", color: s.active ? "#1565FF" : s.done ? "#0F172A" : "#94A3B8" }}>{s.label}</Text>
                          <Text style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>{s.sub}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </ScrollView>

                {/* Sticky Bottom Action Bar: Cancel Order + Download Invoice / Return */}
                <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "#FFF", paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: "#E2E8F0", flexDirection: "row", gap: 10 }}>
                  {canCancel ? (
                    <TouchableOpacity
                      style={{ flex: 1, borderWidth: 1.5, borderColor: "#EF4444", borderRadius: 12, paddingVertical: 12, alignItems: "center" }}
                      onPress={async () => {
                        await cancelOrder(detailOrder.id);
                        setDetailOrder(null);
                        showToast({ type: "info", title: "Order Cancelled", message: `Order #${detailOrder.order_number} has been cancelled.` });
                      }}
                    >
                      <Text style={{ color: "#EF4444", fontWeight: "900", fontSize: 13.5 }}>Cancel Order</Text>
                    </TouchableOpacity>
                  ) : st === "DELIVERED" ? (
                    <TouchableOpacity
                      style={{ flex: 1, borderWidth: 1.5, borderColor: "#D97706", borderRadius: 12, paddingVertical: 12, alignItems: "center" }}
                      onPress={async () => {
                        try {
                          await api.post(`/orders/${detailOrder.id}/return-request/`, { reason: "Customer return request" });
                          refreshOrders();
                          setDetailOrder(null);
                          showToast({ type: "success", title: "Return Requested", message: "ShopX team will review your return shortly." });
                        } catch {}
                      }}
                    >
                      <Text style={{ color: "#D97706", fontWeight: "900", fontSize: 13.5 }}>Request Return</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={{ flex: 1, backgroundColor: "#1565FF", borderRadius: 12, paddingVertical: 12, alignItems: "center" }}
                    onPress={() => Linking.openURL(`${API_ORIGIN}/api/orders/${detailOrder.id}/invoice/`)}
                  >
                    <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 13.5 }}>Download Invoice</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })()}
        </SafeAreaView>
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
            <TextInput style={styles.input} placeholder="Write your review..." value={rateComment} onChangeText={setRateComment} />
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
   2. PROFILE SCREEN
   ========================================================================= */
export function ProfileScreen({ navigation }) {
  const { user, logout, lang, setLang, orders, wishlist } = useApp();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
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
          <Text style={styles.pRowTxt}>Seller Hub (My Listings, Add Product, Wallet)</Text>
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

  statusPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16 },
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

  trackerRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 12, paddingHorizontal: 4 },
  trackerStep: { alignItems: "center", flex: 1 },
  tDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: "#CBD5E1", backgroundColor: "#FFF", alignItems: "center", justifyContent: "center" },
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

  promoFooter: { flexDirection: "row", alignItems: "center", borderRadius: 16, padding: 14, marginTop: 4, borderWidth: 1, borderColor: "#BFDBFE" },
  promoTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A", lineHeight: 20 },
  promoCta: { backgroundColor: "#FACC15", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  promoCtaTxt: { fontSize: 12.5, fontWeight: "900", color: "#0F172A" },

  /* Premium Seller Hub */
  storeBanner: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    elevation: 4,
  },
  storeIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#FACC15",
    alignItems: "center",
    justifyContent: "center",
  },
  storeBannerName: { color: "#FFFFFF", fontSize: 16.5, fontWeight: "900", maxWidth: 165 },
  storeBannerSub: { color: "#DBEAFE", fontSize: 12, fontWeight: "700", marginTop: 3 },
  passPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FACC15",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  passPillTxt: { color: "#0F172A", fontSize: 11, fontWeight: "900" },

  subTabScroll: { gap: 8, paddingBottom: 12 },
  sSubPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  sSubPillAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  sSubPillTxt: { fontSize: 12.5, fontWeight: "800", color: "#0F172A" },

  kpiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10, marginBottom: 12 },
  kpiCardRich: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  kpiIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  kpiValBig: { fontSize: 22, fontWeight: "900", color: "#1565FF" },
  kpiLblRich: { fontSize: 12, fontWeight: "700", color: "#475569", marginTop: 2 },
  kpiLink: { fontSize: 11.5, fontWeight: "800", color: "#1565FF", marginTop: 6 },

  sellerCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, borderWidth: 1.2, borderColor: "#DBEAFE", marginBottom: 12 },
  sellerHero: { flexDirection: "row", alignItems: "center", borderRadius: 14, padding: 14, marginBottom: 12 },
  pendingBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FEF3C7", borderRadius: 12, padding: 10, marginBottom: 12 },
  miniAddBtn: { backgroundColor: "#1565FF", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  searchMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    marginBottom: 12,
  },
  listingCard: {
    flexDirection: "row",
    backgroundColor: "#F8FAFF",
    borderRadius: 14,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  listingImg: { width: 74, height: 74, borderRadius: 10, backgroundColor: "#FFF" },
  listingTitle: { flex: 1, fontSize: 13.5, fontWeight: "900", color: "#0F172A", marginRight: 6 },
  liveBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  listActBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  listActTxt: { fontSize: 11.5, fontWeight: "800", color: "#1565FF" },

  photoUploadBox: {
    backgroundColor: "#F8FAFF",
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#93C5FD",
    padding: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  uploadPreviewImg: { width: 140, height: 120, borderRadius: 12, backgroundColor: "#FFF" },
  catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE" },
  catChipAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  catChipTxt: { fontSize: 12, fontWeight: "800", color: "#1E3A8A" },
  calcStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#DCFCE7",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  toggleLbl: { fontSize: 13, fontWeight: "800", color: "#0F172A" },

  payoutCard: { borderRadius: 18, padding: 18, marginBottom: 12, elevation: 4 },
  withdrawBtn: {
    backgroundColor: "#FACC15",
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    marginTop: 14,
  },

  fLbl: { fontSize: 12, fontWeight: "800", color: "#334155", marginBottom: 4, marginTop: 2 },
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
  subTabBtn: { flex: 1, paddingVertical: 9, borderRadius: 12, backgroundColor: "#EFF6FF", alignItems: "center", borderWidth: 1, borderColor: "#BFDBFE" },
  subTabAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  subTabTxt: { fontSize: 12, fontWeight: "800", color: "#1E3A8A" },
  subTabTxtAct: { color: "#FFFFFF" },
  secHeading: { fontSize: 15.5, fontWeight: "900", color: "#0F172A", marginBottom: 10 },
  sOrdRow: { backgroundColor: "#F8FAFF", borderRadius: 12, padding: 11, marginBottom: 8, borderWidth: 1, borderColor: "#DBEAFE" },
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
  blueBtn: { backgroundColor: "#1565FF", borderRadius: 13, paddingVertical: 13, alignItems: "center", justifyContent: "center" },
  blueBtnTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },

  srcChip: { flex: 1, paddingVertical: 7, borderRadius: 10, backgroundColor: "#F1F5F9", alignItems: "center" },
  srcChipAct: { backgroundColor: "#1565FF" },
  srcChipTxt: { fontSize: 11.5, fontWeight: "800", color: "#334155" },
  trialProdCard: { width: 102, backgroundColor: "#F8FAFF", borderRadius: 12, padding: 8, alignItems: "center", borderWidth: 1.2, borderColor: "#E2E8F0" },
  trialProdCardAct: { borderColor: "#1565FF", backgroundColor: "#EFF6FF", borderWidth: 2 },
  trialStage: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: "#F8FAFF", borderRadius: 14, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: "#DBEAFE" },
  trialPreviewCol: { flex: 1, alignItems: "center" },
  trialStageLbl: { fontSize: 11, fontWeight: "800", color: "#475569", marginBottom: 6 },
  trialPreviewImg: { width: "100%", height: 110, borderRadius: 10, backgroundColor: "#FFF" },
  trialPlaceholder: { width: "100%", height: 110, borderRadius: 10, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },
  trialResultBox: { marginTop: 14, backgroundColor: "#F0FDF4", borderRadius: 14, padding: 13, borderWidth: 1.2, borderColor: "#86EFAC" },

  emptyCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 28, alignItems: "center", marginBottom: 14, borderWidth: 1, borderColor: "#DBEAFE" },
  emptyTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A", marginTop: 8 },
  emptySub: { fontSize: 13, color: "#64748B", textAlign: "center", marginTop: 4, marginBottom: 14 },

  profCard: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 18, padding: 16, marginBottom: 18 },
  profAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#FACC15", alignItems: "center", justifyContent: "center" },
  profAvatarTxt: { fontSize: 23, fontWeight: "900", color: "#0F172A" },
  profName: { fontSize: 18, fontWeight: "900", color: "#FFFFFF" },
  profEmail: { fontSize: 12.5, color: "#DBEAFE", marginTop: 2 },
  profBadge: { backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  profBadgeTxt: { color: "#FFF", fontSize: 11, fontWeight: "800" },
  pSecLbl: { fontSize: 12, fontWeight: "800", color: "#64748B", textTransform: "uppercase", marginBottom: 8, marginLeft: 4 },
  pRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", padding: 14, borderRadius: 14, marginBottom: 9, borderWidth: 1, borderColor: "#DBEAFE" },
  pRowTxt: { flex: 1, fontSize: 14, fontWeight: "800", color: "#0F172A" },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FEF2F2", padding: 14, borderRadius: 14, marginTop: 14, borderWidth: 1, borderColor: "#FECACA" },
  logoutTxt: { color: "#DC2626", fontSize: 15, fontWeight: "900" },

  noteCard: { flexDirection: "row", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 14, padding: 13, marginBottom: 10, borderWidth: 1, borderColor: "#DBEAFE" },
  noteIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },

  modalBg: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#FFF", borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
});
