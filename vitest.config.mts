import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'tests/unit/**/*.test.ts', 'apps/api/test/**/*.test.ts'],
    // property suites run 10,000 cases each (ROADMAP Phase 2)
    testTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      // Canvas painting needs a browser: covered by tests/e2e (editor, screenshots, perf), not unit tests.
      exclude: ['packages/render2d/src/renderer.ts', 'packages/render2d/src/theme.ts'],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});
