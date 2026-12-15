import { describe, expect, it } from 'vitest';
import {
  formatCountdown, formatPrice, formatReleaseWhen, inferCategory, inferColor, isStale, normKey, normalizeSize, parseQuery, sortSizes, t, tokenize,
} from '../src';

describe('Suchnormalisierung', () => {
  it('„6PM“, „6 pm“, „six pm“ ergeben denselben Markenschlüssel', () => {
    const keys = ['6PM', '6 pm', 'six pm', 'Six PM'].map((q) => parseQuery(q).brandCandidates[0]!.key);
    expect(new Set(keys).size).toBe(1);
    expect(normKey('Stüssy')).toBe(normKey('stussy'));
  });
  it('erkennt Kategorie und Farbe in kombinierten Anfragen', () => {
    const p = parseQuery('NOFS Tracksuit schwarz');
    expect(p.category).toBe('tracksuit');
    expect(p.color).toBe('black');
    expect(tokenize('Trainingsanzug  SCHWARZ')).toEqual(['trainingsanzug', 'schwarz']);
  });
});

describe('Taxonomie', () => {
  it('Größen werden normalisiert und sinnvoll sortiert', () => {
    expect(normalizeSize('xx-large')).toBe('XXL');
    expect(sortSizes(['XL', 'S', 'M', 'XXS', 'L'])).toEqual(['XXS', 'S', 'M', 'L', 'XL']);
  });
  it('leitet Kategorie und Farbe aus Shop-Daten ab', () => {
    expect(inferCategory('Hoodies', 'BOXY HOODIE BLACK')).toBe('hoodie');
    expect(inferCategory(null, 'Pegador Logo Beanie')).toBe('headwear');
    expect(inferColor('Track Jacket Navy').family).toBe('blue');
  });
});

describe('Formatierung', () => {
  it('Preise in EUR, unbekannt bleibt unbekannt', () => {
    expect(formatPrice(5990)?.replace(/\s/g, ' ')).toBe('59,90 €');
    expect(formatPrice(null)).toBeNull();
  });
  it('Drop-Zeit in Ortszeit, „Uhrzeit offen“ ohne bestätigte Zeit', () => {
    const confirmed = formatReleaseWhen({ release_date: '2026-12-19', release_at: '2026-12-19T09:00:00Z', time_confirmed: true }, 'Europe/Berlin');
    expect(confirmed.time).toMatch(/10:00/);
    const ny = formatReleaseWhen({ release_date: '2026-12-19', release_at: '2026-12-19T09:00:00Z', time_confirmed: true }, 'America/New_York');
    expect(ny.time).toMatch(/04:00/);
    expect(formatReleaseWhen({ release_date: '2026-12-19', release_at: null, time_confirmed: false }, 'Europe/Berlin').time).toBeNull();
  });
  it('Countdown und Datenfrische', () => {
    const now = new Date('2026-12-15T12:00:00Z');
    expect(formatCountdown('2026-12-16T13:01:05Z', 'de', now)).toMatch(/1/);
    expect(formatCountdown('2026-12-14T12:00:00Z', 'de', now)).toBeNull();
    expect(isStale('2026-12-14T00:00:00Z', 24, now)).toBe(true);
    expect(isStale('2026-12-15T11:00:00Z', 24, now)).toBe(false);
  });
  it('Englische Übersetzung ist vorbereitet', () => {
    expect(t('nav.calendar', 'de')).not.toBe(t('nav.calendar', 'en'));
  });
});
