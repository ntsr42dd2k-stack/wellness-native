const previewPrefix = 'wellness.preview.';

export async function readValue(key) {
  return localStorage.getItem(previewPrefix + key);
}

export async function writeValue(key, value) {
  localStorage.setItem(previewPrefix + key, value);
}

export async function removeValue(key) {
  localStorage.removeItem(previewPrefix + key);
}

export async function readPhotoBytes(uri) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read selected image');
  return response.arrayBuffer();
}

export async function storePhoto(uri) {
  if (uri.startsWith('data:')) return uri;
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read selected image');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}
