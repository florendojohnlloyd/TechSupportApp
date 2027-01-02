// A picture for the report, on phones: the phone's own file picker (in the installed app already, so no new APK), and the
// picture as it shows in the preview, saved as a small JPEG (a camera picture is 3 to 10 MB). The web has photo.web.js.
// shortcut: the picker opens saved pictures only (on an iPhone those in Files, not Photos); the camera or Photos inside
// the app needs expo-image-picker, so a new APK
import { requireNativeModule } from 'expo';
import { captureRef } from 'react-native-view-shot';

/** The picked picture's address, or null when nothing was picked. */
export const pickPhoto = async () => {
  try {
    // Not File.pickFileAsync: with live bindings off (metro.config.js) its File class breaks, and it reports that as "canceled".
    return (await requireNativeModule('FileSystem').pickFileAsync({ mimeTypes: ['image/*'] })).uri;
  } catch (e) {
    if (/cancel/i.test(e.message)) return null;
    throw e;
  }
};

/** The picture as a JPEG data URL, as wide as it shows on the screen (about 1,000 pixels: a photographed form stays readable). */
export const shrinkPhoto = (previewRef) => captureRef(previewRef, { format: 'jpg', quality: 0.8, result: 'data-uri' });
