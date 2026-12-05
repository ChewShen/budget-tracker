import { defineConfig, devices } from "@playwright/test";

// Browser tests (e2e/): the main flows clicked through in demo mode ("Try the demo"), on a phone-sized
// screen. Demo mode keeps everything in memory, so no database, accounts or secrets are needed; the
// Supabase settings are placeholders, as in the CI build. `npm run e2e` builds and starts the app.
const PORT = 3200;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    // Dates in the app are Malaysian, like its users.
    timezoneId: "Asia/Kuala_Lumpur",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://placeholder.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "placeholder-anon-key",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
