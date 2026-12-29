import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Live Voroa production backend URL
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://shopx-api.onvoroa.com/api";
export const SITE_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, "");

export const api = axios.create({ baseURL: API_BASE_URL, timeout: 35000 });

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("shopx_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh expired access token using saved refresh token so users never have to re-login
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error?.response?.status === 401 && !original?._retry) {
      original._retry = true;
      const refresh = await AsyncStorage.getItem("shopx_refresh");
      if (refresh) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/token/refresh/`, { refresh });
          await AsyncStorage.setItem("shopx_token", data.access);
          if (data.refresh) await AsyncStorage.setItem("shopx_refresh", data.refresh);
          original.headers.Authorization = `Bearer ${data.access}`;
          return api(original);
        } catch {
          await AsyncStorage.multiRemove(["shopx_token", "shopx_refresh", "shopx_user"]);
        }
      }
    }
    return Promise.reject(error);
  }
);
