import { expect, test, type Page } from '@playwright/test'
import { createIntent, horizontalOverflow, openPayment, signIn, signOut } from './support.js'

/** A merchant creates, authorizes and captures a payment; returns to a clean sign-in screen. */
async function capturedPayment(page: Page, description: string, amount: string): Promise<void> {
  await signIn(page, 'merchant-northstar')
  await createIntent(page, description, amount)
  const drawer = page.locator('.payment-drawer')
  await drawer.getByRole('button', { name: 'Simulate authorization', exact: true }).click()
  await drawer.getByRole('button', { name: 'Capture', exact: true }).click()
  await expect(drawer.getByRole('button', { name: 'Deliver pending webhooks' })).toBeVisible()
  await drawer.getByRole('button', { name: 'Close payment details' }).click()
  await signOut(page)
}

test.describe('PB-03 webhook delivery receipts', () => {
  test('an operator sees the queued event, redelivers it and sees the recorded attempt', async ({ page }) => {
    await capturedPayment(page, 'PB-03 redeliver', '12.00')
    await signIn(page, 'operator')
    await openPayment(page, 'PB-03 redeliver')
    const deliveries = page.getByRole('region', { name: 'Webhook deliveries' })

    const row = deliveries.locator('.delivery-row')
    await expect(row).toHaveCount(1)
    await expect(row.getByText('Pending', { exact: true })).toBeVisible()
    await expect(row.getByText('Attempts: 0')).toBeVisible()

    await row.getByRole('button', { name: /^Redeliver/ }).click()

    await expect(row.getByText('Delivered', { exact: true }).first()).toBeVisible()
    await expect(row.getByText('Attempts: 1')).toBeVisible()
    await expect(row.getByRole('list', { name: 'Attempts for this event' }).getByRole('listitem')).toHaveCount(1)
    await expect(row.getByRole('button', { name: /^Redeliver/ })).toHaveCount(0)
  })

  test('an operator resolves an event with a reason and the record shows who closed it', async ({ page }) => {
    await capturedPayment(page, 'PB-03 resolve', '13.00')
    await signIn(page, 'operator')
    await openPayment(page, 'PB-03 resolve')
    const row = page.getByRole('region', { name: 'Webhook deliveries' }).locator('.delivery-row')

    await row.getByRole('button', { name: /^Resolve/ }).click()
    await row.getByRole('textbox', { name: 'Reason for resolving' }).fill('ab')
    await row.getByRole('button', { name: 'Mark resolved' }).click()
    await expect(row.getByRole('alert')).toContainText('at least 4 characters')

    await row.getByRole('textbox', { name: 'Reason for resolving' }).fill('Settled with the merchant by phone')
    await row.getByRole('button', { name: 'Mark resolved' }).click()

    await expect(row.getByText('Resolved', { exact: true }).first()).toBeVisible()
    await expect(row.getByText(/Resolved by Morgan Patel .*Settled with the merchant by phone/)).toBeVisible()
    await expect(row.getByRole('button', { name: /^Redeliver/ })).toHaveCount(0)
  })

  test('a merchant sees the history but gets no redeliver or resolve controls', async ({ page }) => {
    await signIn(page, 'merchant-northstar')
    await createIntent(page, 'PB-03 merchant view', '14.00')
    const drawer = page.locator('.payment-drawer')
    await drawer.getByRole('button', { name: 'Simulate authorization', exact: true }).click()
    await drawer.getByRole('button', { name: 'Capture', exact: true }).click()

    const row = drawer.getByRole('region', { name: 'Webhook deliveries' }).locator('.delivery-row')
    await expect(row).toHaveCount(1)
    await expect(row.getByText('Pending', { exact: true })).toBeVisible()
    await expect(row.getByRole('button')).toHaveCount(0)
  })

  test('a pending event with its resolve form open never scrolls horizontally at 320, 390, 620 and desktop widths', async ({
    page,
  }) => {
    await capturedPayment(page, 'PB-03 narrow', '15.00')
    await signIn(page, 'operator')
    await openPayment(page, 'PB-03 narrow')
    const row = page.getByRole('region', { name: 'Webhook deliveries' }).locator('.delivery-row')
    await row.getByRole('button', { name: /^Resolve/ }).click()
    await row.getByRole('textbox', { name: 'Reason for resolving' }).fill('x'.repeat(160))
    await expect(row.getByRole('button', { name: 'Mark resolved' })).toBeVisible()

    for (const width of [320, 390, 620, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      const result = await horizontalOverflow(page)
      expect(result.scrollWidth, `@${width}: ${result.offenders.join(' | ')}`).toBeLessThanOrEqual(result.viewport)
    }
  })
})
