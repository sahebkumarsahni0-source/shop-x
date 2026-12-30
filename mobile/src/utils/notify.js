import { Platform, Vibration } from "react-native";

let Notifications = null;
try {
  Notifications = require("expo-notifications");
  if (Notifications && Notifications.setNotificationHandler) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  }
} catch {}

export async function sendRealPhoneNotification(title, body) {
  try {
    // Tactile celebratory double-ring vibration on Android
    Vibration.vibrate([0, 180, 90, 260]);
  } catch {}
  if (!Notifications) return;
  try {
    if (Platform.OS === "android" && Notifications.setNotificationChannelAsync) {
      await Notifications.setNotificationChannelAsync("shopx-orders", {
        name: "ShopX Order Alerts",
        importance: Notifications.AndroidImportance?.MAX || 5,
        sound: "default",
        vibrationPattern: [0, 250, 150, 250],
        lightColor: "#1565FF",
      });
    }
    const perm = await Notifications.getPermissionsAsync();
    let status = perm?.status;
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      status = req?.status;
    }
    if (status === "granted") {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: title || "ShopX Order Update",
          body: body || "Your ShopX order status has been updated!",
          sound: true,
          priority: "high",
        },
        trigger: null,
      });
    }
  } catch {}
}
