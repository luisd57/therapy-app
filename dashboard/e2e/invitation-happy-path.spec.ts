import {
  test,
  expect,
  type BrowserContext,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightWorkerArgs,
} from '@playwright/test';
import {
  PATIENT_PASSWORD,
  fetchLatestTokenFor,
  inviteFromDialog,
  loginAsPatient,
  registerPatient,
  uniqueEmail,
} from './fixtures/helpers';

test('happy path: therapist invites → patient registers → row flips to used after refresh', async ({
  page,
  browser,
  request,
}: PlaywrightTestArgs & PlaywrightWorkerArgs): Promise<void> => {
  // `page` is pre-authenticated as the therapist via storageState (globalSetup).
  const patientEmail: string = uniqueEmail('verify-patient');
  const patientName: string = 'E2E Verify Patient';

  await inviteFromDialog(page, patientEmail, patientName);
  await expect(page.getByRole('row').filter({ hasText: patientEmail }).first()).toContainText(
    'Pendiente',
  );

  // Spanish medium date and time as the shared date utility renders it. The clock follows the browser's Spanish locale.
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: patientEmail })
      .first()
      .locator('td.mat-column-created_at'),
  ).toHaveText(
    // Edge whitespace is the template's line breaks, which the browser does not render.
    /^\s*\d{1,2} (ene|feb|mar|abr|may|jun|jul|ago|sept|oct|nov|dic)\.? \d{4}, \d{1,2}:\d{2}(\s[ap]\.\sm\.)?\s*$/,
  );

  // Patient consumes the token in a SEPARATE context with no cookies.
  const token: string = await fetchLatestTokenFor(request, patientEmail);
  const patientContext: BrowserContext = await browser.newContext({ storageState: undefined });
  const patientPage: Page = await patientContext.newPage();
  await patientPage.goto(`/register?token=${token}`);
  await expect(patientPage.getByText(`Hola, ${patientName}.`)).toBeVisible();
  await registerPatient(patientPage, token, PATIENT_PASSWORD);
  await patientPage.getByRole('link', { name: 'Ir a iniciar sesión' }).click();
  await loginAsPatient(patientPage, patientEmail, PATIENT_PASSWORD);
  await patientContext.close();

  // F2 regression - therapist list should refresh on visibility change.
  // Simulate by dispatching the event directly (Playwright pages are always "visible").
  await page.evaluate((): void => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('row').filter({ hasText: patientEmail }).first()).toContainText(
    'Usada',
  );

  // The patient now exists, so the registered list renders its paginator.
  await page.goto('/patients');
  await expect(page.getByText('Elementos por página:')).toBeVisible();
});
