import * as ImagePicker from 'expo-image-picker';

/** Kamera oder Galerie mit einfachem Zuschnitt (Systemeditor). EXIF wird nicht angefordert; der Server entfernt Metadaten zusätzlich. */
export async function pickImage(source: 'camera' | 'library'): Promise<{ uri: string | null; mime: string | null; message?: string }> {
  if (source === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return { uri: null, mime: null, message: 'Kamerazugriff wurde nicht erlaubt. Du kannst ein Bild aus der Galerie wählen.' };
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', allowsEditing: true, quality: 0.85, exif: false };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return { uri: null, mime: null };
  return { uri: r.assets[0].uri, mime: r.assets[0].mimeType ?? null };
}
