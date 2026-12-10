import { test, expect, type Locator, type PlaywrightTestArgs } from '@playwright/test';
import {
  fetchAllMessagesFor,
  type MailhogMessage,
  inviteFromDialog,
  uniqueEmail,
} from './fixtures/helpers';

test('resend + revoke transitions the invitation row through expected states', async ({
  page,
  request,
}: PlaywrightTestArgs): Promise<void> => {
  // `page` is pre-authenticated as therapist via storageState.
  const patientEmail: string = uniqueEmail('verify-resend');

  await inviteFromDialog(page, patientEmail, 'Resend Test');

  const allRowsForEmail: Locator = page.getByRole('row').filter({ hasText: patientEmail });

  // Resend: original row → Revoked, a fresh Pending row appears for the same email.
  await allRowsForEmail.first().getByLabel('Acciones').click();
  await page.getByRole('menuitem', { name: 'Reenviar' }).click();
  await page.getByRole('button', { name: 'Reenviar' }).click();

  await expect(allRowsForEmail).toHaveCount(2);
  await expect(allRowsForEmail.filter({ hasText: 'Revocada' })).toHaveCount(1);

  // MailHog should hold both invitation emails (initial + resend).
  const matchingEmails: MailhogMessage[] = await fetchAllMessagesFor(request, patientEmail);
  expect(matchingEmails.length).toBeGreaterThanOrEqual(2);

  // Revoke the still-Pending row.
  await allRowsForEmail
    .filter({ hasText: 'Pendiente' })
    .getByLabel('Acciones')
    .click();
  await page.getByRole('menuitem', { name: 'Revocar' }).click();
  await page.getByRole('button', { name: 'Revocar' }).click();

  // Filter chip → Revoked: both rows visible.
  await page.getByRole('option', { name: 'Revocadas' }).click();
  await expect(allRowsForEmail).toHaveCount(2);
});
