import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';

/** Copy picker output into app cache so it survives Android activity restarts. */
export async function persistPickedAsset(asset) {
  if (!asset?.uri) return null;
  try {
    const rawName = asset.fileName || asset.filename || asset.uri;
    const ext = String(rawName).split('.').pop()?.split('?')[0] || 'jpg';
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const dest = `${FileSystem.cacheDirectory}complaint-draft.${safeExt}`;
    await FileSystem.copyAsync({ from: asset.uri, to: dest });
    return { ...asset, uri: dest };
  } catch {
    return asset;
  }
}

/** Recover a photo when Android killed MainActivity during camera/gallery (expo-image-picker). */
export async function recoverPendingImagePickerAsset() {
  if (Platform.OS !== 'android') return null;
  const pending = await ImagePicker.getPendingResultAsync();
  if (!pending || pending.canceled || !pending.assets?.[0]) return null;
  return persistPickedAsset(pending.assets[0]);
}
