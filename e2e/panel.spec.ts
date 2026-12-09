import { expect, test, type Page } from "@playwright/test";
import { PANEL_PASSWORD } from "./data.ts";

// El panel del dueño, de punta a punta, como lo usaría desde el celular.
// Las pruebas van en orden y comparten la base de e2e/seed.ts.

async function login(page: Page) {
  await page.goto("/panel/login");
  await page.getByLabel("Contraseña", { exact: true }).fill(PANEL_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/panel$/);
}

// Va al día de mañana con la flecha (ahí están los turnos de la base de prueba).
async function goToTomorrow(page: Page) {
  await page.getByRole("link", { name: "Día siguiente" }).click();
  await expect(page.getByText("Ana")).toBeVisible();
}

test("sin login, el panel manda al login y no muestra turnos", async ({ page }) => {
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/panel\/login$/);
  await expect(page.getByText("Ana")).toHaveCount(0);
});

test("contraseña incorrecta: avisa, marca el campo y no entra", async ({ page }) => {
  await page.goto("/panel/login");
  const field = page.getByLabel("Contraseña", { exact: true });
  await field.fill("no-es-la-clave");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Contraseña incorrecta." })).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/panel\/login$/);
});

test("el ojo muestra y oculta la contraseña", async ({ page }) => {
  await page.goto("/panel/login");
  const field = page.getByLabel("Contraseña", { exact: true });
  await field.fill("secreta");
  await expect(field).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await expect(field).toHaveAttribute("type", "password");
});

test("'Volver al sitio' lleva a la página principal", async ({ page }) => {
  await page.goto("/panel/login");
  await page.getByRole("link", { name: "← Volver al sitio" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("entra y ve la agenda de mañana con quién confirmó", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: /^Hoy, / })).toBeVisible();
  await goToTomorrow(page);
  const ana = page.getByRole("listitem").filter({ hasText: "Ana" });
  await expect(ana).toContainText("10:00");
  await expect(ana).toContainText("Confirmado");
  await expect(page.getByRole("listitem").filter({ hasText: "Beto" })).toContainText("Sin confirmar");
  await expect(ana).toContainText("$U 450");
  await expect(ana.getByRole("button", { name: "Confirmar" })).toHaveCount(0); // ya confirmó
  // Números del día: 2 cortes de $U 450, 1 confirmado.
  await expect(page.getByText("1/2")).toBeVisible();
  await expect(page.getByText("$U 900")).toBeVisible();
  await page.screenshot({ path: "test-results/panel-manana.png", fullPage: true });
  await page.getByRole("link", { name: "Volver a hoy" }).click();
  await expect(page.getByRole("heading", { name: /^Hoy, / })).toBeVisible();
});

test("confirmar un turno a mano (el cliente avisó por teléfono)", async ({ page }) => {
  await login(page);
  await goToTomorrow(page);
  const beto = page.getByRole("listitem").filter({ hasText: "Beto" });
  await beto.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("status")).toHaveText("Turno marcado como confirmado.");
  await expect(beto).toContainText("Confirmado");
  await expect(beto.getByRole("button", { name: "Confirmar" })).toHaveCount(0);
  await expect(page.getByText("2/2")).toBeVisible();
});

test("cancelar pide confirmación: si dice que no, no pasa nada", async ({ page }) => {
  await login(page);
  await goToTomorrow(page);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("listitem").filter({ hasText: "Beto" }).getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByText("Beto")).toBeVisible();
});

test("cancelar un turno: desaparece y avisa que no se pudo notificar (Telegram apagado)", async ({ page }) => {
  await login(page);
  await goToTomorrow(page);
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("Beto a las 11:00");
    return dialog.accept();
  });
  await page.getByRole("listitem").filter({ hasText: "Beto" }).getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("status")).toContainText("no se le pudo avisar al cliente");
  await expect(page.getByText("Beto")).toHaveCount(0);
  await expect(page.getByText("Ana")).toBeVisible(); // los demás siguen
});

test("bloquear un día con turnos: avisa cuántos hay, se marca en la semana y se puede desbloquear", async ({ page }) => {
  await login(page);
  // Mañana, en formato YYYY-MM-DD de Uruguay (el mismo que usa el panel).
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(Date.now() + 24 * 3_600_000);
  await page.getByLabel("Día", { exact: true }).fill(tomorrow);
  await page.getByLabel("Motivo (opcional)").fill("Feriado de prueba");
  await page.getByRole("button", { name: "Bloquear" }).click();
  await expect(page.getByText(/ya hay 1 turno reservado/)).toBeVisible(); // Ana (Beto ya se canceló)
  const card = page.getByRole("link", { name: /🚫/ });
  await expect(card).toContainText("1 turno");
  const row = page.getByRole("listitem").filter({ hasText: "Feriado de prueba" });
  await row.getByRole("button", { name: "Desbloquear" }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByRole("link", { name: /🚫/ })).toHaveCount(0);
});

test("salir: cierra la sesión y el panel vuelve a pedir contraseña", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/panel\/login$/);
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/panel\/login$/);
});
