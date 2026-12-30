import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes a temporary file and opens the system's share sheet with it. */
export async function shareFile(name: string, content: string | Uint8Array, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType });
}
