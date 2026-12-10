import {
  test,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightWorkerArgs,
} from '@playwright/test';
import {
  PATIENT_PASSWORD,
  fetchLatestTokenFor,
  inviteFromDialog,
  registerPatient,
  uniqueEmail,
} from './fixtures/helpers';

test.describe('Patient invitation - error paths', (): void => {
  test('used token shows the already-used message', async ({
    page,
    browser,
    request,
  }: PlaywrightTestArgs & PlaywrightWorkerArgs): Promise<void> => {
    // Therapist (default page, storageState-authenticated) sends an invitation.
    const patientEmail: string = uniqueEmail('verify-used-token');
    await inviteFromDialog(page, patientEmail, 'Used Token Test');

    const token: string = await fetchLatestTokenFor(request, patientEmail);

    // First consumption in a fresh context.
    const firstPatientCtx: BrowserContext = await browser.newContext({ storageState: undefined });
    const firstPatientPage: Page = await firstPatientCtx.newPage();
    await registerPatient(firstPatientPage, token, PATIENT_PASSWORD);
    await firstPatientCtx.close();

    // Second attempt with the same token → "Token has already been used."
    const reuseCtx: BrowserContext = await browser.newContext({ storageState: undefined });
    const reusePage: Page = await reuseCtx.newPage();
    await reusePage.goto(`/register?token=${token}`);
    await expect(reusePage.getByText('Invitación no válida')).toBeVisible();
    await expect(reusePage.getByText('El enlace ya fue utilizado.')).toBeVisible();
    await reuseCtx.close();
  });

  test('garbage token shows the invalid-link message', async ({
    browser,
  }: PlaywrightWorkerArgs): Promise<void> => {
    // No therapist needed - public route.
    const ctx: BrowserContext = await browser.newContext({ storageState: undefined });
    const anonPage: Page = await ctx.newPage();
    await anonPage.goto('/register?token=garbage-token-for-e2e-12345');
    await expect(anonPage.getByText('Invitación no válida')).toBeVisible();
    await expect(anonPage.getByText('Enlace no válido.')).toBeVisible();
    await ctx.close();
  });

  test('invalid email keeps the send button disabled', async ({
    page,
  }: PlaywrightTestArgs): Promise<void> => {
    // `page` is therapist-authenticated already.
    await page.goto('/patients');
    await page.getByRole('button', { name: 'Invitar paciente' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'Invitar paciente' });
    await dialog.getByRole('textbox', { name: 'Correo electrónico' }).fill('not-an-email');
    await dialog.getByRole('textbox', { name: 'Nombre del paciente' }).fill('Bad Email');
    await page.keyboard.press('Tab');
    await expect(dialog.getByText('Ingresa un correo electrónico válido')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Enviar invitación' })).toBeDisabled();
  });

  test('cancelling the invite dialog sends nothing and stays on the page', async ({
    page,
  }: PlaywrightTestArgs): Promise<void> => {
    await page.goto('/patients');
    await page.getByRole('button', { name: 'Invitar paciente' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'Invitar paciente' });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Invitación enviada.')).toBeHidden();
    await expect(page).toHaveURL(/\/patients$/);
  });

  test('password mismatch keeps the create button disabled', async ({
    page,
    browser,
    request,
  }: PlaywrightTestArgs & PlaywrightWorkerArgs): Promise<void> => {
    const patientEmail: string = uniqueEmail('verify-pw-mismatch');
    await inviteFromDialog(page, patientEmail, 'Password Mismatch');

    const token: string = await fetchLatestTokenFor(request, patientEmail);

    const patientCtx: BrowserContext = await browser.newContext({ storageState: undefined });
    const patientPage: Page = await patientCtx.newPage();
    await patientPage.goto(`/register?token=${token}`);
    await patientPage.getByRole('textbox', { name: 'Contraseña', exact: true }).fill('Mismatch1!');
    await patientPage.getByRole('textbox', { name: 'Confirmar contraseña' }).fill('Different1!');
    await patientPage.keyboard.press('Tab');
    await expect(patientPage.getByText('Las contraseñas no coinciden')).toBeVisible();
    await expect(patientPage.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
    await patientCtx.close();
  });
});
