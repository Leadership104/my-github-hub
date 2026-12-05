/// <reference types="bun" />
import { expect, test } from 'bun:test';

// Run against a temporary signed-in test account, never a real user's links.
const token = process.env.KIPITA_LINK_TEST_TOKEN;
const base = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const integration = token && base && key ? test : test.skip;

async function request(method: string, query = '', body?: object) {
  if (!token || !base || !key) throw new Error('Temporary test session required');
  return fetch(`${base}/rest/v1/user_links${query}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

integration('owners can correct a saved shortcut name and address', async () => {
  const created = await request('POST', '', { title: 'Link correction test', url: 'https://example.com/typo' });
  expect(created.ok).toBe(true);
  const [link] = await created.json();
  try {
    const updated = await request('PATCH', `?id=eq.${link.id}`, { title: 'Corrected link', url: 'https://example.com/correct' });
    expect(updated.ok).toBe(true);
    const [saved] = await updated.json();
    expect(saved.title).toBe('Corrected link');
    expect(saved.url).toBe('https://example.com/correct');
    const read = await request('GET', `?id=eq.${link.id}`);
    expect((await read.json())[0].url).toBe('https://example.com/correct');
  } finally {
    expect((await request('DELETE', `?id=eq.${link.id}`)).ok).toBe(true);
  }
});

integration('editing cannot transfer a shortcut to another account', async () => {
  const created = await request('POST', '', { title: 'Ownership test', url: 'https://example.com' });
  expect(created.ok).toBe(true);
  const [link] = await created.json();
  try {
    const updated = await request('PATCH', `?id=eq.${link.id}`, { user_id: '00000000-0000-4000-8000-000000000001' });
    expect(updated.status).toBe(403);
    const read = await request('GET', `?id=eq.${link.id}`);
    expect((await read.json())[0].user_id).toBe(link.user_id);
  } finally {
    expect((await request('DELETE', `?id=eq.${link.id}`)).ok).toBe(true);
  }
});