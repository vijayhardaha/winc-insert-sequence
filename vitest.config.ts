/**
 * ======================================================================
 * Vitest Configuration
 * ======================================================================
 * Purpose: Defines test execution and coverage for the Winc
 *          insert-sequence plugin source.
 * Docs:    https://vitest.dev/config/
 * ======================================================================
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // ---- Test Runtime ----
  test: {
    // Node environment for the plugin runtime and JSON-RPC client.
    environment: 'node',

    // Reuse the module graph between test files. The plugin modules are
    // deterministic, and this keeps cold starts fast.
    isolate: false,

    // Generous per-test budget for coverage instrumentation.
    testTimeout: 20000,

    // Register shared test setup logic before each file runs.
    setupFiles: ['./vitest.setup.ts'],

    // Expose describe, it, expect and vi globally.
    globals: true,

    // Discover test files for the Winc plugins.
    include: ['plugins/**/test/**/*.test.ts'],

    // ---- Coverage ----
    coverage: {
      // Use V8 native instrumentation for coverage collection.
      provider: 'v8',

      // Generate terminal, machine-readable and browsable reports.
      reporter: ['text', 'json', 'html'],

      // Measure the plugin source files.
      include: ['plugins/**/src/**/*.ts'],

      // Enforce full coverage for the plugin source.
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },

      // Exclude thin CLI entry points, declarations and test files.
      exclude: [
        'node_modules/',
        'plugins/**/src/main.ts',
        'plugins/**/src/**/types.ts',
        '**/*.d.ts',
        '**/*.test.ts',
        'vitest.config.ts',
        'vitest.setup.ts',
        '**/dist/',
        '**/build/',
      ],
    },
  },
});
