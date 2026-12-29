import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { useApp } from "../context/AppContext";

const GOOGLE_WEB_CLIENT_ID =
  "26339992992-0abgl9td5t9fj0irgks9d917dc7l0098.apps.googleusercontent.com";

export default function LoginScreen() {
  const { sendPhoneOtp, verifyPhoneOtp, loginWithGoogle } = useApp();
  const [busy, setBusy] = useState(false);

  // Phone OTP Modal state
  const [otpModal, setOtpModal] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [demoHint, setDemoHint] = useState("");

  useEffect(() => {
    try {
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        offlineAccess: false,
      });
    } catch {}
  }, []);

  const handleGoogleLogin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      const idToken = res?.data?.idToken || res?.idToken;
      if (!idToken) {
        throw new Error("Could not read Google ID token. Please try again.");
      }
      await loginWithGoogle(idToken);
    } catch (e) {
      if (e?.code !== statusCodes.SIGN_IN_CANCELLED) {
        const msg =
          e?.response?.data?.error ||
          e?.message ||
          "Network error while signing in. Please try again.";
        Alert.alert("Google Sign-In Failed", msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    const clean = phone.replace(/\D/g, "");
    if (clean.length < 10) {
      return Alert.alert("Invalid Number", "Please enter a valid 10-digit mobile number.");
    }
    setBusy(true);
    try {
      const data = await sendPhoneOtp(clean);
      setOtpSent(true);
      if (data?.demo_otp) setDemoHint(`Demo OTP: ${data.demo_otp}`);
    } catch (e) {
      Alert.alert("OTP Error", e?.response?.data?.error || e?.message || "Could not send OTP.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const clean = phone.replace(/\D/g, "");
    if (otp.trim().length < 4) {
      return Alert.alert("Enter OTP", "Please enter the OTP sent to your phone.");
    }
    setBusy(true);
    try {
      await verifyPhoneOtp(clean, otp.trim(), "CUSTOMER");
      setOtpModal(false);
    } catch (e) {
      Alert.alert("Verification Failed", e?.response?.data?.error || "Invalid OTP.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Top Decorative Royal Blue & Gold Waves */}
      <View style={styles.topWaveBlue} />
      <View style={styles.topWaveBlueSoft} />
      <View style={styles.topWaveGold} />

      <View style={styles.container}>
        {/* Official ShopX Logo */}
        <View style={styles.logoWrap}>
          <Image source={require("../../assets/logo.png")} style={styles.logo} resizeMode="contain" />
        </View>

        {/* Diamond Accent Divider */}
        <View style={styles.diamondRow}>
          <View style={styles.diamondLine} />
          <View style={styles.diamond} />
          <View style={styles.diamondLine} />
        </View>

        {/* Welcome Heading */}
        <Text style={styles.welcomeTitle}>Welcome to ShopX</Text>
        <Text style={styles.welcomeSub}>Sign in to continue your shopping journey</Text>

        {/* Continue with Google Pill + Floating Golden Badge */}
        <View style={styles.googleBlock}>
          <LinearGradient
            colors={["#FDE047", "#FACC15", "#EAB308"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.fastBadge}
          >
            <Ionicons name="flash" size={13} color="#1E3A8A" />
            <Text style={styles.fastBadgeTxt}>Fast & Easy Login</Text>
          </LinearGradient>

          <TouchableOpacity
            style={styles.googleBtn}
            activeOpacity={0.85}
            onPress={handleGoogleLogin}
            disabled={busy}
          >
            <View style={styles.gIconBox}>
              <Text style={styles.gLetter}>G</Text>
            </View>
            <View style={styles.gSep} />
            {busy ? (
              <ActivityIndicator color="#1565FF" style={{ flex: 1 }} />
            ) : (
              <Text style={styles.googleBtnTxt}>Continue with Google</Text>
            )}
            <Ionicons name="chevron-forward" size={20} color="#1565FF" />
          </TouchableOpacity>
        </View>

        {/* OR Divider */}
        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orTxt}>OR</Text>
          <View style={styles.orLine} />
        </View>

        {/* Phone OTP Pill Button */}
        <TouchableOpacity
          style={styles.phoneBtn}
          activeOpacity={0.85}
          onPress={() => {
            setOtpSent(false);
            setOtp("");
            setDemoHint("");
            setOtpModal(true);
          }}
        >
          <Ionicons name="phone-portrait-outline" size={22} color="#1565FF" style={{ marginLeft: 18 }} />
          <Text style={styles.phoneBtnTxt}>Phone OTP</Text>
          <Ionicons name="chevron-forward" size={20} color="#1565FF" />
        </TouchableOpacity>

        {/* 3 Trust Badges Row */}
        <View style={styles.trustRow}>
          <View style={styles.trustItem}>
            <Ionicons name="shield-checkmark" size={22} color="#1565FF" />
            <Text style={styles.trustTxt}>Secure &{"\n"}Safe</Text>
          </View>
          <View style={styles.trustDiv} />
          <View style={styles.trustItem}>
            <Ionicons name="flash" size={22} color="#F59E0B" />
            <Text style={styles.trustTxt}>Fast Access</Text>
          </View>
          <View style={styles.trustDiv} />
          <View style={styles.trustItem}>
            <Ionicons name="headset" size={22} color="#1565FF" />
            <Text style={styles.trustTxt}>24/7{"\n"}Support</Text>
          </View>
        </View>
      </View>

      {/* Clean Decorative Royal Blue & Gold Wave Footer (No Admin/Staff Link) */}
      <View style={styles.footerWrap} pointerEvents="none">
        <View style={styles.footerGoldWave} />
        <LinearGradient
          colors={["#1565FF", "#0D47A1"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.footerBlueWave}
        >
          <View style={styles.footerBagPill}>
            <Ionicons name="bag-handle" size={22} color="#FACC15" />
            <Text style={styles.footerBrandTxt}>ShopX · Everything You Need, One Place.</Text>
          </View>
        </LinearGradient>
      </View>

      {/* Phone OTP Modal */}
      <Modal visible={otpModal} transparent animationType="slide" onRequestClose={() => setOtpModal(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Phone OTP Login</Text>
              <TouchableOpacity onPress={() => setOtpModal(false)}>
                <Ionicons name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>Enter your 10-digit mobile number to sign in securely.</Text>

            <TextInput
              style={styles.input}
              placeholder="Mobile Number (e.g. 6302802976)"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={setPhone}
            />

            {otpSent && (
              <>
                {!!demoHint && <Text style={styles.demoHint}>{demoHint}</Text>}
                <TextInput
                  style={styles.input}
                  placeholder="Enter OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={setOtp}
                />
              </>
            )}

            <TouchableOpacity
              style={styles.primaryModalBtn}
              onPress={otpSent ? handleVerifyOtp : handleSendOtp}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.primaryModalBtnTxt}>{otpSent ? "Verify & Login →" : "Send OTP →"}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  topWaveBlue: {
    position: "absolute",
    top: -70,
    left: -60,
    width: 210,
    height: 170,
    borderRadius: 110,
    backgroundColor: "#93C5FD",
    opacity: 0.45,
  },
  topWaveBlueSoft: {
    position: "absolute",
    top: -40,
    left: -80,
    width: 190,
    height: 150,
    borderRadius: 95,
    backgroundColor: "#1565FF",
    opacity: 0.25,
  },
  topWaveGold: {
    position: "absolute",
    top: -55,
    right: -65,
    width: 210,
    height: 145,
    borderRadius: 100,
    backgroundColor: "#FACC15",
    opacity: 0.55,
    transform: [{ rotate: "-14deg" }],
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 46,
    alignItems: "center",
  },
  logoWrap: { marginTop: 8, marginBottom: 14, alignItems: "center" },
  logo: { width: 240, height: 84 },
  diamondRow: { flexDirection: "row", alignItems: "center", width: "78%", marginBottom: 16 },
  diamondLine: { flex: 1, height: 1, backgroundColor: "#DBEAFE" },
  diamond: {
    width: 8,
    height: 8,
    backgroundColor: "#1565FF",
    transform: [{ rotate: "45deg" }],
    marginHorizontal: 10,
  },
  welcomeTitle: { fontSize: 25, fontWeight: "800", color: "#0F172A", letterSpacing: -0.3 },
  welcomeSub: { fontSize: 13.5, color: "#64748B", marginTop: 6, marginBottom: 28, textAlign: "center" },

  googleBlock: { width: "100%", alignItems: "center", marginBottom: 18 },
  fastBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: -12,
    zIndex: 5,
    elevation: 4,
    shadowColor: "#EAB308",
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  fastBadgeTxt: { fontSize: 12, fontWeight: "800", color: "#1E3A8A" },
  googleBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#1565FF",
    borderRadius: 32,
    paddingVertical: 14,
    paddingHorizontal: 18,
    elevation: 5,
    shadowColor: "#1565FF",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  gIconBox: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  gLetter: { fontSize: 18, fontWeight: "900", color: "#1565FF" },
  gSep: { width: 1, height: 22, backgroundColor: "#E2E8F0", marginHorizontal: 14 },
  googleBtnTxt: { flex: 1, fontSize: 16, fontWeight: "800", color: "#0F172A" },

  orRow: { flexDirection: "row", alignItems: "center", width: "86%", marginVertical: 14 },
  orLine: { flex: 1, height: 1, backgroundColor: "#E2E8F0" },
  orTxt: { marginHorizontal: 12, fontSize: 12, fontWeight: "800", color: "#475569" },

  phoneBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFF",
    borderWidth: 1.5,
    borderColor: "#BFDBFE",
    borderRadius: 32,
    paddingVertical: 14,
    paddingRight: 18,
    elevation: 2,
  },
  phoneBtnTxt: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "800", color: "#1E3A8A", marginRight: 18 },

  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 32,
    paddingHorizontal: 4,
  },
  trustItem: { flex: 1, alignItems: "center", gap: 6 },
  trustTxt: { fontSize: 12, fontWeight: "700", color: "#1E3A8A", textAlign: "center", lineHeight: 16 },
  trustDiv: { width: 1, height: 34, backgroundColor: "#E2E8F0" },

  footerWrap: { height: 96, justifyContent: "flex-end", overflow: "hidden" },
  footerGoldWave: {
    position: "absolute",
    bottom: 36,
    left: -30,
    right: -30,
    height: 46,
    borderTopLeftRadius: 120,
    borderTopRightRadius: 90,
    backgroundColor: "#FACC15",
  },
  footerBlueWave: {
    height: 74,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  footerBagPill: { flexDirection: "row", alignItems: "center", gap: 8 },
  footerBrandTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 12.5, letterSpacing: 0.2 },

  modalBg: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#FFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  modalSub: { fontSize: 13, color: "#64748B", marginBottom: 14 },
  input: {
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 12,
    color: "#0F172A",
  },
  demoHint: { color: "#15803D", fontWeight: "800", fontSize: 13, marginBottom: 8 },
  primaryModalBtn: {
    backgroundColor: "#1565FF",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  primaryModalBtnTxt: { color: "#FFF", fontSize: 15, fontWeight: "800" },
});
