/** Names in a sentence and with their number (directive of 2027-01-01, sections 7 and 77). */
import { expect, it } from 'vitest';
import { DEVICE_DEFS, FURNITURE_DEFS, OPENING_DEFS, counted, inText } from '../src/v4/index.js';

it('keeps abbreviations and units', () => {
  expect(['GFCI outlet', 'Smoke and CO alarm', 'Range outlet, 240 V', 'TV stand', 'Wi-Fi access point', 'Electrical panel'].map(inText)).toEqual(['GFCI outlet', 'smoke and CO alarm', 'range outlet, 240 V', 'TV stand', 'Wi-Fi access point', 'electrical panel']);
});
it('says a and an small', () => expect([inText('A reserve for surprises'), inText('A frame, two sides')]).toEqual(['a reserve for surprises', 'a frame, two sides']));
it('counts the noun and leaves what follows it', () => {
  expect(counted(1, 'Outlet')).toBe('1 outlet');
  expect(counted(10, 'Outlet')).toBe('10 outlets');
  expect(counted(2, 'Three-way switch')).toBe('2 three-way switches');
  expect(counted(3, 'Smoke and CO alarm')).toBe('3 smoke and CO alarms');
  expect(counted(2, 'Outdoor outlet (weatherproof GFCI)')).toBe('2 outdoor outlets (weatherproof GFCI)');
  expect(counted(2, 'Ceiling fan with light')).toBe('2 ceiling fans with light');
  expect(counted(2, 'Storage shelves')).toBe('2 storage shelves');
  expect(counted(2, 'Bookshelf')).toBe('2 bookshelves');
  expect(counted(2, 'Battery')).toBe('2 batteries');
});
it('every label of the library still says the same words', () => {
  for (const { label } of [...Object.values(DEVICE_DEFS), ...Object.values(FURNITURE_DEFS), ...Object.values(OPENING_DEFS)]) {
    expect(inText(label).toLowerCase()).toBe(label.toLowerCase());
    expect(counted(2, label)).toMatch(/^2 \S/);
  }
});
