import { defineConfig } from "drizzle-kit";

// Dónde está el esquema y a qué base conectarse (archivo local o Turso).
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: process.env.DATABASE_URL || "file:local.db",
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  },
});
