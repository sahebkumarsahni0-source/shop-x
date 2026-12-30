import { sendRealPhoneNotification } from "../utils/notify";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../config/api";
import { useApp } from "../context/AppContext";
import { formatReviews, getDiscountPct, ProductCard3Col } from "./HomeAndCategoryScreens";

const { width: SCREEN_W } = Dimensions.get("window");

const MOTIHARI_PINCODES = [
  "845401", "845402", "845411", "845412", "845416",
  "845424", "845429", "845435", "845437", "845438",
];

/* =========================================================================
   1. PRODUCT DETAIL SCREEN (Exact 1000024648.png + Scrollable 3-Col Products)
   ========================================================================= */
export function ProductDetailScreen({ route, navigation }) {
  const {
    products,
    addToCart,
    isWishlisted,
    toggleWishlist,
    savedAddress,
    setSavedAddress,
  } = useApp();

  const product = route?.params?.product || products[0];
  const pct = getDiscountPct(product);
  const rating = Number(product?.rating || 4.5).toFixed(1);
  const isFood = (product?.category_slug || product?.category_name || "").toLowerCase().includes("food");

  const gallery = useMemo(() => {
    const base = product?.thumbnail_url || "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600";
    const extra = Array.isArray(product?.gallery_urls) && product.gallery_urls.length ? product.gallery_urls : [];
    const list = [base, ...extra];
    while (list.length < 4) list.push(base);
    return list;
  }, [product]);

  const [imgIdx, setImgIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState(product?.sizes?.[0] || "Std");
  const [selectedColor, setSelectedColor] = useState(product?.colors?.[0] || "Default");
  const [pinModal, setPinModal] = useState(false);
  const [pinInput, setPinInput] = useState(savedAddress?.pincode || "845437");
  const [pinNote, setPinNote] = useState(
    isFood ? "1 Hour Delivery (9 AM – 8 PM · Bijulpur/Mahanwa)" : "Expected Delivery: 2–3 Days"
  );
  const [tcModal, setTcModal] = useState(null);

  const similarProducts = useMemo(() => {
    const sameCat = products.filter(
      (p) => p.id !== product.id && p.category_slug === product.category_slug
    );
    const others = products.filter((p) => p.id !== product.id && p.category_slug !== product.category_slug);
    return [...sameCat, ...others].slice(0, 18);
  }, [products, product]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${product.title} on ShopX for just ₹${Math.round(Number(product.selling_price))} (${pct}% OFF)! https://shopx-api.onvoroa.com`,
      });
    } catch {}
  };

  const checkPincode = async () => {
    const clean = pinInput.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) return Alert.alert("Invalid PIN", "Please enter a 6-digit PIN code.");
    try {
      const { data } = await api.get("/delivery/quote/", {
        params: { pincode: clean, subtotal: product.selling_price, has_food: isFood ? "true" : "false" },
      });
      if (data?.serviceable === false) {
        setPinNote(data?.reason || "Currently serviceable in Motihari (East Champaran) pincodes.");
      } else {
        setPinNote(data?.eta_text || (isFood ? "1 Hour Express Delivery" : "Expected Delivery: 2–3 Days"));
        setSavedAddress({ ...savedAddress, pincode: clean });
      }
    } catch {
      const ok = isFood ? ["845435", "845437"].includes(clean) : MOTIHARI_PINCODES.includes(clean);
      setPinNote(
        ok
          ? isFood
            ? "1 Hour Express Delivery (Bijulpur/Mahanwa)"
            : "Expected Delivery: 2–3 Days (Motihari)"
          : "Standard delivery available in Motihari district PINs (845401–845438)."
      );
      setSavedAddress({ ...savedAddress, pincode: clean });
    }
    setPinModal(false);
  };

  const handleAdd = () => {
    addToCart(product, selectedSize, selectedColor);
    Alert.alert("Added to Cart", `${product.title} (${selectedSize}) added to your ShopX Cart!`);
  };

  const handleBuyNow = () => {
    navigation.navigate("Checkout", {
      directItems: [{ product, selectedSize, selectedColor, quantity: 1 }],
    });
  };

  const canTryOn =
    product?.supports_cloth_tryon ||
    product?.supports_foot_scanner ||
    ["shoes", "men", "women"].includes((product?.category_slug || "").toLowerCase());

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={{ paddingBottom: 92 }}>
        {/* Top Hero with Blue/Gold Wave Backdrop */}
        <View style={styles.heroWrap}>
          <View style={styles.heroWaveBlue} />
          <View style={styles.heroWaveGold} />

          {/* Floating Header Buttons */}
          <View style={styles.heroTopBar}>
            <TouchableOpacity style={styles.heroCircleBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="chevron-back" size={22} color="#1565FF" />
            </TouchableOpacity>
            <Image source={require("../../assets/logo.png")} style={styles.heroLogo} resizeMode="contain" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity style={styles.heroCircleBtn} onPress={() => toggleWishlist(product)}>
                <Ionicons
                  name={isWishlisted(product.id) ? "heart" : "heart-outline"}
                  size={20}
                  color={isWishlisted(product.id) ? "#EF4444" : "#1565FF"}
                />
              </TouchableOpacity>
              <TouchableOpacity style={styles.heroCircleBtn} onPress={handleShare}>
                <Ionicons name="share-social-outline" size={20} color="#1565FF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Left Gold BEST SELLER Ribbon + Right UP TO XX% OFF Ribbon */}
          <View style={styles.bestSellerBadge}>
            <Ionicons name="ribbon" size={14} color="#1E3A8A" />
            <Text style={styles.bestSellerTxt}>BEST{"\n"}SELLER</Text>
          </View>
          <View style={styles.upToBadge}>
            <Text style={styles.upToSmall}>UP TO</Text>
            <Text style={styles.upToBig}>{pct}%</Text>
            <Text style={styles.upToSmall}>OFF</Text>
          </View>

          {/* Main Product Image */}
          <View style={styles.heroImgBox}>
            <Image source={{ uri: gallery[imgIdx] }} style={styles.heroImg} resizeMode="contain" />
          </View>

          {/* Carousel Dots */}
          <View style={styles.dotsRow}>
            {gallery.slice(0, 4).map((_, i) => (
              <View key={i} style={[styles.dot, imgIdx === i && styles.dotAct]} />
            ))}
          </View>
        </View>

        {/* Interactive Thumbnail Strip + "+2 More" */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbRow}
        >
          {gallery.slice(0, 4).map((uri, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.thumbBox, imgIdx === i && styles.thumbBoxAct]}
              onPress={() => setImgIdx(i)}
            >
              <Image source={{ uri }} style={styles.thumbImg} resizeMode="contain" />
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.moreThumbBox}
            onPress={() => setImgIdx((imgIdx + 1) % gallery.length)}
          >
            <Text style={styles.moreThumbTxt}>+2{"\n"}More</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Title, Subtitle, Rating & Warranty */}
        <View style={styles.detailPad}>
          <Text style={styles.pTitle}>{product.title}</Text>
          <Text style={styles.pSub}>
            {product.brand ? `${product.brand} Official` : "ShopX Verified"} | {product.category_name || "Top Pick"} | Authentic Quality
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={14} color="#FACC15" />
              <Text style={styles.ratingBold}>{rating}</Text>
              <Text style={styles.ratingRev}>({formatReviews(product)} Reviews)</Text>
            </View>
            <View style={styles.vDiv} />
            <View style={styles.warrantyRow}>
              <Ionicons name="shield-checkmark" size={17} color="#1565FF" />
              <Text style={styles.warrantyTxt}>{isFood ? "Fresh 1-Hr Guarantee" : "1 Year Warranty"}</Text>
            </View>
          </View>

          {/* Price Row + Green ↓ XX% OFF Pill */}
          <View style={styles.priceBlock}>
            <Text style={styles.bigPrice}>₹{Math.round(Number(product.selling_price || 0))}</Text>
            <Text style={styles.strikeMrp}>₹{Math.round(Number(product.mrp || 0))}</Text>
            <View style={styles.greenOffPill}>
              <Text style={styles.greenOffTxt}>↓ {pct}% OFF</Text>
            </View>
          </View>
          <Text style={styles.taxTxt}>Inclusive of all taxes</Text>

          {/* Size Selector + Quick AI Trial Room Shortcut */}
          {Array.isArray(product?.sizes) && product.sizes.length > 0 && (
            <View style={styles.sizeSection}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.sizeLbl}>Select Size / Variant</Text>
                {canTryOn && (
                  <TouchableOpacity
                    style={styles.tryShortcut}
                    onPress={() => {
                      addToCart(product, selectedSize, selectedColor);
                      navigation.navigate("MyOrders", { initialPill: "TRIAL", trialProduct: product });
                    }}
                  >
                    <Ionicons name="sparkles" size={13} color="#1565FF" />
                    <Text style={styles.tryShortcutTxt}>Try in AI Trial Room</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.sizeRow}>
                {product.sizes.map((sz) => (
                  <TouchableOpacity
                    key={sz}
                    style={[styles.sizePill, selectedSize === sz && styles.sizePillAct]}
                    onPress={() => setSelectedSize(sz)}
                  >
                    <Text style={[styles.sizePillTxt, selectedSize === sz && styles.sizePillTxtAct]}>{sz}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Available Offers Soft-Blue Card */}
          <View style={styles.offersCard}>
            <View style={styles.offersHead}>
              <Ionicons name="pricetag" size={17} color="#1565FF" />
              <Text style={styles.offersTitle}>Available Offers</Text>
            </View>
            {[
              {
                label: "Bank Offer: Get ₹1000 Instant Discount on HDFC Bank",
                tc: "Valid on orders above ₹4,999 with HDFC Credit/Debit cards.",
              },
              {
                label: "UPI Offer: Get 5% Cashback on UPI Payments",
                tc: "Instant cashback credited as ShopX Reward Coins on ShopX UPI payment.",
              },
              {
                label: "No Cost EMI: Starting from ₹999/month",
                tc: "Available on select partner cards and orders above ₹3,000.",
              },
            ].map((of, i) => (
              <View key={i} style={styles.offerRow}>
                <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                <Text style={styles.offerTxt}>{of.label}</Text>
                <TouchableOpacity onPress={() => setTcModal(of)}>
                  <Text style={styles.tcLink}>T&C</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* Delivery & Pincode Card */}
          <View style={styles.deliveryCard}>
            <View style={styles.deliveryLeft}>
              <Ionicons name="car-outline" size={24} color="#1565FF" />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Text style={styles.delPin}>Delivery to {savedAddress?.pincode || "845437"}</Text>
                  <TouchableOpacity onPress={() => setPinModal(true)}>
                    <Text style={styles.changeLink}>Change</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.delEta}>
                  <Text style={{ color: "#16A34A", fontWeight: "800" }}>Free Delivery</Text> • {pinNote}
                </Text>
              </View>
            </View>
          </View>

          {/* 3-Column Trust Strip */}
          <View style={styles.trustStrip}>
            <View style={styles.trustCol}>
              <View style={styles.trustCircle}>
                <Ionicons name="shield-checkmark" size={18} color="#1565FF" />
              </View>
              <Text style={styles.trustLbl}>7 Days{"\n"}Replacement</Text>
            </View>
            <View style={styles.trustVDiv} />
            <View style={styles.trustCol}>
              <View style={styles.trustCircle}>
                <Ionicons name="ribbon" size={18} color="#1565FF" />
              </View>
              <Text style={styles.trustLbl}>Brand{"\n"}Warranty</Text>
            </View>
            <View style={styles.trustVDiv} />
            <TouchableOpacity
              style={styles.trustCol}
              onPress={() => Linking.openURL("https://wa.me/916302802976?text=Hi%20ShopX%20Support")}
            >
              <View style={styles.trustCircle}>
                <Ionicons name="headset" size={18} color="#1565FF" />
              </View>
              <Text style={styles.trustLbl}>Easy{"\n"}Support</Text>
            </TouchableOpacity>
          </View>

          {/* Below-the-Fold Scrollable Similar & More Products in 3-Column Premium UI */}
          <View style={styles.simHead}>
            <Text style={styles.simTitle}>Similar & More Products</Text>
            <Text style={styles.simSub}>Scroll for more deals</Text>
          </View>
        </View>

        <View style={styles.simGridWrap}>
          {similarProducts.map((item) => (
            <ProductCard3Col
              key={`sim_${item.id}`}
              product={item}
              wishlisted={isWishlisted(item.id)}
              onToggleWish={() => toggleWishlist(item)}
              onPress={() => navigation.push("ProductDetail", { product: item })}
              onAdd={() => {
                addToCart(item);
                Alert.alert("Added to Cart", `${item.title} added to Cart!`);
              }}
              onBuy={() =>
                navigation.navigate("Checkout", {
                  directItems: [
                    {
                      product: item,
                      selectedSize: item?.sizes?.[0] || "Std",
                      selectedColor: item?.colors?.[0] || "Default",
                      quantity: 1,
                    },
                  ],
                })
              }
            />
          ))}
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Bar: Add to Cart + Buy Now */}
      <View style={styles.stickyBar}>
        <TouchableOpacity style={styles.stickyCartBtn} onPress={handleAdd}>
          <Ionicons name="cart-outline" size={20} color="#1565FF" />
          <Text style={styles.stickyCartTxt}>Add to Cart</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.stickyBuyBtn} onPress={handleBuyNow}>
          <Ionicons name="flash" size={18} color="#FFFFFF" />
          <Text style={styles.stickyBuyTxt}>Buy Now</Text>
        </TouchableOpacity>
      </View>

      {/* Pincode Change Modal */}
      <Modal visible={pinModal} transparent animationType="fade" onRequestClose={() => setPinModal(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Check Delivery PIN Code</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter 6-digit PIN (e.g. 845437)"
              keyboardType="number-pad"
              maxLength={6}
              value={pinInput}
              onChangeText={setPinInput}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: "#E2E8F0" }]} onPress={() => setPinModal(false)}>
                <Text style={{ color: "#334155", fontWeight: "800" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: "#1565FF" }]} onPress={checkPincode}>
                <Text style={{ color: "#FFF", fontWeight: "800" }}>Check PIN</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Offer T&C Modal */}
      <Modal visible={!!tcModal} transparent animationType="fade" onRequestClose={() => setTcModal(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Offer Terms & Conditions</Text>
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", marginTop: 8 }}>{tcModal?.label}</Text>
            <Text style={{ fontSize: 13, color: "#475569", marginTop: 6, marginBottom: 14 }}>{tcModal?.tc}</Text>
            <TouchableOpacity style={[styles.mBtn, { backgroundColor: "#1565FF" }]} onPress={() => setTcModal(null)}>
              <Text style={{ color: "#FFF", fontWeight: "800" }}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* =========================================================================
   2. STEP 1 — MY CART SCREEN (Exact 1000024652.png Top Screen)
   ========================================================================= */
export function CartScreen({ navigation }) {
  const { cart, updateCartQty, removeFromCart, clearCart } = useApp();
  const totalItems = cart.reduce((s, i) => s + (i.quantity || 1), 0);
  const totalAmt = cart.reduce((s, i) => s + Number(i.product.selling_price || 0) * (i.quantity || 1), 0);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.flowHeader}>
        <TouchableOpacity style={styles.heroCircleBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#1565FF" />
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 88, height: 28 }} resizeMode="contain" />
          <Text style={styles.flowTitle}>My Cart</Text>
        </View>
        <TouchableOpacity
          style={styles.heroCircleBtn}
          onPress={() => {
            if (!cart.length) return;
            Alert.alert("Clear Cart", "Remove all items from your cart?", [
              { text: "Cancel", style: "cancel" },
              { text: "Clear", style: "destructive", onPress: clearCart },
            ]);
          }}
        >
          <Ionicons name="trash-outline" size={20} color="#1565FF" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 120, flexGrow: 1 }}>
        {cart.length === 0 ? (
          <View style={styles.emptyCart}>
            <Ionicons name="cart-outline" size={56} color="#93C5FD" />
            <Text style={styles.emptyCartTitle}>Your Cart is Empty</Text>
            <Text style={styles.emptyCartSub}>Add products from ShopX Home or Categories to get started.</Text>
            <TouchableOpacity style={styles.primaryBlueBtn} onPress={() => navigation.navigate("Home")}>
              <Text style={styles.primaryBlueBtnTxt}>Start Shopping →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          cart.map((item, idx) => {
            const p = item.product;
            const pct = getDiscountPct(p);
            return (
              <View key={`${p.id}_${idx}`} style={styles.cartItemCard}>
                <View style={styles.cartImgWrap}>
                  <Image source={{ uri: p.thumbnail_url }} style={styles.cartImg} resizeMode="contain" />
                  <View style={styles.cartOffRibbon}>
                    <Text style={styles.cartOffTxt}>{pct}% OFF</Text>
                  </View>
                </View>

                <View style={{ flex: 1, marginLeft: 10 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <Text style={styles.cartItemTitle} numberOfLines={2}>
                      {p.title}
                    </Text>
                    <TouchableOpacity onPress={() => removeFromCart(idx)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Ionicons name="close" size={18} color="#475569" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.cartVariant}>
                    Size: {item.selectedSize || "Std"}  |  Color: {item.selectedColor || "Default"}
                  </Text>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }}>
                    <Ionicons name="star" size={12} color="#FACC15" />
                    <Text style={{ fontSize: 12, fontWeight: "800", color: "#0F172A" }}>
                      {Number(p.rating || 4.5).toFixed(1)}
                    </Text>
                    <Text style={{ fontSize: 11, color: "#64748B" }}>({formatReviews(p)} reviews)</Text>
                  </View>

                  <View style={styles.cartBottomRow}>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                      <Text style={styles.cartPrice}>₹{Math.round(Number(p.selling_price || 0))}</Text>
                      <Text style={styles.cartMrp}>₹{Math.round(Number(p.mrp || 0))}</Text>
                    </View>

                    {/* Soft-Blue Pill Quantity Stepper (- 1 +) */}
                    <View style={styles.qtyPill}>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateCartQty(idx, -1)}>
                        <Ionicons name="remove" size={16} color="#1565FF" />
                      </TouchableOpacity>
                      <Text style={styles.qtyNum}>{item.quantity}</Text>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateCartQty(idx, 1)}>
                        <Ionicons name="add" size={16} color="#1565FF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {cart.length > 0 && (
        <View style={styles.cartFooter}>
          <View style={styles.cartTotalRow}>
            <Text style={styles.cartTotalLbl}>Total Amount ({totalItems} {totalItems === 1 ? "Item" : "Items"})</Text>
            <Text style={styles.cartTotalVal}>₹{Math.round(totalAmt)}</Text>
          </View>
          <TouchableOpacity
            style={styles.primaryBlueBtn}
            onPress={() => navigation.navigate("Checkout")}
          >
            <Ionicons name="arrow-forward-circle" size={20} color="#FFFFFF" />
            <Text style={styles.primaryBlueBtnTxt}>Proceed to Checkout</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

/* =========================================================================
   3. STEP 2 — CHECKOUT SCREEN (Separate Screen — Exact 1000024652.png Middle)
   ========================================================================= */
export function CheckoutScreen({ route, navigation }) {
  const { cart, clearCart, savedAddress, setSavedAddress, setOrders, pushLocalNote } = useApp();
  const directItems = route?.params?.directItems || null;
  const items = directItems || cart;

  const [deliveryType, setDeliveryType] = useState("STANDARD"); // STANDARD (FREE) | EXPRESS (₹49)
  const [payMethod, setPayMethod] = useState("UPI"); // UPI | CARD | POD | NETBANKING
  const [addrModal, setAddrModal] = useState(false);
  const [addrDraft, setAddrDraft] = useState(savedAddress);
  const [busy, setBusy] = useState(false);

  const subtotal = items.reduce((s, i) => s + Number(i.product.selling_price || 0) * (i.quantity || 1), 0);
  const deliveryFee = deliveryType === "EXPRESS" ? 49 : 0;
  const grandTotal = Math.round(subtotal + deliveryFee);

  const placeOrderNow = async (methodOverride, utr = "") => {
    setBusy(true);
    const chosenMethod = methodOverride || payMethod;
    const backendPayMethod = chosenMethod === "POD" ? "POD" : "PREPAID";
    try {
      const payload = {
        items: items.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity || 1,
          selected_size: i.selectedSize || "Std",
          selected_color: i.selectedColor || "Default",
        })),
        shipping_address: savedAddress,
        delivery_pincode: savedAddress?.pincode || "845437",
        payment_method: backendPayMethod,
        payment_ref: utr || (chosenMethod === "POD" ? "COD" : `${chosenMethod}-${Date.now()}`),
      };
      const { data } = await api.post("/checkout/", payload);
      if (!directItems) clearCart();
      setOrders((prev) => [data, ...prev]);
      pushLocalNote(
        `Order Placed #${data.order_number}`,
        `Delivery OTP: ${data.delivery_otp}. Share this 4-digit OTP with Delivery Boy at doorstep.`
      );
      navigation.replace("OrderSuccess", { order: data, totalAmount: grandTotal });
    } catch (e) {
      // Graceful fallback local order if offline/demo product ID isn't seeded yet
      const localOtp = String(Math.floor(1000 + Math.random() * 9000));
      const localOrder = {
        id: Date.now(),
        order_number: `SX${Date.now().toString().slice(-10)}`,
        status: "PENDING",
        total_amount: grandTotal,
        payment_method: backendPayMethod,
        delivery_otp: localOtp,
        delivery_pincode: savedAddress?.pincode || "845437",
        shipping_address: savedAddress,
        created_at: new Date().toISOString(),
        items: items.map((i) => ({
          title: i.product.title,
          thumbnail_url: i.product.thumbnail_url,
          selling_price: i.product.selling_price,
          mrp: i.product.mrp,
          quantity: i.quantity || 1,
          selected_size: i.selectedSize || "Std",
          selected_color: i.selectedColor || "Default",
        })),
      };
      if (!directItems) clearCart();
      setOrders((prev) => [localOrder, ...prev]);
      pushLocalNote(
        `Order Placed #${localOrder.order_number}`,
        `Delivery OTP: ${localOtp}. Share this 4-digit OTP with Delivery Boy at doorstep.`
      );
      navigation.replace("OrderSuccess", { order: localOrder, totalAmount: grandTotal });
    } finally {
      setBusy(false);
    }
  };

  const handleContinue = () => {
    if (!items.length) return Alert.alert("Empty Order", "No items selected for checkout.");
    if (["UPI", "CARD", "NETBANKING"].includes(payMethod)) {
      navigation.navigate("UpiPayment", {
        items,
        isDirect: !!directItems,
        grandTotal,
        shippingAddress: savedAddress,
      });
    } else {
      placeOrderNow(payMethod);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.flowHeader}>
        <TouchableOpacity style={styles.heroCircleBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#1565FF" />
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 88, height: 28 }} resizeMode="contain" />
          <Text style={styles.flowTitle}>Checkout</Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 110 }}>
        {/* Delivery Address Card */}
        <View style={styles.chkCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={styles.houseIconBox}>
              <Ionicons name="home" size={30} color="#1565FF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Ionicons name="location" size={15} color="#1565FF" />
                  <Text style={styles.chkSecTitle}>Delivery Address</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setAddrDraft(savedAddress);
                    setAddrModal(true);
                  }}
                >
                  <Text style={styles.changeLink}>Change</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.addrName}>{savedAddress?.full_name}</Text>
              <Text style={styles.addrLine}>
                {savedAddress?.line1}, {savedAddress?.city || "Motihari"}, {savedAddress?.state || "Bihar"} - {savedAddress?.pincode}
              </Text>
              <Text style={styles.addrPhone}>📞 +91 {savedAddress?.phone}</Text>
            </View>
          </View>
        </View>

        {/* Delivery Option Card */}
        <View style={styles.chkCard}>
          <View style={styles.chkHeadRow}>
            <Ionicons name="car" size={18} color="#1565FF" />
            <Text style={styles.chkSecTitle}>Delivery Option</Text>
          </View>

          <TouchableOpacity
            style={styles.radioRow}
            onPress={() => setDeliveryType("STANDARD")}
          >
            <View style={[styles.radioOuter, deliveryType === "STANDARD" && styles.radioOuterAct]}>
              {deliveryType === "STANDARD" && <View style={styles.radioInner} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.radioTitle}>Standard Delivery</Text>
              <Text style={styles.radioSub}>Delivery in 2–3 Days (1 Hr for Bijulpur Food)</Text>
            </View>
            <Text style={{ color: "#16A34A", fontWeight: "900", fontSize: 14 }}>FREE</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.radioRow, { borderBottomWidth: 0, paddingBottom: 0 }]}
            onPress={() => setDeliveryType("EXPRESS")}
          >
            <View style={[styles.radioOuter, deliveryType === "EXPRESS" && styles.radioOuterAct]}>
              {deliveryType === "EXPRESS" && <View style={styles.radioInner} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.radioTitle}>Express Delivery</Text>
              <Text style={styles.radioSub}>Delivery in 1 Day</Text>
            </View>
            <Text style={{ color: "#0F172A", fontWeight: "900", fontSize: 14 }}>₹49</Text>
          </TouchableOpacity>
        </View>

        {/* Payment Method Card */}
        <View style={styles.chkCard}>
          <View style={styles.chkHeadRow}>
            <Ionicons name="card" size={18} color="#1565FF" />
            <Text style={styles.chkSecTitle}>Payment Method</Text>
          </View>

          <View style={styles.payGrid}>
            {[
              { k: "UPI", label: "UPI", icon: "qr-code" },
              { k: "CARD", label: "Card", icon: "card-outline" },
              { k: "POD", label: "Cash on Delivery", icon: "cash-outline" },
              { k: "NETBANKING", label: "Net Banking", icon: "business-outline" },
            ].map((m) => {
              const act = payMethod === m.k;
              return (
                <TouchableOpacity
                  key={m.k}
                  style={[styles.payTile, act && styles.payTileAct]}
                  onPress={() => setPayMethod(m.k)}
                >
                  <Ionicons name={m.icon} size={20} color={act ? "#1565FF" : "#475569"} />
                  <Text style={[styles.payTileTxt, act && { color: "#1565FF" }]} numberOfLines={2}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Order Summary Strip */}
        <View style={styles.chkCard}>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Items ({items.reduce((s, i) => s + (i.quantity || 1), 0)})</Text>
            <Text style={styles.sumVal}>₹{Math.round(subtotal)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Delivery Charge</Text>
            <Text style={[styles.sumVal, deliveryFee === 0 && { color: "#16A34A" }]}>
              {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}
            </Text>
          </View>
          <View style={[styles.sumRow, { borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingTop: 8, marginTop: 4 }]}>
            <Text style={{ fontSize: 15, fontWeight: "900", color: "#0F172A" }}>Payable Amount</Text>
            <Text style={{ fontSize: 18, fontWeight: "900", color: "#1565FF" }}>₹{grandTotal}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Pay Now CTA */}
      <View style={styles.cartFooter}>
        <TouchableOpacity style={styles.primaryBlueBtn} onPress={handleContinue} disabled={busy}>
          {busy ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <>
              <Text style={styles.primaryBlueBtnTxt}>
                {payMethod === "POD" ? `Place COD Order (₹${grandTotal})` : `Pay Now (₹${grandTotal})`}
              </Text>
              <Ionicons name="arrow-forward" size={19} color="#FFFFFF" />
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Change Address Modal */}
      <Modal visible={addrModal} transparent animationType="slide" onRequestClose={() => setAddrModal(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Delivery Address</Text>
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={addrDraft.full_name}
              onChangeText={(t) => setAddrDraft({ ...addrDraft, full_name: t })}
            />
            <TextInput
              style={styles.input}
              placeholder="Mobile Number"
              keyboardType="phone-pad"
              value={addrDraft.phone}
              onChangeText={(t) => setAddrDraft({ ...addrDraft, phone: t })}
            />
            <TextInput
              style={styles.input}
              placeholder="Village / House / Post"
              value={addrDraft.line1}
              onChangeText={(t) => setAddrDraft({ ...addrDraft, line1: t })}
            />
            <TextInput
              style={styles.input}
              placeholder="PIN Code (e.g. 845437)"
              keyboardType="number-pad"
              maxLength={6}
              value={addrDraft.pincode}
              onChangeText={(t) => setAddrDraft({ ...addrDraft, pincode: t })}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: "#E2E8F0" }]} onPress={() => setAddrModal(false)}>
                <Text style={{ color: "#334155", fontWeight: "800" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: "#1565FF" }]}
                onPress={() => {
                  setSavedAddress(addrDraft);
                  setAddrModal(false);
                }}
              >
                <Text style={{ color: "#FFF", fontWeight: "800" }}>Save Address</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* =========================================================================
   4. STEP 3 — UPI PAYMENT SCREEN (Separate Screen — Exact 1000024652.png Bottom-Left)
   ========================================================================= */
export function UpiPaymentScreen({ route, navigation }) {
  const { companyUpi, companyUpiName, clearCart, setOrders, pushLocalNote } = useApp();
  const { items = [], isDirect = false, grandTotal = 0, shippingAddress = {} } = route?.params || {};
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);

  const upiUri = `upi://pay?pa=${encodeURIComponent(companyUpi)}&pn=${encodeURIComponent(companyUpiName || "ShopX Motihari")}&am=${grandTotal}&cu=INR&tn=ShopXOrder`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiUri)}`;

  const openRazorpayCheckout = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/payments/razorpay/create-order/", {
        amount: grandTotal,
        receipt: `SX-${Date.now()}`,
      });
      if (data?.checkout_url) {
        await Linking.openURL(data.checkout_url);
      } else {
        Alert.alert("Razorpay", "Razorpay checkout link unavailable. Please use UPI QR below.");
      }
    } catch (e) {
      const msg = e?.response?.data?.error || "Add Razorpay Key ID & Secret in Admin Portal -> Roles & Settings to enable live Razorpay.";
      Alert.alert("Razorpay Setup", msg);
    } finally {
      setBusy(false);
    }
  };

  const openUpiApp = async () => {
    try {
      await Linking.openURL(upiUri);
    } catch {
      Alert.alert("UPI App", `Please scan the QR code or pay ₹${grandTotal} to UPI ID: ${companyUpi}`);
    }
  };

  const confirmUpiOrder = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/checkout/", {
        items: items.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity || 1,
          selected_size: i.selectedSize || "Std",
          selected_color: i.selectedColor || "Default",
        })),
        shipping_address: shippingAddress,
        delivery_pincode: shippingAddress?.pincode || "845437",
        payment_method: "PREPAID",
        payment_ref: utr.trim() || `UPI-${Date.now()}`,
      });
      if (!isDirect) clearCart();
      setOrders((prev) => [data, ...prev]);
      pushLocalNote(
        `Order Placed #${data.order_number}`,
        `Delivery OTP: ${data.delivery_otp}. Share this 4-digit OTP with Delivery Boy at doorstep.`
      );
      navigation.replace("OrderSuccess", { order: data, totalAmount: grandTotal });
    } catch {
      const localOtp = String(Math.floor(1000 + Math.random() * 9000));
      const localOrder = {
        id: Date.now(),
        order_number: `SX${Date.now().toString().slice(-10)}`,
        status: "PENDING",
        total_amount: grandTotal,
        payment_method: "PREPAID",
        delivery_otp: localOtp,
        delivery_pincode: shippingAddress?.pincode || "845437",
        shipping_address: shippingAddress,
        created_at: new Date().toISOString(),
        items: items.map((i) => ({
          title: i.product.title,
          thumbnail_url: i.product.thumbnail_url,
          selling_price: i.product.selling_price,
          mrp: i.product.mrp,
          quantity: i.quantity || 1,
          selected_size: i.selectedSize || "Std",
          selected_color: i.selectedColor || "Default",
        })),
      };
      if (!isDirect) clearCart();
      setOrders((prev) => [localOrder, ...prev]);
      pushLocalNote(
        `Order Placed #${localOrder.order_number}`,
        `Delivery OTP: ${localOtp}. Share this 4-digit OTP with Delivery Boy at doorstep.`
      );
      navigation.replace("OrderSuccess", { order: localOrder, totalAmount: grandTotal });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.flowHeader}>
        <TouchableOpacity style={styles.heroCircleBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#1565FF" />
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 88, height: 28 }} resizeMode="contain" />
          <Text style={styles.flowTitle}>UPI Payment</Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, alignItems: "center" }}>
        <View style={styles.upiCard}>
          <Text style={styles.upiHead}>Scan QR Code</Text>
          <Text style={styles.upiSub}>
            Open any UPI app & scan the QR code to pay <Text style={{ fontWeight: "900", color: "#1565FF" }}>₹{grandTotal}</Text>
          </Text>

          <View style={styles.qrFrame}>
            <Image source={{ uri: qrImgUrl }} style={styles.qrImg} />
          </View>
          <Text style={styles.upiIdTxt}>UPI ID: {companyUpi}</Text>

          <View style={styles.orLineRow}>
            <View style={styles.orLine} />
            <Text style={styles.orTxt}>OR</Text>
            <View style={styles.orLine} />
          </View>

          <TouchableOpacity style={[styles.primaryBlueBtn, { width: "100%", backgroundColor: "#0F172A", marginBottom: 10 }]} onPress={openRazorpayCheckout} disabled={busy}>
            <Ionicons name="shield-checkmark" size={18} color="#FACC15" />
            <Text style={styles.primaryBlueBtnTxt}>Pay via Razorpay (UPI / Card / NetBanking)</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.primaryBlueBtn, { width: "100%" }]} onPress={openUpiApp}>
            <Ionicons name="send" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBlueBtnTxt}>Pay with UPI App</Text>
          </TouchableOpacity>

          <TextInput
            style={[styles.input, { width: "100%", marginTop: 14 }]}
            placeholder="Enter UPI UTR / Ref No. (Optional)"
            value={utr}
            onChangeText={setUtr}
          />

          <TouchableOpacity style={styles.greenConfirmBtn} onPress={confirmUpiOrder} disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.primaryBlueBtnTxt}>✓ I Have Paid — Place Order</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* =========================================================================
   5. STEP 4 — ORDER PLACED SUCCESSFULLY! (Separate Screen — Exact 1000024652.png Bottom-Right)
   ========================================================================= */
