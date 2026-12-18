/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { offlineRegistrationAllowed } from './offlineApp';
test('offline app registration is only allowed on published sites, never a preview', () => {
  for (const host of ['id-preview--abc.lovable.app', 'preview-v2--abc.lovable.app', 'project--abc-dev.lovable.app', 'abc.lovableproject.com', 'beta.lovable.dev']) {
    expect(offlineRegistrationAllowed(host, true, false, '')).toBe(false);
  }
  expect(offlineRegistrationAllowed('kipita.com', true, false, '')).toBe(true);
  expect(offlineRegistrationAllowed('connect-me-home.lovable.app', true, false, '')).toBe(true);
  expect(offlineRegistrationAllowed('kipita.com', true, true, '')).toBe(false);
  expect(offlineRegistrationAllowed('localhost', false, false, '')).toBe(false);
  expect(offlineRegistrationAllowed('kipita.com', true, false, '?sw=off')).toBe(false);
});
