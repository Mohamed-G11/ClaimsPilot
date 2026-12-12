// Claim history kept on the phone (AsyncStorage).
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'claimspilot.history.v1';

export async function loadHistory() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveHistory(items) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // best effort: the app keeps working in memory
  }
}
