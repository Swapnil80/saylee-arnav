import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  if (typeof localStorage !== 'undefined') localStorage.clear();
  if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
});

// Polyfill browser APIs missing in jsdom
if (typeof window !== 'undefined') {
  if (!window.scrollTo) {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  } else {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  }

  if (!URL.createObjectURL) {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
  } else {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:mock-preview-url');
  }

  if (!URL.revokeObjectURL) {
    URL.revokeObjectURL = vi.fn();
  }

  Object.defineProperty(window.navigator, 'vibrate', {
    configurable: true,
    writable: true,
    value: vi.fn(() => true),
  });

  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  }
}
