import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, SafeAreaView, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../theme/theme";
import { useApp } from "../context/AppContext";

export default function LoginScreen() {
  const { login, sendPhoneOtp, verifyPhoneOtp, loginWithGoogle } = useApp();
  const [mode, setMode] = useState("PHONE_OTP"); // PHONE_OTP | PASSWORD
  const [role, setRole] = useState("CUSTOMER");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const handleSendOtp = async () => {
    try {
      const res = await sendPhoneOtp(phone);
      setOtpSent(true);
      Alert.alert("OTP Sent", res.dev_otp ? `OTP: ${res.dev_otp} (Dev/Test Mode)` : "6-digit OTP sent to your phone.");
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.error || "Check server connection or phone number.");
    }
  };

  const handleVerifyOtp = async () => {
    try {
      await verifyPhoneOtp(phone, otp, role);
    } catch (e) {
      Alert.alert("Error", e?.response?.data?.error || "Invalid OTP");
    }
  };

  const handlePasswordLogin = async () => {
    try {
      await login(identifier, password);
    } catch (e) {
      Alert.alert("Login Failed", e?.response?.data?.error || "Wrong email/phone or password.");
    }
  };

  const handleGooglePrompt = () => {
    Alert.alert(
      "Google Sign-In Ready",
      "Backend /api/auth/google/ is live! Add your Google OAuth Client ID in Admin Panel -> API_KEYS and wire expo-auth-session in LoginScreen for 1-tap Google Sign-In."
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.logoWrap}>
        <Image source={require("../../assets/logo.png")} style={{ width: 240, height: 110 }} resizeMode="contain" />
        <Text style={styles.subtitle}>Everything You Need, One Place.</Text>
      </View>

      <View style={styles.modeRow}>
        <TouchableOpacity style={[styles.modeBtn, mode === "PHONE_OTP" && styles.modeActive]} onPress={() => setMode("PHONE_OTP")}>
          <Text style={[styles.modeTxt, mode === "PHONE_OTP" && { color: "#FFF" }]}>📱 Phone OTP</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.modeBtn, mode === "PASSWORD" && styles.modeActive]} onPress={() => setMode("PASSWORD")}>
          <Text style={[styles.modeTxt, mode === "PASSWORD" && { color: "#FFF" }]}>🔑 Email / Staff</Text>
        </TouchableOpacity>
      </View>

      {mode === "PHONE_OTP" ? (
        <>
          <TextInput style={styles.input} placeholder="+91 10-Digit Mobile Number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          {otpSent && <TextInput style={styles.input} placeholder="Enter 6-Digit OTP" keyboardType="numeric" value={otp} onChangeText={setOtp} />}
          <TouchableOpacity style={styles.primaryBtn} onPress={otpSent ? handleVerifyOtp : handleSendOtp}>
            <Text style={styles.primaryBtnText}>{otpSent ? "Verify OTP & Login" : "Send Login OTP"}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <TextInput style={styles.input} placeholder="Email or Phone (Admin / Seller / Delivery)" autoCapitalize="none" value={identifier} onChangeText={setIdentifier} />
          <TextInput style={styles.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
          <TouchableOpacity style={styles.primaryBtn} onPress={handlePasswordLogin}>
            <Text style={styles.primaryBtnText}>Secure Login</Text>
          </TouchableOpacity>
        </>
      )}

      <TouchableOpacity style={styles.googleBtn} onPress={handleGooglePrompt}>
        <Ionicons name="logo-google" size={18} color="#DB4437" />
        <Text style={styles.googleTxt}>Continue with Google</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF", padding: 22, justifyContent: "center" },
  logoWrap: { alignItems: "center", marginBottom: 24 },
  bagIcon: { width: 62, height: 62, borderRadius: 18, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  brand: { fontSize: 30, fontWeight: "800", color: COLORS.text },
  subtitle: { color: COLORS.muted, marginTop: 4, fontSize: 12 },
  modeRow: { flexDirection: "row", backgroundColor: COLORS.bg, borderRadius: 12, padding: 4, marginBottom: 16 },
  modeBtn: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 9 },
  modeActive: { backgroundColor: COLORS.primary },
  modeTxt: { fontWeight: "700", color: COLORS.muted, fontSize: 13 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12 },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#FFF", fontWeight: "800", fontSize: 15 },
  googleBtn: { flexDirection: "row", gap: 8, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingVertical: 13, marginTop: 14 },
  googleTxt: { fontWeight: "700", color: COLORS.text },
});
