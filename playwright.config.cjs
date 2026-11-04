const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:1421' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1200, height: 900 }, ...(process.env.PURE_TEST_CHROME ? { channel: 'chrome' } : {}) } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', ...(process.env.PURE_TEST_CHROME ? { channel: 'chrome' } : {}) } },
  ],
  webServer: { command: 'python3 -m http.server 1421 --bind 127.0.0.1', url: 'http://127.0.0.1:1421', reuseExistingServer: false },
});
