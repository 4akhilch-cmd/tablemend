/**
 * @file Vitest configuration: unit tests (node) plus component tests (jsdom),
 * with enforced v8 coverage on the logic (core, lib, hooks). Screens are covered by Playwright.
 * Component test files opt into jsdom with a `@vitest-environment jsdom` docblock.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const STRICT_THRESHOLD = {
  statements: 95,
  branches: 95,
  functions: 95,
  lines: 95,
} as const;

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts', 'src/lib/**/*.ts', 'src/hooks/useTableStore.ts'],
      exclude: ['src/core/types.ts'],
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      thresholds: STRICT_THRESHOLD,
    },
  },
});
