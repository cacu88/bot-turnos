import { expect, test } from "@playwright/test";
import { PANEL_PASSWORD } from "./data.ts";

test("la landing muestra la conversación de ejemplo y lleva al panel demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tus clientes reservan solos, las 24 horas.");
  await expect(page.getByRole("figure", { name: "Conversación de ejemplo con el bot" })).toContainText("¿Lo confirmo?");
  await page.getByRole("link", { name: "Ver panel de ejemplo" }).click();
  await expect(page).toHaveURL(/\/panel\/demo$/);
  await expect(page.getByText("Panel de ejemplo con datos inventados")).toBeVisible();
});

test("desde 'Acceso dueño' se entra con la contraseña una sola vez", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Acceso dueño" }).click();
  await expect(page).toHaveURL(/\/panel\/login$/);
  await page.getByLabel("Contraseña", { exact: true }).fill(PANEL_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
  await expect(page.getByLabel("Contraseña", { exact: true })).toBeHidden();
  // Al salir, "atrás" no vuelve a mostrar la agenda.
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/panel\/login$/);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Salir" })).toBeHidden();
});

test("el panel demo se ve sin login y sus botones no cambian nada", async ({ page }) => {
  await page.goto("/panel/demo");
  await expect(page.getByRole("heading", { name: /^Hoy,/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Salir" })).toHaveCount(0);
  // El primer día abierto (hoy o el siguiente) siempre tiene turnos por confirmar.
  await page.getByRole("link", { name: /turnos?$/ }).first().click();
  await page.waitForURL(/dia=/);
  await expect(page.getByText("Sin confirmar").first()).toBeVisible();
  const confirm = page.getByRole("button", { name: "Confirmar" }).first();
  await expect(confirm).toBeVisible();
  const url = page.url();
  const pending = await page.getByText("Sin confirmar").count();
  page.once("dialog", (d) => {
    expect(d.message()).toContain("panel de ejemplo");
    void d.accept();
  });
  await confirm.click();
  await expect(page).toHaveURL(url);
  await expect(page.getByText("Sin confirmar")).toHaveCount(pending);
});

test("del login se puede ir al panel de ejemplo", async ({ page }) => {
  await page.goto("/panel/login");
  await page.getByRole("link", { name: "Ver panel de ejemplo" }).click();
  await expect(page).toHaveURL(/\/panel\/demo$/);
});

test("la política de privacidad se llega desde el pie de la landing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Privacidad" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
  await expect(page.getByText("Las conversaciones se borran solas a los 30 días.")).toBeVisible();
});
