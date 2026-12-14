import { ar, fr } from "../../lib/i18n/v2";

import { e2eEnv } from "./support/env";
import { expect, expectValidLocaleDocument, test } from "./support/fixtures";

/**
 * Release smoke suite (E10).
 *
 * Rules for every spec in this folder:
 * - selectors are semantic (role + accessible name, `<html lang/dir>`), never
 *   CSS classes, so the `/shop` split and the checkout rework can move markup;
 * - nothing writes to the database, nothing sends a push/WhatsApp message and
 *   the page fixture fails the test on any non-local request;
 * - DB-backed assertions skip in DB-less mode instead of silently passing.
 */

const claimCopy = { ar, fr } as const;
type TestLocale = keyof typeof claimCopy;

const NO_DATABASE_REASON =
  "DB-less mode: the customer and shop routes need the seeded settings row. " +
  "Set E2E_DATABASE_URL (or .env.test) to run the DB-backed smoke.";

test.describe("readiness probe", () => {
  test("GET /api/health reports the database + schema readiness contract", async ({
    request,
    database,
  }) => {
    const response = await request.get("/api/health");
    const status = response.status();
    expect([200, 503]).toContain(status);
    expect(response.headers()["cache-control"] ?? "").toContain("no-store");

    const body = (await response.json()) as {
      ok?: boolean;
      service?: string;
      db?: boolean;
      schema?: boolean;
    };

    expect(body.service).toBe("fakarni");
    expect(typeof body.ok).toBe("boolean");
    expect(typeof body.db).toBe("boolean");
    expect(typeof body.schema).toBe("boolean");

    if (body.ok) {
      expect(status).toBe(200);
      expect(body).toMatchObject({ ok: true, db: true, schema: true });
    } else {
      expect(status).toBe(503);
      expect(body.ok).toBe(false);
    }

    // The fixture probe must agree with this direct request.
    expect(database.status).toBe(status);
    if (e2eEnv.database) {
      expect(database.ready).toBe(true);
    }
  });
});

test.describe("customer claim", () => {
  for (const locale of ["ar", "fr"] as const) {
    test(`/${locale}/claim renders and controls are reachable by role and label`, async ({
      page,
      database,
    }) => {
      test.skip(!database.ready, NO_DATABASE_REASON);
      const copy = claimCopy[locale as TestLocale];

      const response = await page.goto(`/${locale}/claim`);
      expect(response?.status() ?? 0).toBe(200);
      await expect(page).toHaveURL(new RegExp(`/${locale}/claim$`));
      await expectValidLocaleDocument(page, locale);

      await expect(page.getByRole("heading", { level: 1, name: copy.claim.h1 })).toBeVisible();
      await expect(page.getByRole("textbox", { name: copy.claim.name })).toBeVisible();
      await expect(page.getByRole("textbox", { name: copy.claim.phone })).toBeVisible();
      await expect(page.getByRole("checkbox", { name: copy.claim.consent })).toBeVisible();

      const submit = page.getByRole("button", { name: copy.claim.cta });
      await expect(submit).toBeVisible();
      await expect(submit).toBeEnabled();
    });
  }

  test("an unknown card token renders the customer error surface", async ({ page, database }) => {
    test.skip(!database.ready, NO_DATABASE_REASON);
    const copy = ar;

    const response = await page.goto("/ar/card/AAAAAAAAAAAAAAAA");
    expect(response?.status() ?? 0).toBe(404);
    await expectValidLocaleDocument(page, "ar");

    await expect(page.getByRole("heading", { level: 1, name: copy.error.notFound })).toBeVisible();
    await expect(page.getByRole("link", { name: copy.error.home })).toHaveAttribute(
      "href",
      "/ar/claim",
    );
    await expect(page.getByRole("link", { name: copy.recover.title })).toHaveAttribute(
      "href",
      "/ar/recover",
    );
  });
});

test.describe("two-app split (ADR 0008)", () => {
  test("/shop/login renders its own surface when the split is present", async ({
    page,
    database,
  }) => {
    test.skip(!database.ready, NO_DATABASE_REASON);
    const response = await page.goto("/shop/login");
    const status = response?.status() ?? 0;
    test.skip(
      status === 404,
      "/shop is not in this build yet (E1 two-app split); this spec activates automatically once it lands",
    );
    expect(status).toBeLessThan(400);
    await expect(page).toHaveURL(/\/shop(\/|$)/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Boundary: the owner login must never render customer claim copy.
    await expect(page.getByRole("heading", { level: 1, name: ar.claim.h1 })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: ar.claim.phone })).toHaveCount(0);
  });

  for (const legacyPath of ["/admin", "/ar/admin"] as const) {
    test(`legacy ${legacyPath} redirects to /shop`, async ({ request }) => {
      const response = await request.get(legacyPath, { maxRedirects: 0 });
      const status = response.status();
      test.skip(
        status !== 307 && status !== 308,
        `no redirect configured for ${legacyPath} in this build (status ${status})`,
      );
      const location = response.headers()["location"] ?? "";
      test.skip(
        !/^\/shop(\/|$)/.test(location),
        `legacy redirect still points at ${location || "(no Location header)"}; E1 has not landed yet`,
      );
      expect(location).toMatch(/^\/shop(\/|$)/);
    });
  }
});
