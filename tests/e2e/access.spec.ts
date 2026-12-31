import { expect, test } from "@playwright/test";
import { ADMIN, CUSTOMER, login } from "./helpers";

test("visitors are sent to log in, and APIs answer 401", async ({ page, request }) => {
  for (const p of ["/account", "/admin", "/basket", "/checkout", "/admin/orders"]) {
    await page.goto(p);
    expect(page.url()).toContain("/login?next=");
  }
  for (const p of [
    "/api/orders",
    "/api/designs",
    "/api/admin/orders",
    "/api/admin/reports",
    "/api/notifications",
  ])
    expect((await request.get(p)).status(), p).toBe(401);
});
test("customers cannot open the console or any admin API", async ({ page }) => {
  await login(page, CUSTOMER);
  await page.goto("/admin");
  expect(page.url()).toContain("/login?next=%2Fadmin");
  await expect(page.getByRole("heading", { name: "Admin log in" })).toBeVisible();
  await expect(page.getByText(/which is a customer account/)).toBeVisible();
  const id = "11111111-1111-4111-8111-111111111111";
  for (const p of [
    "orders",
    "customers",
    "reports",
    "reports/export",
    `files/${id}`,
    `customers/${id}`,
    `emails/${id}`,
  ])
    expect((await page.request.get(`/api/admin/${p}`)).status(), p).toBe(403);
  for (const p of [
    "products",
    "categories",
    "materials",
    "templates",
    `orders/${id}/stage`,
    `orders/${id}/archive`,
    `items/${id}/proof`,
    `items/${id}/generate`,
    `items/${id}/csv`,
  ])
    expect((await page.request.post(`/api/admin/${p}`, { data: {} })).status(), p).toBe(403);
  for (const p of ["pricing", "settings"])
    expect((await page.request.put(`/api/admin/${p}`, { data: {} })).status(), p).toBe(403);
});
test("cross-site writes, bad bodies and wrong passwords are refused", async ({ request }) => {
  expect(
    (await request.post("/api/auth/logout", { headers: { origin: "https://evil.test" } })).status(),
  ).toBe(403);
  const bad = await request.post("/api/auth/login", { data: { email: "nope" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error.details.fields).toHaveProperty("email");
  const wrong = await request.post("/api/auth/login", {
    data: { email: CUSTOMER.email, password: "wrong-password" },
  });
  const ghost = await request.post("/api/auth/login", {
    data: { email: "ghost@example.test", password: "wrong-password" },
  });
  expect([wrong.status(), ghost.status()]).toEqual([401, 401]);
  expect((await wrong.json()).error.message).toBe((await ghost.json()).error.message);
});
test("the server prices for itself and ignores the browser", async ({ request }) => {
  const { data } = await (await request.get("/api/products/custom-labels")).json();
  const p = data.product;
  const config = {
    width: 100,
    height: 70,
    materialId: p.materials[0].id,
    orientation: "landscape",
    quantity: 25,
    options: { shape: "rounded", finish: "none" },
  };
  const q = await (
    await request.post("/api/pricing/quote", { data: { productId: p.id, config, total_minor: 1 } })
  ).json();
  expect(q.data.price.total_minor).toBe(1800);
  expect(
    (
      await request.post("/api/pricing/quote", {
        data: { productId: p.id, config: { ...config, width: 5000 } },
      })
    ).status(),
  ).toBe(400);
});
test("a forgotten password can be reset once", async ({ page, browser }) => {
  await page.request.post("/api/auth/register", {
    data: { full_name: "Reset Me", email: "reset@example.test", password: "first-password-1" },
  });
  await page.request.post("/api/auth/logout");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("reset@example.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("no email was sent")).toBeVisible();
  const admin = await (await browser.newContext()).newPage();
  await login(admin, ADMIN);
  await admin.goto("/admin/emails");
  const row = admin.getByRole("row", { name: /Reset your Proofkiln password/ }).first();
  await expect(row).toContainText("Logged, not sent");
  await row.getByRole("button", { name: "Preview" }).click();
  const link = (await admin.frameLocator("iframe").getByRole("link").getAttribute("href"))!;
  // Another device is logged in to the account all along.
  const phone = await (await browser.newContext()).newPage();
  await login(phone, { email: "reset@example.test", password: "first-password-1" });

  // Opening the link shows one form for one account, and is not a login.
  const loggedOut = async () => {
    expect((await page.request.get("/api/profile")).status()).toBe(401);
    expect((await page.request.get("/api/orders")).status()).toBe(401);
  };
  await page.goto(link);
  await expect(page).toHaveURL(/\/new-password$/);
  await expect(page.getByText("For reset@example.test")).toBeVisible();
  await expect(page.getByRole("link")).toHaveCount(2); // skip link and logo only
  await loggedOut();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=/);

  // Typing without pressing the button changes nothing, and cancelling gives the link up.
  await page.goto("/new-password");
  await page.getByLabel("New password", { exact: true }).fill("typed-not-sent-1");
  await page.getByRole("button", { name: "Cancel, keep my old password" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loggedOut();
  expect((await phone.request.get("/api/profile")).status()).toBe(200);
  await page.goto("/new-password");
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  // The same link a second time.
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?error=link/);

  // A new link, used properly.
  await page.request.post("/api/auth/forgot", { data: { email: "reset@example.test" } });
  await admin.reload();
  await row.getByRole("button", { name: "Preview" }).click();
  const second = (await admin.frameLocator("iframe").getByRole("link").getAttribute("href"))!;
  expect(second).not.toBe(link);
  await page.goto(second);
  await page.getByLabel("New password", { exact: true }).fill("second-password-2");
  await page.getByLabel("Repeat new password").fill("second-password-3");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("This does not match the new password")).toBeVisible();
  await page.getByLabel("Repeat new password").fill("second-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("heading", { name: "Password changed" })).toBeVisible();
  await loggedOut();
  // The other device is out at once, the old password is dead, and the permission is spent.
  expect((await phone.request.get("/api/profile")).status()).toBe(401);
  const attempt = (password: string) =>
    page.request.post("/api/auth/login", { data: { email: "reset@example.test", password } });
  expect((await attempt("first-password-1")).status()).toBe(401);
  expect(
    (await page.request.post("/api/auth/reset", { data: { password: "third-password-3" } })).status(),
  ).toBe(400);
  await login(page, { email: "reset@example.test", password: "second-password-2" });
});
test("changing a password needs the current one and logs other devices out", async ({ page, browser }) => {
  await page.request.post("/api/auth/register", {
    data: { full_name: "Change Me", email: "change@example.test", password: "first-password-1" },
  });
  const phone = await (await browser.newContext()).newPage();
  await login(phone, { email: "change@example.test", password: "first-password-1" });
  await page.goto("/account/profile");
  await page.getByRole("link", { name: "Change password" }).click();
  const fill = async (current: string, next: string) => {
    await page.getByLabel("Current password").fill(current);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("Repeat new password").fill(next);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  await fill("wrong-password-1", "second-password-2");
  await expect(page.getByText("That is not your current password")).toBeVisible();
  expect((await phone.request.get("/api/profile")).status()).toBe(200);
  await fill("first-password-1", "second-password-2");
  await expect(page.getByText(/Other devices are logged out/)).toBeVisible();
  await expect(page).toHaveURL(/\/account\/profile/);
  expect((await phone.request.get("/api/profile")).status()).toBe(401);
  expect((await page.request.get("/api/profile")).status()).toBe(200);
});
test("an administrator can change a price, add a product and suspend a customer", async ({
  page,
  browser,
}) => {
  await login(page, ADMIN);
  await page.goto("/admin/pricing");
  await page.getByLabel("Product", { exact: true }).selectOption({ label: "Laser-Cut Tags" });
  await page.getByLabel("Setup per order").fill("50");
  await page.getByRole("button", { name: "Save pricing" }).click();
  await expect(page.getByText(/Pricing saved/)).toBeVisible();
  await page.goto("/product/laser-cut-tags");
  await expect(page.getByRole("region", { name: "Price" })).toContainText("£50.00");
  await page.goto("/admin/products/new");
  await page.getByLabel("Name", { exact: true }).fill("Beer Mats");
  await page.getByLabel("Status").selectOption("active");
  await page.getByLabel("Recycled card", { exact: true }).check();
  await page.getByLabel("Recycled card price per square metre").fill("12");
  await page.getByLabel(/Base price per piece/).fill("0.1");
  const png = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 600;
      const x = c.getContext("2d")!;
      x.fillStyle = "#c58a50";
      x.fillRect(0, 0, 800, 600);
      return c.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "mats.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Current picture")).toBeVisible();
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}/);
  await page.goto("/product/beer-mats");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beer Mats");
  await expect
    .poll(() => page.getByAltText("Beer Mats").evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(300);
  await page.request.post("/api/auth/register", {
    data: { full_name: "Bad Actor", email: "bad@example.test", password: "first-password-1" },
  });
  const bad = await browser.newContext();
  const b = await bad.newPage();
  await login(b, { email: "bad@example.test", password: "first-password-1" });
  await login(page, ADMIN);
  await page.goto("/admin/customers?q=bad%40example");
  await page.getByRole("link", { name: "Bad Actor" }).click();
  await page.getByRole("button", { name: "Suspend account" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Suspend account" }).click();
  await expect(page.getByText("Account suspended")).toBeVisible();
  await b.goto("/account");
  expect(b.url()).toContain("/login");
  expect(
    (
      await b.request.post("/api/auth/login", {
        data: { email: "bad@example.test", password: "first-password-1" },
      })
    ).status(),
  ).toBe(403);
});
test("the login page explains what happened to an email link", async ({ page }) => {
  await page.goto("/login?confirmed=1");
  await expect(page.getByText("Your email is confirmed")).toBeVisible();
  await page.goto("/login?error=browser");
  await expect(page.getByText(/same browser where you asked/)).toBeVisible();
  await page.goto("/login?error=link");
  await expect(page.getByText(/may already be confirmed/)).toBeVisible();
});
test("a typed password can be shown and hidden", async ({ page }) => {
  for (const [path, label] of [
    ["/login", "Password"],
    ["/register", "Password"],
  ]) {
    await page.goto(path);
    const box = page.getByLabel(label, { exact: true });
    await box.fill("correct-horse-1");
    await expect(box).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show what you typed" }).first().click();
    await expect(box).toHaveAttribute("type", "text");
    await expect(box).toHaveValue("correct-horse-1");
    await page.getByRole("button", { name: "Hide what you typed" }).click();
    await expect(box).toHaveAttribute("type", "password");
  }
});
test("the admin login turns customers away without logging them in", async ({ page }) => {
  await page.goto("/admin");
  const enter = async (who: { email: string; password: string }) => {
    await page.getByLabel("Email").fill(who.email);
    await page.getByLabel("Password", { exact: true }).fill(who.password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  };
  await enter(CUSTOMER);
  await expect(page.getByText("This is not an administrator account")).toBeVisible();
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
  expect((await page.request.get("/api/profile")).status()).toBe(401);
  // A wrong password gets the usual answer, so this page does not reveal which accounts exist.
  await enter({ ...CUSTOMER, password: "wrong-password-1" });
  await expect(page.getByText("Email or password is incorrect")).toBeVisible();
  await enter(ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});
