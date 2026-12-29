import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { AppProvider, useApp } from "./src/context/AppContext";
import { COLORS } from "./src/theme/theme";
import LoginScreen from "./src/screens/LoginScreen";
import { HomeScreen, ProductDetailScreen, AIToolsScreen, CheckoutScreen, MyOrdersScreen, NotificationsScreen } from "./src/screens/CustomerScreens";
import { DeliveryPartnerScreen, SellerDashboardScreen, AdminPanelScreen } from "./src/screens/RoleDashboards";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function CustomerTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: COLORS.primary,
        tabBarIcon: ({ color, size }) => {
          const map = { Home: "home", Orders: "receipt", Alerts: "notifications" };
          return <Ionicons name={map[route.name] || "ellipse"} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "ShopX" }} />
      <Tab.Screen name="Orders" component={MyOrdersScreen} options={{ title: "My Orders" }} />
      <Tab.Screen name="Alerts" component={NotificationsScreen} options={{ title: "Alerts" }} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user } = useApp();
  if (!user) return <LoginScreen />;
  if (user.role === "DELIVERY") return <DeliveryPartnerScreen />;
  if (user.role === "SELLER") return <SellerDashboardScreen />;
  if (user.role === "ADMIN") return <AdminPanelScreen />;

  return (
    <Stack.Navigator>
      <Stack.Screen name="MainTabs" component={CustomerTabs} options={{ headerShown: false }} />
      <Stack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: "Product Details" }} />
      <Stack.Screen name="AITools" component={AIToolsScreen} options={{ title: "ShopX AI Studio" }} />
      <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: "Checkout" }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }} />
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <AppProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </AppProvider>
  );
}
