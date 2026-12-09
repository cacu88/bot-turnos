import { defineConfig, devices } from "@playwright/test";
import { PANEL_PASSWORD } from "./e2e/data.ts";

// Pruebas de pantalla (npm run test:e2e): abren el panel en un navegador invisible
// con tamaño de celular, tocan botones y revisan lo que se ve.
// Usan su PROPIA base (e2e/.tmp/e2e.db), nunca local.db ni Turso, y Telegram apagado.
const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // una sola base: las pruebas van en orden
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"], // celular Android (Chromium): el dueño lo va a usar desde el teléfono
    locale: "es-UY",
    timezoneId: "America/Montevideo",
    trace: "retain-on-failure",
  },
  webServer: {
    // Primero arma la base de prueba y después levanta la app.
    command: `node e2e/seed.ts && next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/panel/login`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: "file:e2e/.tmp/e2e.db",
      DATABASE_AUTH_TOKEN: "",
      PANEL_PASSWORD,
      TELEGRAM_BOT_TOKEN: "", // sin Telegram: los avisos fallan a propósito (y no sale nada real)
      TELEGRAM_BOT_USERNAME: "bot_de_prueba", // solo para que la landing muestre sus botones
      GEMINI_API_KEY: "",
      OWNER_CHAT_ID: "",
    },
  },
});
