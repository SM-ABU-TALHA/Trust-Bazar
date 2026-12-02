import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The suite runs against live Atlas; multi-login flows and parallel files
    // regularly exceed the 5 s default even when assertions are correct.
    // Multi-step flows can round-trip 30+ times, so allow a generous budget.
    testTimeout: 60_000,
    // beforeEach wipes every collection over the network, which alone can
    // exceed the 10 s default hook budget on a busy Atlas cluster.
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/services/**/*.ts'],
      reporter: ['text-summary', 'json-summary'],
      // PROMPT 21 gate: services line/statement coverage >= 80%. Function and
      // branch targets track the measured baseline so they still catch drift.
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 75,
        branches: 65,
      },
    },
  },
});
