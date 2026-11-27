import * as SecureStore from 'expo-secure-store';
import { Directory, File, Paths } from 'expo-file-system';

export function readValue(key) {
  return SecureStore.getItemAsync(key);
}

export function writeValue(key, value) {
  return SecureStore.setItemAsync(key, value);
}

export function removeValue(key) {
  return SecureStore.deleteItemAsync(key);
}

export function readPhotoBytes(uri) {
  return new File(uri).arrayBuffer();
}

export function storePhoto(uri, id) {
  const directory = new Directory(Paths.document, 'result-photos');
  directory.create({ idempotent: true, intermediates: true });
  const source = new File(uri);
  const copy = new File(directory, id + source.extension);
  source.copy(copy);
  return copy.uri;
}
