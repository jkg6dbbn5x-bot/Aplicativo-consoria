import { expect, test } from "@playwright/test";

// Fluxo principal num banco vazio: cria o administrador, gera o plano de 30 dias,
// aprova, cria um criativo e confere a arte em JPEG que vai para o Instagram.
test.describe.configure({ mode: "serial" });

const EMAIL = `admin-${Date.now()}@teste.com.br`;
const PASSWORD = "senha-de-teste-123";

test("primeiro acesso cria o administrador", async ({ page }) => {
  await page.goto("/");
  if (!page.url().includes("/setup")) test.skip(true, "Banco já configurado; rode num banco vazio.");
  await page.fill("#name", "Teste Automático");
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.fill("#city", "Campinas");
  await page.fill("#uf", "SP");
  await page.fill("#whatsapp", "(19) 99999-0000");
  await page.click("button[type=submit]");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: /Teste!/ })).toBeVisible();
});

test("planejamento, aprovação, criativo e arte", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/planejamento");
  await page.getByRole("button", { name: /Gerar 30 dias de conteúdo/ }).click();
  await expect(page.locator(".plan-row").first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Aprovar e agendar" }).click();
  await expect(page.getByText("✓ Aprovado")).toBeVisible();

  await page.goto("/app/criativos");
  await page.getByRole("button", { name: "Testar filtro de conformidade" }).click();
  await expect(page.getByText("Bloqueado pelo filtro de conformidade")).toBeVisible();
  await page.getByRole("button", { name: /Gerar outra/ }).click();
  await expect(page.getByText("Legenda aprovada no filtro de conformidade.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Agendar publicação" }).click();
  await page.getByRole("button", { name: "Confirmar agendamento" }).click();
  await expect(page).toHaveURL(/post=/, { timeout: 20_000 });

  const id = new URL(page.url()).searchParams.get("post");
  const art = await page.request.get(`/api/art/${id}`);
  expect(art.status()).toBe(200);
  expect(art.headers()["content-type"]).toBe("image/jpeg");
});

test("agendador exige o segredo", async ({ request }) => {
  const res = await request.post("/api/cron/tick");
  expect(res.status()).toBe(401);
});
