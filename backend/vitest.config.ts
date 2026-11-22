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
  },
});
