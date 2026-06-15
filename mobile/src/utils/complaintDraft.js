import AsyncStorage from '@react-native-async-storage/async-storage';

const DRAFT_KEY = 'complaint_register_draft';
const RESTORE_ROUTE_KEY = 'restore_route_after_picker';

export const COMPLAINT_REGISTER_ROUTE = '/(tabs)/complaints/register';

export async function saveComplaintDraft(draft) {
  await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export async function loadComplaintDraft() {
  const raw = await AsyncStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearComplaintDraft() {
  await AsyncStorage.multiRemove([DRAFT_KEY, RESTORE_ROUTE_KEY]);
}

/** Call before opening camera/gallery — Android may restart the app and lose the nav stack. */
export async function markRestoreComplaintRegister() {
  await AsyncStorage.setItem(RESTORE_ROUTE_KEY, COMPLAINT_REGISTER_ROUTE);
}

export async function consumeRestoreRoute() {
  const route = await AsyncStorage.getItem(RESTORE_ROUTE_KEY);
  if (route) {
    await AsyncStorage.removeItem(RESTORE_ROUTE_KEY);
  }
  return route;
}
