import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient, processLock } from '@supabase/supabase-js';
import { readValue, writeValue, removeValue, readPhotoBytes } from './localStorage';
import { empty } from './model';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishable = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const isWeb = Platform.OS === 'web';

export const supabase = url && publishable ? createClient(url, publishable, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: isWeb,
    lock: processLock,
    ...(isWeb ? {} : {
      storage: { getItem: readValue, setItem: writeValue, removeItem: removeValue },
    }),
  },
}) : null;

const bucket = 'wellness-result-photos';
const photoTypes = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif',
};
const allowedTypes = Object.values(photoTypes);

export async function uploadResultPhoto(userId, recordId, photo) {
  const extension = photo.uri.split(/[?#]/)[0].split('.').pop().toLowerCase();
  const type = allowedTypes.includes(photo.type) ? photo.type : photoTypes[extension] ?? 'image/jpeg';
  const suffix = Object.keys(photoTypes).find(key => photoTypes[key] === type);
  const path = userId + '/' + recordId + '.' + suffix;
  const bytes = await readPhotoBytes(photo.uri);
  if (!bytes.byteLength || bytes.byteLength > 8388608) throw new Error('invalid_photo_size');
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType: type });
  if (error) throw error;
  return path;
}

export async function photoLink(path) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function readAccountRecords(userId) {
  const state = { ...empty, tests: [], water: [], goals: {}, celebrated: {}, sleep: [] };
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from('wellness_records').select('kind,record_key,payload')
      .eq('owner_id', userId).order('kind').order('record_key').range(offset, offset + 499);
    if (error) throw error;
    for (const { kind, record_key: key, payload } of data) {
      if (kind === 'test') state.tests.push(payload);
      if (kind === 'water') state.water.push(payload);
      if (kind === 'sleep') state.sleep.push(payload);
      if (kind === 'goal') state.goals[key] = payload;
      if (kind === 'celebrated') state.celebrated[key] = payload;
      if (kind === 'cycle') state.cycle = payload;
      if (kind === 'mascot') state.mascot = payload;
    }
    if (data.length < 500) break;
    offset += data.length;
  }
  state.water.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return state;
}

function mapRecords(state) {
  const rows = [
    ...state.tests.map(record => ['test', record.id, record]),
    ...state.water.map(record => ['water', record.id, record]),
    ...state.sleep.map(record => ['sleep', record.date, record]),
    ...Object.entries(state.goals).map(([key, value]) => ['goal', key, value]),
    ...Object.entries(state.celebrated).map(([key, value]) => ['celebrated', key, value]),
    ['mascot', 'current', state.mascot],
  ];
  if (state.cycle) rows.push(['cycle', 'current', state.cycle]);
  return new Map(rows.map(([kind, record_key, payload]) => [
    kind + '/' + record_key, { kind, record_key, payload },
  ]));
}

export async function writeAccountRecords(userId, previous, next) {
  const before = mapRecords(previous);
  const after = mapRecords(next);
  const put_records = [];
  const remove_records = [];
  for (const [key, row] of after) {
    if (JSON.stringify(before.get(key)?.payload) !== JSON.stringify(row.payload)) put_records.push(row);
  }
  for (const [key, { kind, record_key }] of before) {
    if (!after.has(key)) remove_records.push({ kind, record_key });
  }
  if (!put_records.length && !remove_records.length) return;
  const { error } = await supabase.rpc('apply_wellness_changes', {
    expected_owner: userId, put_records, remove_records,
  });
  if (error) throw error;
}