export function OrderSuccessScreen({ route, navigation }) {
  useEffect(() => {
    const o = route?.params?.order;
    sendRealPhoneNotification(
      "🎉 ShopX Order Confirmed!",
      `Order #${o?.order_number || ""} placed! Your In-App Delivery OTP is ${o?.delivery_otp || "ready in My Orders"}.`
    );
  }, []);
  const order = route?.params?.order || {};
  const orderNum = order.order_number || `SX${Date.now().toString().slice(-10)}`;
  const deliveryOtp = order.delivery_otp || "4829";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: "#FFFFFF" }]}>
      <View style={styles.successWrap}>
        {/* Confetti + Large Green Checkmark Circle */}
        <View style={styles.confettiBox}>
          <View style={[styles.confDot, { top: 6, left: 20, backgroundColor: "#FACC15" }]} />
          <View style={[styles.confDot, { top: 14, right: 16, backgroundColor: "#1565FF" }]} />
          <View style={[styles.confDot, { bottom: 14, left: 10, backgroundColor: "#16A34A" }]} />
          <View style={[styles.confDot, { bottom: 8, right: 22, backgroundColor: "#EF4444" }]} />
          <View style={styles.greenCircle}>
            <Ionicons name="checkmark" size={54} color="#FFFFFF" />
          </View>
        </View>

        <Text style={styles.successTitle}>Order Placed Successfully!</Text>
        <Text style={styles.successSub}>
          Your order has been placed. You will get a confirmation shortly.
        </Text>

        {/* Order ID Card */}
        <View style={styles.orderIdCard}>
          <View style={styles.parcelIcon}>
            <Ionicons name="cube" size={22} color="#D97706" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: "#64748B", fontWeight: "700" }}>Order ID</Text>
            <Text style={{ fontSize: 16, fontWeight: "900", color: "#0F172A" }}>#{orderNum}</Text>
          </View>
          <TouchableOpacity
            onPress={() => Alert.alert("Copied", `Order ID #${orderNum} copied!`)}
            style={{ padding: 6 }}
          >
            <Ionicons name="copy-outline" size={20} color="#1565FF" />
          </TouchableOpacity>
        </View>

        {/* Prominent 4-Digit Delivery OTP Card */}
        <View style={styles.otpRevealCard}>
          <Ionicons name="lock-closed" size={20} color="#1565FF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.otpRevealLbl}>Your 4-Digit Delivery OTP</Text>
            <Text style={styles.otpRevealSub}>Share with Delivery Boy only when receiving your parcel</Text>
          </View>
          <Text style={styles.otpRevealCode}>{deliveryOtp}</Text>
        </View>

        <TouchableOpacity
          style={[styles.primaryBlueBtn, { width: "100%", marginTop: 18 }]}
          onPress={() => navigation.replace("MyOrders")}
        >
          <Text style={styles.primaryBlueBtnTxt}>Track Order</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.continueBtn}
          onPress={() => navigation.navigate("MainTabs", { screen: "Home" })}
        >
          <Text style={styles.continueBtnTxt}>Continue Shopping</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Royal Blue + Gold Wave Ribbon */}
      <View style={styles.waveFooter} pointerEvents="none">
        <View style={styles.waveGold} />
        <LinearGradient colors={["#1565FF", "#0D47A1"]} style={styles.waveBlue} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F7FF" },
  heroWrap: {
    backgroundColor: "#FFFFFF",
    paddingBottom: 12,
    overflow: "hidden",
    position: "relative",
  },
  heroWaveBlue: {
    position: "absolute",
    top: -40,
    right: -60,
    width: 240,
    height: 220,
    borderRadius: 120,
    backgroundColor: "#1565FF",
    opacity: 0.14,
  },
  heroWaveGold: {
    position: "absolute",
    bottom: -20,
    left: -50,
    width: 260,
    height: 90,
    borderRadius: 60,
    backgroundColor: "#FACC15",
    opacity: 0.25,
  },
  heroTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    zIndex: 5,
  },
  heroCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  heroLogo: { width: 112, height: 34 },
  bestSellerBadge: {
    position: "absolute",
    top: 66,
    left: 14,
    zIndex: 5,
    backgroundColor: "#FACC15",
    borderRadius: 28,
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  bestSellerTxt: { fontSize: 9, fontWeight: "900", color: "#1E3A8A", textAlign: "center", lineHeight: 11 },
  upToBadge: {
    position: "absolute",
    top: 115,
    right: 12,
    zIndex: 5,
    backgroundColor: "#FACC15",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
    elevation: 4,
    borderWidth: 1.5,
    borderColor: "#1565FF",
  },
  upToSmall: { fontSize: 9, fontWeight: "900", color: "#1E3A8A" },
  upToBig: { fontSize: 18, fontWeight: "900", color: "#1565FF", lineHeight: 20 },
  heroImgBox: { height: 220, alignItems: "center", justifyContent: "center", marginTop: 6 },
  heroImg: { width: "78%", height: "92%" },
  dotsRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#CBD5E1" },
  dotAct: { width: 18, backgroundColor: "#1565FF" },

  thumbRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, backgroundColor: "#FFFFFF" },
  thumbBox: {
    width: 62,
    height: 62,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    padding: 5,
    backgroundColor: "#F8FAFC",
  },
  thumbBoxAct: { borderColor: "#1565FF", borderWidth: 2 },
  thumbImg: { width: "100%", height: "100%" },
  moreThumbBox: {
    width: 62,
    height: 62,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  moreThumbTxt: { fontSize: 11.5, fontWeight: "800", color: "#1565FF", textAlign: "center" },

  detailPad: { paddingHorizontal: 14, paddingTop: 10, backgroundColor: "#FFFFFF" },
  pTitle: { fontSize: 20, fontWeight: "900", color: "#0F172A" },
  pSub: { fontSize: 13, color: "#475569", marginTop: 3 },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 10, gap: 10 },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  ratingBold: { fontSize: 12.5, fontWeight: "900", color: "#0F172A" },
  ratingRev: { fontSize: 12, color: "#1D4ED8", fontWeight: "700" },
  vDiv: { width: 1, height: 18, backgroundColor: "#CBD5E1" },
  warrantyRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  warrantyTxt: { fontSize: 12.5, fontWeight: "800", color: "#0F172A" },

  priceBlock: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  bigPrice: { fontSize: 28, fontWeight: "900", color: "#1565FF" },
  strikeMrp: { fontSize: 16, color: "#94A3B8", textDecorationLine: "line-through", fontWeight: "700" },
  greenOffPill: { backgroundColor: "#DCFCE7", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16 },
  greenOffTxt: { color: "#15803D", fontSize: 12.5, fontWeight: "900" },
  taxTxt: { fontSize: 12, color: "#64748B", marginTop: 2 },

  sizeSection: { marginTop: 14 },
  sizeLbl: { fontSize: 13.5, fontWeight: "800", color: "#0F172A" },
  tryShortcut: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  tryShortcutTxt: { fontSize: 11.5, fontWeight: "800", color: "#1565FF" },
  sizeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  sizePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.2,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  sizePillAct: { borderColor: "#1565FF", backgroundColor: "#EFF6FF" },
  sizePillTxt: { fontSize: 12.5, fontWeight: "800", color: "#334155" },
  sizePillTxtAct: { color: "#1565FF" },

  offersCard: {
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 13,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  offersHead: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  offersTitle: { fontSize: 14.5, fontWeight: "900", color: "#1565FF" },
  offerRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 6 },
  offerTxt: { flex: 1, fontSize: 12.5, color: "#0F172A", fontWeight: "600" },
  tcLink: { fontSize: 12, color: "#1565FF", fontWeight: "800", textDecorationLine: "underline" },

  deliveryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 13,
    marginTop: 12,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  deliveryLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  delPin: { fontSize: 14, fontWeight: "900", color: "#0F172A" },
  changeLink: { fontSize: 13, fontWeight: "800", color: "#1565FF", textDecorationLine: "underline" },
  delEta: { fontSize: 12, color: "#475569", marginTop: 3 },

  trustStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
  },
  trustCol: { flex: 1, alignItems: "center", gap: 5 },
  trustCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  trustLbl: { fontSize: 11.5, fontWeight: "800", color: "#0F172A", textAlign: "center", lineHeight: 15 },
  trustVDiv: { width: 1, height: 34, backgroundColor: "#E2E8F0" },

  simHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
    marginBottom: 8,
  },
  simTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  simSub: { fontSize: 11.5, color: "#1565FF", fontWeight: "700" },
  simGridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 6,
    backgroundColor: "#F3F7FF",
  },

  stickyBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 10,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    elevation: 10,
  },
  stickyCartBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1.8,
    borderColor: "#1565FF",
    borderRadius: 14,
    paddingVertical: 13,
    backgroundColor: "#FFFFFF",
  },
  stickyCartTxt: { color: "#1565FF", fontSize: 15, fontWeight: "900" },
  stickyBuyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#1565FF",
    borderRadius: 14,
    paddingVertical: 13,
  },
  stickyBuyTxt: { color: "#FFFFFF", fontSize: 15, fontWeight: "900" },

  /* Cart & Checkout Flow */
  flowHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  flowTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A" },

  cartItemCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 11,
    marginBottom: 12,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  cartImgWrap: {
    width: 96,
    height: 96,
    borderRadius: 12,
    backgroundColor: "#F8FAFF",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  cartImg: { width: "86%", height: "86%" },
  cartOffRibbon: {
    position: "absolute",
    top: 0,
    left: 0,
    backgroundColor: "#1565FF",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderBottomRightRadius: 8,
  },
  cartOffTxt: { color: "#FFF", fontSize: 9.5, fontWeight: "900" },
  cartItemTitle: { flex: 1, fontSize: 14.5, fontWeight: "800", color: "#0F172A", marginRight: 6 },
  cartVariant: { fontSize: 12, color: "#64748B", marginTop: 2 },
  cartBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  cartPrice: { fontSize: 17, fontWeight: "900", color: "#1565FF" },
  cartMrp: { fontSize: 12.5, color: "#94A3B8", textDecorationLine: "line-through" },
  qtyPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  qtyBtn: { paddingHorizontal: 8, paddingVertical: 3 },
  qtyNum: { fontSize: 14, fontWeight: "900", color: "#0F172A", minWidth: 20, textAlign: "center" },

  cartFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    elevation: 10,
  },
  cartTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  cartTotalLbl: { fontSize: 14.5, fontWeight: "800", color: "#0F172A" },
  cartTotalVal: { fontSize: 20, fontWeight: "900", color: "#1565FF" },
  primaryBlueBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#1565FF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  primaryBlueBtnTxt: { color: "#FFFFFF", fontSize: 15.5, fontWeight: "900" },

  emptyCart: { flex: 1, alignItems: "center", justifyContent: "center", padding: 30 },
  emptyCartTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A", marginTop: 10 },
  emptyCartSub: { fontSize: 13, color: "#64748B", textAlign: "center", marginTop: 4, marginBottom: 18 },

  /* Checkout */
  chkCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  chkHeadRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  chkSecTitle: { fontSize: 15, fontWeight: "900", color: "#0F172A" },
  houseIconBox: {
    width: 58,
    height: 58,
    borderRadius: 16,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  addrName: { fontSize: 14.5, fontWeight: "800", color: "#0F172A", marginTop: 4 },
  addrLine: { fontSize: 12.5, color: "#475569", marginTop: 2 },
  addrPhone: { fontSize: 12.5, color: "#334155", fontWeight: "700", marginTop: 3 },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterAct: { borderColor: "#1565FF" },
  radioInner: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#1565FF" },
  radioTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  radioSub: { fontSize: 12, color: "#64748B", marginTop: 1 },
  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  payTile: {
    width: (SCREEN_W - 64) / 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1.4,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  payTileAct: { borderColor: "#1565FF", backgroundColor: "#EFF6FF" },
  payTileTxt: { fontSize: 12.5, fontWeight: "800", color: "#334155", flex: 1 },
  sumRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  sumLbl: { fontSize: 13.5, color: "#475569", fontWeight: "600" },
  sumVal: { fontSize: 13.5, color: "#0F172A", fontWeight: "800" },

  /* UPI Payment Screen */
  upiCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 3,
  },
  upiHead: { fontSize: 20, fontWeight: "900", color: "#0F172A" },
  upiSub: { fontSize: 13, color: "#475569", textAlign: "center", marginTop: 6, marginBottom: 16 },
  qrFrame: {
    padding: 12,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "#1565FF",
    backgroundColor: "#FFFFFF",
  },
  qrImg: { width: 200, height: 200 },
  upiIdTxt: { fontSize: 13, fontWeight: "800", color: "#1E3A8A", marginTop: 10 },
  orLineRow: { flexDirection: "row", alignItems: "center", width: "80%", marginVertical: 14 },
  orLine: { flex: 1, height: 1, backgroundColor: "#E2E8F0" },
  orTxt: { marginHorizontal: 10, fontSize: 12, fontWeight: "800", color: "#64748B" },
  greenConfirmBtn: {
    width: "100%",
    backgroundColor: "#16A34A",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 6,
  },

  /* Order Success Screen */
  successWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  confettiBox: { width: 130, height: 120, alignItems: "center", justifyContent: "center", position: "relative" },
  confDot: { position: "absolute", width: 10, height: 10, borderRadius: 3, transform: [{ rotate: "25deg" }] },
  greenCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
  },
  successTitle: { fontSize: 23, fontWeight: "900", color: "#0F172A", marginTop: 12, textAlign: "center" },
  successSub: { fontSize: 13.5, color: "#64748B", textAlign: "center", marginTop: 6, marginBottom: 20 },
  orderIdCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  parcelIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
  },
  otpRevealCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FEFCE8",
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: "#FACC15",
  },
  otpRevealLbl: { fontSize: 13, fontWeight: "900", color: "#0F172A" },
  otpRevealSub: { fontSize: 11, color: "#854D0E", marginTop: 2 },
  otpRevealCode: { fontSize: 22, fontWeight: "900", color: "#1565FF", letterSpacing: 2 },
  continueBtn: {
    width: "100%",
    borderWidth: 1.6,
    borderColor: "#1565FF",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  continueBtnTxt: { color: "#1565FF", fontSize: 15, fontWeight: "900" },
  waveFooter: { height: 54, justifyContent: "flex-end", overflow: "hidden" },
  waveGold: { position: "absolute", bottom: 16, left: -20, right: -20, height: 32, borderTopLeftRadius: 80, backgroundColor: "#FACC15" },
  waveBlue: { height: 34, borderTopRightRadius: 60 },

  modalBg: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#FFF", borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A", marginBottom: 10 },
  input: {
    borderWidth: 1.3,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 10,
    color: "#0F172A",
  },
  mBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
});
