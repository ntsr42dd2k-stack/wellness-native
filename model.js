import { readValue, writeValue } from './localStorage';

const key = 'wellness.native.v1';
export const empty = { tests: [], water: [], goals: {}, celebrated: {}, cycle: null, mascot: true, sleep: [] };

export async function readRecords() {
  const raw = await readValue(key);
  return raw ? { ...empty, ...JSON.parse(raw) } : empty;
}

export function writeRecords(records) {
  return writeValue(key, JSON.stringify(records));
}

export function day(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function sleepDuration(bed, wake) {
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!clock.test(bed) || !clock.test(wake)) return null;
  const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const minutes = (toMinutes(wake) - toMinutes(bed) + 1440) % 1440;
  return minutes || null;
}

export function sleepSummary(records, today) {
  const end = Date.parse(today + 'T00:00:00Z');
  const start = new Date(end - 6 * 86400000).toISOString().slice(0, 10);
  const week = records.filter(record => record.date >= start && record.date <= today);
  if (!week.length) return { week, averageMinutes: null, averageQuality: null };
  return {
    week,
    averageMinutes: Math.round(week.reduce((sum, record) => sum + record.minutes, 0) / week.length),
    averageQuality: week.reduce((sum, record) => sum + record.quality, 0) / week.length,
  };
}

export function forecast(cycle, today) {
  if (!cycle) return [];
  const start = Date.parse(cycle.start + 'T00:00:00Z');
  const elapsed = (Date.parse(today + 'T00:00:00Z') - start) / 86400000;
  const first = Math.max(1, Math.ceil(elapsed / cycle.days));
  return [first, first + 1, first + 2].map(n =>
    new Date(start + n * cycle.days * 86400000).toISOString().slice(0, 10));
}

