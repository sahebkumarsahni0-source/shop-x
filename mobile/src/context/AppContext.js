import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "../config/api";
import { INITIAL_PRODUCTS } from "../data/catalog";

const FALLBACK_BANNERS = [
  {
    id: 1,
    title: "Mega Sale",
    discount_text: "UP TO 70% OFF",
    subtitle: "Motihari 2-Day Express Delivery",
    bg_color_start: "#1565FF",
    bg_color_end: "#2563EB",
    button_text: "Shop Now",
    is_active: true,
  },
];

const FALLBACK_PRODUCTS = [
  {
    id: 1,
    title: "Nike Air Max 270 Running Shoes",
    mrp: 9999,
    selling_price: 4999,
    discount_percent: 50,
    sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
    colors: ["#111827", "#FFFFFF", "#2563EB", "#EF4444"],
    thumbnail_url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600",
    supports_foot_scanner: true,
    supports_cloth_tryon: false,
  },
  {
    id: 2,
    title: "Women's Embroidered Anarkali Dress",
    mrp: 1999,
    selling_price: 1000,
    discount_percent: 50,
    sizes: ["S", "M", "L", "XL", "XXL"],
    colors: ["#7F1D1D", "#1D4ED8", "#15803D", "#EC4899"],
    thumbnail_url: "https://images.unsplash.com/photo-1583391733956-6c78276477e2?w=600",
    supports_foot_scanner: false,
    supports_cloth_tryon: true,
  },
];

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [banners, setBanners] = useState(FALLBACK_BANNERS);
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notifications, setNotifications] = useState([
    { id: 1, title: "Welcome to ShopX Motihari!", body: "2-Day delivery across East Champaran with ₹0 SMS OTP inside app." },
  ]);
  const [companyUpi, setCompanyUpi] = useState("shopx@upi");
  const [lang, setLang] = useState("en");

  useEffect(() => {
    (async () => {
      try {
        const savedUser = await AsyncStorage.getItem("shopx_user");
        const savedToken = await AsyncStorage.getItem("shopx_token");
        if (savedUser && savedToken) {
          setUser(JSON.parse(savedUser));
          api.get("/auth/me/").then(({ data }) => {
            if (data?.user) {
              setUser(data.user);
              AsyncStorage.setItem("shopx_user", JSON.stringify(data.user));
            }
          }).catch(() => {});
        }
      } finally {
        setAuthReady(true);
      }
    })();

    api.get("/home/").then(({ data }) => {
      if (data?.banners?.length) setBanners(data.banners);
      const all = [...(data?.best_offers || []), ...(data?.trending || [])];
      if (all.length) setProducts(Object.values(Object.fromEntries(all.map((p) => [p.id, p]))));
    }).catch(() => {});
  }, []);

  const persistSession = async (data) => {
    if (data?.access) await AsyncStorage.setItem("shopx_token", data.access);
    if (data?.refresh) await AsyncStorage.setItem("shopx_refresh", data.refresh);
    if (data?.user) {
      await AsyncStorage.setItem("shopx_user", JSON.stringify(data.user));
      setUser(data.user);
    }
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
  };

  const addToCart = (product, selectedSize = "", selectedColor = "") => {
    setCart((prev) => [...prev, { product, selectedSize, selectedColor, quantity: 1 }]);
  };

  const pushLocalNote = (title, body) => {
    setNotifications((prev) => [{ id: Date.now(), title, body }, ...prev]);
  };

  const updateBannerLive = async (bannerId, updates) => {
    setBanners((prev) => prev.map((b) => (b.id === bannerId ? { ...b, ...updates } : b)));
    try { await api.patch(`/banners/${bannerId}/`, updates); } catch {}
  };

  return (
    <AppContext.Provider
      value={{
        user, authReady, login, sendPhoneOtp, verifyPhoneOtp, loginWithGoogle, logout, banners, products, setProducts,
        cart, setCart, addToCart, orders, setOrders,
        notifications, pushLocalNote, companyUpi, setCompanyUpi, lang, setLang, updateBannerLive,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
