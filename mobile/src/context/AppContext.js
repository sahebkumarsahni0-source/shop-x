import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "../config/api";
import { INITIAL_PRODUCTS } from "../data/catalog";

const FALLBACK_BANNERS = [
  {
    id: 1,
    title: "Big Billion Sale",
    discount_text: "UP TO 70% OFF",
    subtitle: "Motihari 2-Day Express Delivery",
    bg_color_start: "#1565FF",
    bg_color_end: "#1D4ED8",
    button_text: "Shop Now →",
    is_active: true,
  },
  {
    id: 2,
    title: "1-Hr Food Express",
    discount_text: "FRESH & HOT",
    subtitle: "Bijulpur & Mahanwa (9 AM – 8 PM)",
    bg_color_start: "#0F3D9E",
    bg_color_end: "#1565FF",
    button_text: "Order Now →",
    is_active: true,
  },
  {
    id: 3,
    title: "AI Trial Room",
    discount_text: "TRY BEFORE BUY",
    subtitle: "Virtual Cloth Try-On & Foot Size Scanner",
    bg_color_start: "#1E3A8A",
    bg_color_end: "#2563EB",
    button_text: "Try Now →",
    is_active: true,
  },
];

const DEFAULT_ADDRESS = {
  full_name: "Saheb Kumar Sahni",
  phone: "6302802976",
  line1: "Vill- Bijulpur, Post- Bankti",
  landmark: "Near Main Chowk",
  city: "Motihari",
  state: "Bihar",
  pincode: "845437",
};

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [banners, setBanners] = useState(FALLBACK_BANNERS);
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [cart, setCart] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [orders, setOrders] = useState([]);
  const [savedAddress, setSavedAddressState] = useState(DEFAULT_ADDRESS);
  const [notifications, setNotifications] = useState([
    {
      id: 1,
      title: "Welcome to ShopX Motihari!",
      body: "2-Day delivery across East Champaran & 1-Hr Food Express in Bijulpur/Mahanwa.",
      created_at: new Date().toISOString(),
    },
  ]);
  const [companyUpi, setCompanyUpi] = useState("shopx@upi");
  const [companyUpiName, setCompanyUpiName] = useState("ShopX Motihari");
  const [lang, setLang] = useState("en");

  const loadCatalog = async () => {
    try {
      const { data } = await api.get("/home/");
      if (data?.banners?.length) setBanners(data.banners);
      if (data?.company_upi_id) setCompanyUpi(data.company_upi_id);
      if (data?.company_upi_name) setCompanyUpiName(data.company_upi_name);

      const liveList = [
        ...(data?.all_products || []),
        ...(data?.best_offers || []),
        ...(data?.flash_deals || []),
        ...(data?.trending || []),
      ];
      if (liveList.length) {
        const mergedMap = {};
        INITIAL_PRODUCTS.forEach((p) => {
          mergedMap[`seed_${p.id}`] = p;
        });
        const liveByTitle = new Set(liveList.map((p) => (p.title || "").toLowerCase()));
        const uniqueLive = Object.values(Object.fromEntries(liveList.map((p) => [p.id, p])));
        const fallbackRest = INITIAL_PRODUCTS.filter((p) => !liveByTitle.has((p.title || "").toLowerCase()));
        setProducts([...uniqueLive, ...fallbackRest]);
      }
    } catch {
      // Keep full 67-product INITIAL_PRODUCTS catalog ready even during cold start
    }
  };

  const refreshOrders = async () => {
    try {
      const { data } = await api.get("/orders/");
      if (Array.isArray(data)) setOrders(data);
    } catch {}
  };

  const refreshNotifications = async () => {
    try {
      const { data } = await api.get("/notifications/");
      if (Array.isArray(data) && data.length) setNotifications(data);
    } catch {}
  };

  const refreshUser = async () => {
    try {
      const { data } = await api.get("/auth/me/");
      if (data?.user) {
        setUser(data.user);
        await AsyncStorage.setItem("shopx_user", JSON.stringify(data.user));
      }
    } catch {}
  };

  useEffect(() => {
    (async () => {
      try {
        const [savedUser, savedToken, savedWish, savedAddr, savedCart] = await Promise.all([
          AsyncStorage.getItem("shopx_user"),
          AsyncStorage.getItem("shopx_token"),
          AsyncStorage.getItem("shopx_wishlist"),
          AsyncStorage.getItem("shopx_address"),
          AsyncStorage.getItem("shopx_cart"),
        ]);
        if (savedWish) setWishlist(JSON.parse(savedWish));
        if (savedAddr) setSavedAddressState(JSON.parse(savedAddr));
        if (savedCart) setCart(JSON.parse(savedCart));
        if (savedUser && savedToken) {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          refreshUser();
          refreshOrders();
          refreshNotifications();
        }
      } finally {
        setAuthReady(true);
      }
    })();

    loadCatalog();
  }, []);

  const persistCart = (next) => {
    setCart(next);
    AsyncStorage.setItem("shopx_cart", JSON.stringify(next)).catch(() => {});
  };

  const setSavedAddress = (addr) => {
    setSavedAddressState(addr);
    AsyncStorage.setItem("shopx_address", JSON.stringify(addr)).catch(() => {});
  };

  const persistSession = async (data) => {
    if (data?.access) await AsyncStorage.setItem("shopx_token", data.access);
    if (data?.refresh) await AsyncStorage.setItem("shopx_refresh", data.refresh);
    if (data?.user) {
      await AsyncStorage.setItem("shopx_user", JSON.stringify(data.user));
      setUser(data.user);
      if (data.user.first_name || data.user.phone) {
        setSavedAddress({
          ...savedAddress,
          full_name: data.user.first_name || savedAddress.full_name,
          phone: data.user.phone || savedAddress.phone,
        });
      }
    }
    refreshOrders();
    refreshNotifications();
  };

  const login = async (identifier, password) => {
    const { data } = await api.post("/auth/login/", { identifier, password });
    await persistSession(data);
    return data.user;
  };

  const sendPhoneOtp = async (phone) => {
    const { data } = await api.post("/auth/send-otp/", { phone });
    return data;
  };

  const verifyPhoneOtp = async (phone, otp, role = "CUSTOMER") => {
    const { data } = await api.post("/auth/verify-otp/", { phone, otp, role });
    await persistSession(data);
    return data.user;
  };

  const loginWithGoogle = async (idToken) => {
    const { data } = await api.post("/auth/google/", { id_token: idToken });
    await persistSession(data);
    return data.user;
  };

  const logout = async () => {
    await AsyncStorage.multiRemove(["shopx_token", "shopx_refresh", "shopx_user"]);
    setUser(null);
    setOrders([]);
  };

  const addToCart = (product, selectedSize = "", selectedColor = "") => {
    const size = selectedSize || (product?.sizes?.[0] || "Std");
    const color = selectedColor || (product?.colors?.[0] || "Default");
    const idx = cart.findIndex(
      (i) => i.product.id === product.id && i.selectedSize === size && i.selectedColor === color
    );
    if (idx >= 0) {
      const next = cart.map((item, i) =>
        i === idx ? { ...item, quantity: item.quantity + 1 } : item
      );
      persistCart(next);
    } else {
      persistCart([...cart, { product, selectedSize: size, selectedColor: color, quantity: 1 }]);
    }
  };

  const updateCartQty = (index, delta) => {
    const next = cart
      .map((item, i) => (i === index ? { ...item, quantity: item.quantity + delta } : item))
      .filter((item) => item.quantity > 0);
    persistCart(next);
  };

  const updateCartItemSize = (productId, newSize) => {
    const next = cart.map((item) =>
      item.product.id === productId ? { ...item, selectedSize: newSize } : item
    );
    persistCart(next);
  };

  const removeFromCart = (index) => {
    persistCart(cart.filter((_, i) => i !== index));
  };

  const clearCart = () => persistCart([]);

  const toggleWishlist = (product) => {
    const exists = wishlist.some((p) => p.id === product.id);
    const next = exists ? wishlist.filter((p) => p.id !== product.id) : [product, ...wishlist];
    setWishlist(next);
    AsyncStorage.setItem("shopx_wishlist", JSON.stringify(next)).catch(() => {});
  };

  const isWishlisted = (productId) => wishlist.some((p) => p.id === productId);

  const cancelOrder = async (orderId, reason = "Cancelled by customer") => {
    try {
      const { data } = await api.post(`/orders/${orderId}/cancel/`, { reason });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data : o)));
      return data;
    } catch {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: "CANCELLED" } : o))
      );
      return null;
    }
  };

  const applyForSeller = async (payload) => {
    const { data } = await api.post("/seller/apply/", payload);
    if (data?.user) {
      setUser(data.user);
      await AsyncStorage.setItem("shopx_user", JSON.stringify(data.user));
    }
    return data;
  };

  const pushLocalNote = (title, body) => {
    setNotifications((prev) => [{ id: Date.now(), title, body, created_at: new Date().toISOString() }, ...prev]);
  };

  const updateBannerLive = async (bannerId, updates) => {
    setBanners((prev) => prev.map((b) => (b.id === bannerId ? { ...b, ...updates } : b)));
    try {
      await api.patch(`/banners/${bannerId}/`, updates);
    } catch {}
  };

  const [toast, setToast] = useState(null);
  const toastAnim = useRef(new Animated.Value(-120)).current;
  const toastTimer = useRef(null);

  const hideToast = () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    Animated.timing(toastAnim, { toValue: -140, duration: 220, useNativeDriver: true }).start(() => setToast(null));
  };

  const showToast = (opts) => {
    const payload = typeof opts === "string" ? { title: opts, type: "success" } : (opts || {});
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({
      type: payload.type || "success",
      title: payload.title || "ShopX",
      message: payload.message || "",
      image: payload.image || null,
      actionLabel: payload.actionLabel || null,
      onAction: payload.onAction || null,
    });
    Animated.spring(toastAnim, { toValue: 48, friction: 7, tension: 65, useNativeDriver: true }).start();
    toastTimer.current = setTimeout(hideToast, payload.duration || 3200);
  };

  const cartCount = cart.reduce((sum, i) => sum + (i.quantity || 1), 0);

  return (
    <AppContext.Provider
      value={{
        user, authReady, login, sendPhoneOtp, verifyPhoneOtp, loginWithGoogle, logout,
        refreshUser, applyForSeller, loadCatalog,
        banners, products, setProducts,
        cart, cartCount, setCart: persistCart, addToCart, updateCartQty, updateCartItemSize, removeFromCart, clearCart,
        wishlist, toggleWishlist, isWishlisted,
        orders, setOrders, refreshOrders, cancelOrder,
        savedAddress, setSavedAddress,
        notifications, refreshNotifications, pushLocalNote,
        companyUpi, setCompanyUpi, companyUpiName,
        lang, setLang, updateBannerLive,
        showToast, hideToast,
      }}
    >
      {children}
      {toast && (
        <Animated.View style={[toastStyles.wrap, { transform: [{ translateY: toastAnim }] }]}>
          <View style={[
            toastStyles.card,
            toast.type === "error" && { borderLeftColor: "#EF4444", backgroundColor: "#1E1B2E" },
            toast.type === "warning" && { borderLeftColor: "#F59E0B", backgroundColor: "#1E293B" },
            toast.type === "info" && { borderLeftColor: "#38BDF8", backgroundColor: "#0F172A" },
          ]}>
            {toast.image ? (
              <Image source={{ uri: toast.image }} style={toastStyles.thumb} resizeMode="cover" />
            ) : (
              <View style={[
                toastStyles.icoBox,
                toast.type === "error" ? { backgroundColor: "#EF4444" } : toast.type === "warning" ? { backgroundColor: "#F59E0B" } : { backgroundColor: "#16A34A" },
              ]}>
                <Ionicons
                  name={toast.type === "error" ? "alert-circle" : toast.type === "warning" ? "warning" : toast.type === "info" ? "notifications" : "checkmark-circle"}
                  size={20}
                  color="#FFF"
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={toastStyles.title} numberOfLines={1}>{toast.title}</Text>
              {!!toast.message && <Text style={toastStyles.msg} numberOfLines={2}>{toast.message}</Text>}
            </View>
            {toast.actionLabel && toast.onAction ? (
              <TouchableOpacity
                style={toastStyles.actBtn}
                onPress={() => {
                  const fn = toast.onAction;
                  hideToast();
                  fn();
                }}
              >
                <Text style={toastStyles.actTxt}>{toast.actionLabel}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={hideToast} style={{ padding: 4 }}>
                <Ionicons name="close" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      )}
    </AppContext.Provider>
  );
}

const toastStyles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    zIndex: 99999,
    elevation: 20,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "#0F172A",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#22C55E",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  thumb: { width: 42, height: 42, borderRadius: 10, backgroundColor: "#1E293B" },
  icoBox: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "800", letterSpacing: 0.2 },
  msg: { color: "#CBD5E1", fontSize: 11.5, marginTop: 2, lineHeight: 16 },
  actBtn: { backgroundColor: "#FACC15", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 },
  actTxt: { color: "#0F172A", fontSize: 11.5, fontWeight: "900" },
});

export const useApp = () => useContext(AppContext);
