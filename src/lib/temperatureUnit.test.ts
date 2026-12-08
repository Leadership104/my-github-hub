/// <reference types="bun" />
import { afterEach, expect, test } from 'bun:test';
import { formatTemperature, getTemperatureUnit, setTemperatureUnit } from './temperatureUnit';

const originalWindow = globalThis.window;
afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true });
});

function fakeWindow() {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
}

test('the selected Fahrenheit preference remains saved on the device', () => {
  fakeWindow();
  setTemperatureUnit('F');
  expect(getTemperatureUnit()).toBe('F');
  setTemperatureUnit('C');
  expect(getTemperatureUnit()).toBe('C');
  setTemperatureUnit('F');
  expect(getTemperatureUnit()).toBe('F');
});

test('Celsius values convert to the selected Fahrenheit display', () => {
  expect(formatTemperature(0, 'C')).toBe('0°C');
  expect(formatTemperature(0, 'F')).toBe('32°F');
  expect(formatTemperature(100, 'F')).toBe('212°F');
});
