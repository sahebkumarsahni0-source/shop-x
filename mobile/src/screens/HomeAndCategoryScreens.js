import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Modal,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";

const { width: SCREEN_W } = Dimensions.get("window");
const CARD_3_W = Math.floor((SCREEN_W - 24 - 12) / 3);
const CARD_2_W = Math.floor((SCREEN_W - 24 - 10) / 2);

const CAT_FALLBACKS = {
  mobiles: "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=600",
  women: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
  men: "https://images.unsplash.com/photo-1542272604-787c3835535d?w=600",
  shoes: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600",
  electronics: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600",
  beauty: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600",
  home: "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600",
  food: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600",
};
const FALLBACK_IMG = CAT_FALLBACKS.mobiles;

export function SafeImage({ uri, style, resizeMode = "cover", category = "" }) {
  const [failed, setFailed] = useState(false);
  const catKey = String(category || "").toLowerCase();
  const fb = Object.keys(CAT_FALLBACKS).find((k) => catKey.includes(k));
  const fallbackUri = fb ? CAT_FALLBACKS[fb] : FALLBACK_IMG;
  const src = !failed && uri && String(uri).startsWith("http") ? uri : fallbackUri;
  return (
    <Image
      source={{ uri: src }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}

export const HOME_CATEGORIES = [
  { key: "fashion", label: "Fashion", photo: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600", slugs: ["women", "men"], color: "#1565FF" },
  { key: "electronics", label: "Electronics", photo: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600", slugs: ["electronics"], color: "#1D4ED8" },
  { key: "mobiles", label: "Mobiles", photo: "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=600", slugs: ["mobiles"], color: "#0284C7" },
  { key: "shoes", label: "Shoes", photo: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600", slugs: ["shoes"], color: "#2563EB" },
  { key: "beauty", label: "Beauty", photo: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600", slugs: ["beauty"], color: "#DB2777" },
  { key: "grocery", label: "Grocery", photo: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600", slugs: ["home", "food"], color: "#16A34A" },
  { key: "food", label: "Food 1-Hr", photo: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600", slugs: ["food"], color: "#EA580C" },
  { key: "home", label: "Home", photo: "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600", slugs: ["home"], color: "#7C3AED" },
];

export function getDiscountPct(p) {
  if (p?.discount_percent) return Math.round(Number(p.discount_percent));
  const mrp = Number(p?.mrp || 0);
  const sp = Number(p?.selling_price || 0);
  if (mrp > sp && mrp > 0) return Math.round(((mrp - sp) / mrp) * 100);
  return 20;
}

export function formatReviews(p) {
  const n = Number(p?.review_count || (1200 + ((Number(p?.id || 1) * 733) % 11000)));
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;
}

export function ProductCard3Col({ product, onPress, onAdd, onBuy, wishlisted, onToggleWish }) {
  const pct = getDiscountPct(product);
  const rating = Number(product?.rating || 4.5).toFixed(1);
  return (
    <TouchableOpacity style={styles.c3Card} activeOpacity={0.9} onPress={onPress}>
      <View style={styles.c3ImgWrap}>
        <SafeImage uri={product.thumbnail_url} category={product.category_slug || product.category_name} style={styles.c3Img} resizeMode="cover" />
        <View style={styles.c3DiscBadge}>
          <Text style={styles.c3DiscTxt}>{pct}% OFF</Text>
        </View>
        {onToggleWish && (
          <TouchableOpacity style={styles.c3Heart} onPress={onToggleWish}>
            <Ionicons name={wishlisted ? "heart" : "heart-outline"} size={14} color={wishlisted ? "#EF4444" : "#1565FF"} />
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.c3Title} numberOfLines={2}>
        {product.title}
      </Text>

      <View style={styles.c3PriceRow}>
        <Text style={styles.c3Price}>₹{Math.round(Number(product.selling_price || 0))}</Text>
        <Text style={styles.c3Mrp}>₹{Math.round(Number(product.mrp || 0))}</Text>
      </View>

      <View style={styles.c3RateRow}>
        <Ionicons name="star" size={10} color="#F59E0B" />
        <Text style={styles.c3RateTxt}>{rating}</Text>
        <Text style={styles.c3RevTxt}>({formatReviews(product)})</Text>
      </View>

      {/* Left Add to Cart + Right Buy button on every 3-column card */}
      <View style={styles.c3BtnRow}>
        <TouchableOpacity style={styles.c3AddBtn} onPress={onAdd}>
          <Ionicons name="cart-outline" size={11} color="#FFFFFF" />
          <Text style={styles.c3AddTxt}>Add</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.c3BuyBtn} onPress={onBuy}>
          <Text style={styles.c3BuyTxt}>Buy</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export function ProductCard2Col({ product, onPress, onAdd, onBuy, wishlisted, onToggleWish }) {
  const pct = getDiscountPct(product);
  const rating = Number(product?.rating || 4.4).toFixed(1);
  return (
    <TouchableOpacity style={styles.c2Card} activeOpacity={0.9} onPress={onPress}>
      <View style={styles.c2TopRow}>
        <View style={styles.c2DiscPill}>
          <Text style={styles.c2DiscTxt}>{pct}% OFF</Text>
        </View>
        <TouchableOpacity onPress={onToggleWish} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name={wishlisted ? "heart" : "heart-outline"} size={20} color={wishlisted ? "#EF4444" : "#1E3A8A"} />
        </TouchableOpacity>
      </View>

      <View style={styles.c2ImgWrap}>
        <SafeImage uri={product.thumbnail_url} category={product.category_slug || product.category_name} style={styles.c2Img} resizeMode="cover" />
      </View>

      <Text style={styles.c2Title} numberOfLines={2}>
        {product.title}
      </Text>

      <View style={styles.c2RateRow}>
        <Ionicons name="star" size={13} color="#FACC15" />
        <Text style={styles.c2RateNum}>{rating}</Text>
        <Text style={styles.c2RateRev}>({formatReviews(product)} reviews)</Text>
      </View>

      <View style={styles.c2PriceRow}>
        <Text style={styles.c2Price}>₹{Math.round(Number(product.selling_price || 0))}</Text>
        <Text style={styles.c2Mrp}>₹{Math.round(Number(product.mrp || 0))}</Text>
      </View>

      <TouchableOpacity style={styles.c2AddBtn} activeOpacity={0.85} onPress={onAdd}>
        <Ionicons name="cart-outline" size={15} color="#FFFFFF" />
        <Text style={styles.c2AddTxt}>Add to Cart</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

export function HomeScreen({ navigation }) {
  const { banners, products, cartCount, notifications, addToCart, isWishlisted, toggleWishlist, showToast } = useApp();
  const [search, setSearch] = useState("");
  const [bannerIdx, setBannerIdx] = useState(0);
  const [secsLeft, setSecsLeft] = useState(1 * 3600 + 20 * 60 + 45);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortBy, setSortBy] = useState("DEFAULT");
  const [maxPrice, setMaxPrice] = useState(100000);

  useEffect(() => {
    const t = setInterval(() => {
      setSecsLeft((s) => (s > 0 ? s - 1 : 3600));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const hrs = String(Math.floor(secsLeft / 3600)).padStart(2, "0");
  const mins = String(Math.floor((secsLeft % 3600) / 60)).padStart(2, "0");
  const secs = String(secsLeft % 60).padStart(2, "0");

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          (p.title || "").toLowerCase().includes(q) ||
          (p.brand || "").toLowerCase().includes(q) ||
          (p.category_name || "").toLowerCase().includes(q)
      );
    }
    list = list.filter((p) => Number(p.selling_price || 0) <= maxPrice);
    if (sortBy === "LOW") list.sort((a, b) => Number(a.selling_price) - Number(b.selling_price));
    if (sortBy === "HIGH") list.sort((a, b) => Number(b.selling_price) - Number(a.selling_price));
    if (sortBy === "RATING") list.sort((a, b) => Number(b.rating || 4.5) - Number(a.rating || 4.5));
    return list;
  }, [products, search, sortBy, maxPrice]);

  const flashProducts = useMemo(() => {
    const picks = products.filter((p) => getDiscountPct(p) >= 35);
    return (picks.length >= 3 ? picks : products).slice(0, 3);
  }, [products]);

  const trendingProducts = useMemo(() => products.slice(0, 10), [products]);

  const handleQuickAdd = (product) => {
    addToCart(product);
    showToast({ type: "success", title: "Added to Cart", message: product.title, image: product.thumbnail_url, actionLabel: "Cart →", onAction: () => navigation.navigate("Cart") });
  };

  const handleQuickBuy = (product) => {
    navigation.navigate("Checkout", {
      directItems: [
        {
          product,
          selectedSize: product?.sizes?.[0] || "Std",
          selectedColor: product?.colors?.[0] || "Default",
          quantity: 1,
        },
      ],
    });
  };

  const openCategory = (cat) => {
    navigation.navigate("CategoryProducts", { category: cat });
  };

  const renderHeader = () => (
    <View>
      {/* Top Header: ShopX Logo + Bell & Cart Badges */}
      <View style={styles.topHeader}>
        <Image source={require("../../assets/logo.png")} style={styles.headerLogo} resizeMode="contain" />
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.iconBadgeWrap} onPress={() => navigation.navigate("Notifications")}>
            <Ionicons name="notifications" size={24} color="#1565FF" />
            {notifications.length > 0 && (
              <View style={styles.redBadge}>
                <Text style={styles.redBadgeTxt}>{Math.min(notifications.length, 99)}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBadgeWrap} onPress={() => navigation.navigate("Cart")}>
            <Ionicons name="cart" size={25} color="#1565FF" />
            {cartCount > 0 && (
              <View style={styles.redBadge}>
                <Text style={styles.redBadgeTxt}>{cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar + Circular Royal Blue Filter Button */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={19} color="#1565FF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for products..."
            placeholderTextColor="#64748B"
            value={search}
            onChangeText={setSearch}
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.filterCircle} onPress={() => setFilterOpen(true)}>
          <Ionicons name="options-outline" size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Horizontal Category Icon Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catStrip}
      >
        {HOME_CATEGORIES.map((cat) => (
          <TouchableOpacity key={cat.key} style={styles.catTileWrap} activeOpacity={0.85} onPress={() => openCategory(cat)}>
            <View style={styles.catTileBox}>
              <SafeImage uri={cat.photo} style={styles.catTilePhoto} resizeMode="cover" />
            </View>
            <Text style={styles.catTileLbl} numberOfLines={1}>
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Hero Sale Banner Carousel */}
      {!search.trim() && (
        <>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / (SCREEN_W - 24));
              setBannerIdx(idx);
            }}
            style={{ marginHorizontal: 12, marginTop: 10 }}
          >
            {banners.map((b, i) => (
              <LinearGradient
                key={b.id || i}
                colors={[b.bg_color_start || "#1565FF", b.bg_color_end || "#1D4ED8"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.heroBanner, { width: SCREEN_W - 24 }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.bannerGoldPill}>
                    <Text style={styles.bannerGoldTitle}>{b.title || "Big Billion Sale"}</Text>
                  </View>
                  <Text style={styles.bannerDisc}>{b.discount_text || "UP TO 70% OFF"}</Text>
                  <Text style={styles.bannerSub} numberOfLines={1}>
                    {b.subtitle || "Motihari 2-Day Express Delivery"}
                  </Text>
                  <TouchableOpacity
                    style={styles.bannerCta}
                    onPress={() => openCategory(HOME_CATEGORIES[i % HOME_CATEGORIES.length])}
                  >
                    <Text style={styles.bannerCtaTxt}>{b.button_text || "Shop Now →"}</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.bannerBagBox}>
                  <Ionicons name="bag-handle" size={56} color="#FACC15" />
                </View>
              </LinearGradient>
            ))}
          </ScrollView>

          <View style={styles.dotsRow}>
            {banners.map((_, i) => (
              <View key={i} style={[styles.dot, bannerIdx === i && styles.dotActive]} />
            ))}
          </View>

          {/* Flash Sale Ribbon + Live Countdown Timer + 3-Col Cards */}
          <View style={styles.flashHeader}>
            <LinearGradient
              colors={["#1565FF", "#1D4ED8"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.flashRibbon}
            >
              <Ionicons name="flash" size={16} color="#FACC15" />
              <Text style={styles.flashRibbonTxt}>Flash Sale</Text>
            </LinearGradient>

            <View style={styles.timerRow}>
              <View style={styles.timerBox}>
                <Text style={styles.timerNum}>{hrs}</Text>
                <Text style={styles.timerLbl}>Hrs</Text>
              </View>
              <View style={styles.timerBox}>
                <Text style={styles.timerNum}>{mins}</Text>
                <Text style={styles.timerLbl}>Min</Text>
              </View>
              <View style={styles.timerBox}>
                <Text style={styles.timerNum}>{secs}</Text>
                <Text style={styles.timerLbl}>Sec</Text>
              </View>
            </View>

            <TouchableOpacity onPress={() => openCategory(HOME_CATEGORIES[3])}>
              <Text style={styles.viewAllTxt}>View All →</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.flashGrid3}>
            {flashProducts.map((item) => (
              <ProductCard3Col
                key={`flash_${item.id}`}
                product={item}
                wishlisted={isWishlisted(item.id)}
                onToggleWish={() => toggleWishlist(item)}
                onPress={() => navigation.navigate("ProductDetail", { product: item })}
                onAdd={() => handleQuickAdd(item)}
                onBuy={() => handleQuickBuy(item)}
              />
            ))}
          </View>

          {/* Special Offers Mid Banner */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.midOfferWrap}
            onPress={() => openCategory(HOME_CATEGORIES[1])}
          >
            <LinearGradient
              colors={["#EFF6FF", "#FEF9C3", "#DBEAFE"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.midOfferCard}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.midOfferTag}>Special Offers</Text>
                <Text style={styles.midOfferBig}>50% OFF</Text>
                <Text style={styles.midOfferSub}>On Top Brands · Motihari Express</Text>
              </View>
              <View style={styles.midOfferBtn}>
                <Text style={styles.midOfferBtnTxt}>Shop Now →</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>

          {/* Trending Products Horizontal Strip */}
          <View style={styles.secRow}>
            <Text style={styles.secTitle}>🔥 Trending Products</Text>
            <TouchableOpacity onPress={() => openCategory(HOME_CATEGORIES[0])}>
              <Text style={styles.viewAllTxt}>View All →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 10, paddingBottom: 6 }}
          >
            {trendingProducts.map((p) => (
              <TouchableOpacity
                key={`trend_${p.id}`}
                style={styles.trendCard}
                onPress={() => navigation.navigate("ProductDetail", { product: p })}
              >
                <TouchableOpacity style={styles.trendHeart} onPress={() => toggleWishlist(p)}>
                  <Ionicons
                    name={isWishlisted(p.id) ? "heart" : "heart-outline"}
                    size={16}
                    color={isWishlisted(p.id) ? "#EF4444" : "#1565FF"}
                  />
                </TouchableOpacity>
                <SafeImage uri={p.thumbnail_url} category={p.category_slug || p.category_name} style={styles.trendImg} resizeMode="cover" />
                <Text style={styles.trendName} numberOfLines={1}>
                  {p.title}
                </Text>
                <Text style={styles.trendPrice}>₹{Math.round(Number(p.selling_price || 0))}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}

      {/* All Products 3-Column Grid Heading */}
      <View style={[styles.secRow, { marginTop: 12 }]}>
        <Text style={styles.secTitle}>
          {search.trim() ? `Search Results (${filteredProducts.length})` : `All Products (${filteredProducts.length})`}
        </Text>
        <Text style={styles.gridHint}>3 per row · Add & Buy</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F7FF" />
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => String(item.id)}
        numColumns={3}
        ListHeaderComponent={renderHeader}
        columnWrapperStyle={styles.grid3Row}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item }) => (
          <ProductCard3Col
            product={item}
            wishlisted={isWishlisted(item.id)}
            onToggleWish={() => toggleWishlist(item)}
            onPress={() => navigation.navigate("ProductDetail", { product: item })}
            onAdd={() => handleQuickAdd(item)}
            onBuy={() => handleQuickBuy(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="search-outline" size={36} color="#94A3B8" />
            <Text style={styles.emptyTxt}>No matching products found.</Text>
          </View>
        }
      />

      {/* Filter & Sort Modal */}
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Filter & Sort Products</Text>
              <TouchableOpacity onPress={() => setFilterOpen(false)}>
                <Ionicons name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>

            <Text style={styles.filterLbl}>Sort By</Text>
            <View style={styles.chipWrap}>
              {[
                { k: "DEFAULT", l: "Recommended" },
                { k: "LOW", l: "Price: Low to High" },
                { k: "HIGH", l: "Price: High to Low" },
                { k: "RATING", l: "Top Rated" },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.k}
                  style={[styles.chip, sortBy === opt.k && styles.chipAct]}
                  onPress={() => setSortBy(opt.k)}
                >
                  <Text style={[styles.chipTxt, sortBy === opt.k && styles.chipTxtAct]}>{opt.l}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.filterLbl}>Max Price</Text>
            <View style={styles.chipWrap}>
              {[500, 1500, 5000, 25000, 100000].map((val) => (
                <TouchableOpacity
                  key={val}
                  style={[styles.chip, maxPrice === val && styles.chipAct]}
                  onPress={() => setMaxPrice(val)}
                >
                  <Text style={[styles.chipTxt, maxPrice === val && styles.chipTxtAct]}>
                    {val === 100000 ? "All Prices" : `Under ₹${val}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={styles.applyBtn} onPress={() => setFilterOpen(false)}>
              <Text style={styles.applyBtnTxt}>Apply Filter</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export function CategoriesScreen({ navigation }) {
  const { products, cartCount } = useApp();

  const countForCat = (cat) =>
    products.filter((p) => {
      const s = (p.category_slug || p.category_name || "").toLowerCase();
      return cat.slugs.some((sl) => s.includes(sl));
    }).length;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.subHeader}>
        <Image source={require("../../assets/logo.png")} style={styles.subLogo} resizeMode="contain" />
        <Text style={styles.subHeaderTitle}>All Categories</Text>
        <TouchableOpacity style={styles.iconBadgeWrap} onPress={() => navigation.navigate("Cart")}>
          <Ionicons name="cart" size={23} color="#1565FF" />
          {cartCount > 0 && (
            <View style={styles.redBadge}>
              <Text style={styles.redBadgeTxt}>{cartCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.catGridWrap}>
        {HOME_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.key}
            style={styles.catBigCard}
            activeOpacity={0.85}
            onPress={() => navigation.navigate("CategoryProducts", { category: cat })}
          >
            <View style={styles.catBigPhotoWrap}>
              <SafeImage uri={cat.photo} style={styles.catBigPhoto} resizeMode="cover" />
            </View>
            <Text style={styles.catBigName}>{cat.label}</Text>
            <Text style={styles.catBigCount}>{countForCat(cat) || 8}+ Products</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

export function CategoryProductsScreen({ route, navigation }) {
  const { products, addToCart, isWishlisted, toggleWishlist, cartCount, showToast } = useApp();
  const initialCat = route?.params?.category || HOME_CATEGORIES[0];
  const [activeCat, setActiveCat] = useState(initialCat);

  const list = useMemo(() => {
    const matched = products.filter((p) => {
      const slug = (p.category_slug || p.category_name || "").toLowerCase();
      return activeCat.slugs.some((sl) => slug.includes(sl));
    });
    return matched.length ? matched : products;
  }, [products, activeCat]);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Bar */}
      <View style={styles.subHeader}>
        <TouchableOpacity style={styles.circleBack} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#1565FF" />
        </TouchableOpacity>
        <Text style={styles.subHeaderTitle}>{activeCat.label}</Text>
        <TouchableOpacity style={styles.iconBadgeWrap} onPress={() => navigation.navigate("Cart")}>
          <Ionicons name="cart" size={23} color="#1565FF" />
          {cartCount > 0 && (
            <View style={styles.redBadge}>
              <Text style={styles.redBadgeTxt}>{cartCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Quick Category Switcher Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 46 }}
        contentContainerStyle={{ paddingHorizontal: 12, gap: 8, alignItems: "center" }}
      >
        {HOME_CATEGORIES.map((c) => {
          const isAct = c.key === activeCat.key;
          return (
            <TouchableOpacity
              key={c.key}
              style={[styles.catPill, isAct && styles.catPillAct]}
              onPress={() => setActiveCat(c)}
            >
              <Text style={[styles.catPillTxt, isAct && styles.catPillTxtAct]}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Exact 2-Column Continuous Scroll Grid matching Screenshot */}
      <FlatList
        data={list}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={styles.grid2Row}
        contentContainerStyle={{ paddingTop: 10, paddingBottom: 28 }}
        renderItem={({ item }) => (
          <ProductCard2Col
            product={item}
            wishlisted={isWishlisted(item.id)}
            onToggleWish={() => toggleWishlist(item)}
            onPress={() => navigation.navigate("ProductDetail", { product: item })}
            onAdd={() => {
              addToCart(item);
              Alert.alert("Added to Cart", `${item.title} added to Cart!`);
            }}
          />
        )}
      />
    </SafeAreaView>
  );
}

export function WishlistScreen({ navigation }) {
  const { wishlist, toggleWishlist, addToCart, cartCount } = useApp();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.subHeader}>
        <Image source={require("../../assets/logo.png")} style={styles.subLogo} resizeMode="contain" />
        <Text style={styles.subHeaderTitle}>My Wishlist ({wishlist.length})</Text>
        <TouchableOpacity style={styles.iconBadgeWrap} onPress={() => navigation.navigate("Cart")}>
          <Ionicons name="cart" size={23} color="#1565FF" />
          {cartCount > 0 && (
            <View style={styles.redBadge}>
              <Text style={styles.redBadgeTxt}>{cartCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <FlatList
        data={wishlist}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={styles.grid2Row}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 28, flexGrow: 1 }}
        renderItem={({ item }) => (
          <ProductCard2Col
            product={item}
            wishlisted={true}
            onToggleWish={() => toggleWishlist(item)}
            onPress={() => navigation.navigate("ProductDetail", { product: item })}
            onAdd={() => {
              addToCart(item);
              Alert.alert("Moved to Cart", `${item.title} added to Cart!`);
            }}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="heart-outline" size={48} color="#93C5FD" />
            <Text style={styles.emptyTitle}>Your Wishlist is Empty</Text>
            <Text style={styles.emptyTxt}>Tap the heart icon on any product to save it here.</Text>
            <TouchableOpacity style={styles.shopNowBtn} onPress={() => navigation.navigate("Home")}>
              <Text style={styles.shopNowTxt}>Explore Products →</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F3F7FF" },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
    backgroundColor: "#F3F7FF",
  },
  headerLogo: { width: 148, height: 42 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 14 },
  iconBadgeWrap: { position: "relative", padding: 4 },
  redBadge: {
    position: "absolute",
    top: -1,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#FFF",
  },
  redBadgeTxt: { color: "#FFF", fontSize: 10, fontWeight: "800" },

  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    marginVertical: 6,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
  },
  searchInput: { flex: 1, fontSize: 14, color: "#0F172A" },
  filterCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#1565FF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },

  catStrip: { paddingHorizontal: 12, paddingVertical: 8, gap: 10 },
  catTileWrap: { alignItems: "center", width: 64 },
  catTileBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  catTileLbl: { fontSize: 11, fontWeight: "700", color: "#1E293B", marginTop: 5 },

  heroBanner: {
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 132,
  },
  bannerGoldPill: {
    alignSelf: "flex-start",
    backgroundColor: "#FACC15",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 6,
  },
  bannerGoldTitle: { color: "#0F172A", fontWeight: "900", fontSize: 13 },
  bannerDisc: { color: "#FDE047", fontSize: 22, fontWeight: "900", letterSpacing: 0.3 },
  bannerSub: { color: "#DBEAFE", fontSize: 12, marginTop: 2, fontWeight: "600" },
  bannerCta: {
    alignSelf: "flex-start",
    backgroundColor: "#FACC15",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 10,
  },
  bannerCtaTxt: { color: "#0F172A", fontSize: 12, fontWeight: "900" },
  bannerBagBox: {
    width: 78,
    height: 78,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  dotsRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 8, marginBottom: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#CBD5E1" },
  dotActive: { width: 18, backgroundColor: "#1565FF" },

  flashHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 8,
  },
  flashRibbon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  flashRibbonTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  timerRow: { flexDirection: "row", gap: 5 },
  timerBox: {
    backgroundColor: "#FACC15",
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    alignItems: "center",
    minWidth: 34,
  },
  timerNum: { fontSize: 12, fontWeight: "900", color: "#0F172A", lineHeight: 14 },
  timerLbl: { fontSize: 8.5, fontWeight: "800", color: "#1E3A8A" },
  viewAllTxt: { color: "#1565FF", fontSize: 12.5, fontWeight: "800" },

  flashGrid3: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, gap: 6 },
  grid3Row: { justifyContent: "space-between", paddingHorizontal: 12, marginBottom: 8 },
  c3Card: {
    width: CARD_3_W,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 7,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  c3ImgWrap: {
    width: "100%",
    height: 112,
    backgroundColor: "#F1F5F9",
    borderRadius: 11,
    overflow: "hidden",
    position: "relative",
    marginBottom: 6,
  },
  c3Img: { width: "100%", height: "100%" },
  c3DiscBadge: {
    position: "absolute",
    top: 3,
    left: 3,
    backgroundColor: "#EF4444",
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  c3DiscTxt: { color: "#FFF", fontSize: 8.5, fontWeight: "900" },
  c3Heart: {
    position: "absolute",
    top: 3,
    right: 3,
    backgroundColor: "#FFF",
    borderRadius: 10,
    padding: 3,
  },
  c3Title: { fontSize: 11, fontWeight: "800", color: "#0F172A", minHeight: 28, lineHeight: 13.5 },
  c3PriceRow: { flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: 2 },
  c3Price: { fontSize: 12.5, fontWeight: "900", color: "#1565FF" },
  c3Mrp: { fontSize: 9.5, color: "#94A3B8", textDecorationLine: "line-through" },
  c3RateRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2, marginBottom: 6 },
  c3RateTxt: { fontSize: 9.5, fontWeight: "800", color: "#334155" },
  c3RevTxt: { fontSize: 9, color: "#64748B" },
  c3BtnRow: { flexDirection: "row", gap: 4 },
  c3AddBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: "#1565FF",
    borderRadius: 8,
    paddingVertical: 5,
  },
  c3AddTxt: { color: "#FFF", fontSize: 9.5, fontWeight: "800" },
  c3BuyBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FACC15",
    borderRadius: 8,
    paddingVertical: 5,
  },
  c3BuyTxt: { color: "#0F172A", fontSize: 9.5, fontWeight: "900" },

  midOfferWrap: { marginHorizontal: 12, marginTop: 12 },
  midOfferCard: {
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.2,
    borderColor: "#BFDBFE",
  },
  midOfferTag: { color: "#1565FF", fontSize: 12, fontWeight: "800" },
  midOfferBig: { color: "#0F172A", fontSize: 22, fontWeight: "900" },
  midOfferSub: { color: "#334155", fontSize: 11.5, fontWeight: "700" },
  midOfferBtn: { backgroundColor: "#1565FF", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  midOfferBtnTxt: { color: "#FFF", fontSize: 12, fontWeight: "800" },

  secRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    marginTop: 12,
    marginBottom: 8,
  },
  secTitle: { fontSize: 15.5, fontWeight: "900", color: "#0F172A" },
  gridHint: { fontSize: 11, fontWeight: "700", color: "#1565FF" },

  trendCard: {
    width: 108,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    position: "relative",
  },
  trendHeart: { position: "absolute", top: 6, right: 6, zIndex: 2 },
  trendImg: { width: "100%", height: 74, marginTop: 6 },
  trendName: { fontSize: 11, fontWeight: "700", color: "#0F172A", marginTop: 6 },
  trendPrice: { fontSize: 12, fontWeight: "900", color: "#1565FF", marginTop: 2 },

  /* 2-Column Category Card matching Screenshot */
  grid2Row: { justifyContent: "space-between", paddingHorizontal: 12, marginBottom: 10 },
  c2Card: {
    width: CARD_2_W,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 10,
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  c2TopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  c2DiscPill: { backgroundColor: "#1565FF", borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  c2DiscTxt: { color: "#FFF", fontSize: 10.5, fontWeight: "900" },
  c2ImgWrap: { height: 158, width: "100%", borderRadius: 12, overflow: "hidden", backgroundColor: "#F1F5F9", marginBottom: 8 },
  c2Img: { width: "100%", height: "100%" },
  c2Title: { fontSize: 13.5, fontWeight: "800", color: "#0F172A", minHeight: 34, lineHeight: 17 },
  c2RateRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  c2RateNum: { fontSize: 12, fontWeight: "800", color: "#0F172A" },
  c2RateRev: { fontSize: 11, color: "#64748B" },
  c2PriceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 5, marginBottom: 9 },
  c2Price: { fontSize: 17, fontWeight: "900", color: "#1565FF" },
  c2Mrp: { fontSize: 12.5, color: "#94A3B8", textDecorationLine: "line-through" },
  c2AddBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#1565FF",
    borderRadius: 12,
    paddingVertical: 10,
  },
  c2AddTxt: { color: "#FFF", fontSize: 13, fontWeight: "800" },

  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  subLogo: { width: 92, height: 28 },
  subHeaderTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  circleBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  catPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  catPillAct: { backgroundColor: "#1565FF", borderColor: "#1565FF" },
  catPillTxt: { fontSize: 12, fontWeight: "700", color: "#334155" },
  catPillTxtAct: { color: "#FFFFFF" },

  catGridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    padding: 14,
    gap: 12,
  },
  catBigCard: {
    width: (SCREEN_W - 40) / 2,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
    borderWidth: 1.2,
    borderColor: "#DBEAFE",
    elevation: 2,
  },
  catBigIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  catBigName: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  catBigCount: { fontSize: 12, color: "#64748B", marginTop: 3 },

  emptyBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 36 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A", marginTop: 10 },
  emptyTxt: { fontSize: 13, color: "#64748B", marginTop: 4, textAlign: "center" },
  shopNowBtn: { backgroundColor: "#1565FF", borderRadius: 22, paddingHorizontal: 20, paddingVertical: 10, marginTop: 14 },
  shopNowTxt: { color: "#FFF", fontWeight: "800", fontSize: 13 },

  modalBg: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#FFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A" },
  filterLbl: { fontSize: 13, fontWeight: "800", color: "#334155", marginTop: 10, marginBottom: 8 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: "#F1F5F9" },
  chipAct: { backgroundColor: "#1565FF" },
  chipTxt: { fontSize: 12.5, fontWeight: "700", color: "#334155" },
  chipTxtAct: { color: "#FFF" },
  applyBtn: { backgroundColor: "#1565FF", borderRadius: 14, paddingVertical: 13, alignItems: "center", marginTop: 18 },
  applyBtnTxt: { color: "#FFF", fontSize: 15, fontWeight: "800" },
});
