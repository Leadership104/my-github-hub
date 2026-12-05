/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { PERKS } from '../data';
import { perks as wanderPerks } from '../wander/data';

test('every Original Display perk connects directly to its listed HTTPS partner', () => {
  const expectedHosts: Record<string, string> = {
    'Hotels.com': 'www.hotels.com',
    Expedia: 'expedia.com',
    'Expedia Cruises': 'www.expedia.com',
    'Swan Bitcoin': 'www.swanbitcoin.com',
    'Fold Card': 'use.foldapp.com',
    Kinesis: 'kms.kinesis.money',
    Upside: 'upside.com',
  };

  expect(PERKS.map((perk) => perk.title)).toEqual(Object.keys(expectedHosts));
  for (const perk of PERKS) {
    const url = new URL(perk.url);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe(expectedHosts[perk.title]);
  }
});

test('every Wander Guide perk connects directly to its listed HTTPS partner', () => {
  const expectedHosts: Record<string, string> = {
    Kinesis: 'kms.kinesis.money',
    Swan: 'www.swanbitcoin.com',
    Fold: 'use.foldapp.com',
    Upside: 'upside.app.link',
  };

  expect(wanderPerks.map((perk) => perk.name)).toEqual(Object.keys(expectedHosts));
  for (const perk of wanderPerks) {
    const url = new URL(perk.link);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe(expectedHosts[perk.name]);
  }
});
