// API address. By default: same computer as the Expo server (port 8000), so a
// Wi-Fi change needs no edit. Override with EXPO_PUBLIC_API_URL if the API runs elsewhere.
import Constants from 'expo-constants';

const expoHost = Constants.expoConfig?.hostUri?.split(':')[0];

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? (expoHost ? `http://${expoHost}:8000` : 'http://localhost:8000');