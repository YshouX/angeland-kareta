import { createHash, randomBytes, scryptSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import { expect, test } from '@playwright/test'
import { expectPageFits, viewports } from './viewport'

const database = process.env.RESPONSIVE_RECOVERY_DATABASE_URL
const mailbox = process.env.RESPONSIVE_RECOVERY_MAILBOX

function fixturePool() {
  const target = new URL(database!)
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname)
  expect(target.pathname).toMatch(/^\/angeland_(?:staff|account|recovery)_test_[a-f0-9]{8}$/)
  return new Pool({ connectionString: target.toString() })
}

async function createCustomer(pool: Pool, prefix = 'customer') {
  const email = `${prefix}-${randomBytes(6).toString('hex')}@recovery.example`
  const password = randomBytes(18).toString('hex')
  const salt = randomBytes(16)
  const hash = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  await pool.query(`
    WITH owner AS (
      INSERT INTO public.tblusers(email,display_name,email_verified)
      VALUES ($1,'Recovery Fixture',true) RETURNING id
    ), profile AS (
      INSERT INTO public.tblcustomers(user_id,first_name,last_name,origin_location_id)
      SELECT id,'Recovery','Fixture',(SELECT min(id) FROM public.tbllocations) FROM owner
    )
    INSERT INTO public.tblauth_accounts(user_id,provider,provider_account_id,password_hash)
    SELECT id,'customer-password',id::text,$2 FROM owner
  `, [email, hash])
  return { email, password }
}

function receivedCodes(email: string) {
  try {
    return readFileSync(mailbox!, 'utf8').trim().split('\n')
      .map(line => JSON.parse(line) as { to: string[]; subject: string; text: string })
      .filter(message => message.to.includes(email) && message.subject.startsWith('Reset your '))
      .flatMap(message => message.text.match(/\b\d{8}\b/) ?? [])
  } catch { return [] }
}

test('recovery restores the code step during cooldown and resets credentials', async ({ page, context, browser }, info) => {
  test.skip(!database || !mailbox, 'Use the isolated database and captured mail service.')
  test.setTimeout(90_000)
  const pool = fixturePool()
  const outside = await browser.newContext()
  const newTab = await context.newPage()
  const customer = await createCustomer(pool)
  const { email } = customer
  const password = randomBytes(20).toString('hex')
  try {
    const oldSession = await outside.newPage()
    await oldSession.goto('/sign-in')
    await oldSession.getByLabel('Email Address').fill(email)
    await oldSession.getByLabel('Password', { exact: true }).fill(customer.password)
    await oldSession.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(oldSession).toHaveURL(/\/customer$/)

    await page.goto('/forgot-password')
    await page.clock.install()
    await page.getByRole('textbox', { name: 'Email address' }).fill(email)
    await page.getByRole('button', { name: 'Send verification code' }).click()
    const code = page.getByRole('textbox', { name: 'Verification code' })
    const resend = page.getByRole('button', { name: /^Resend code/ })
    const verify = page.getByRole('button', { name: 'Verify Code' })
    const panel = page.locator('#auth-form')
    await expect(code).toBeFocused()
    await expect(verify).toBeDisabled()
    await expect(resend).toBeDisabled()
    await expect(panel).toContainText('c•••@recovery.example')
    await expect(panel).not.toContainText(email)
    await expect.poll(() => receivedCodes(email).length).toBe(1)

    await page.clock.fastForward(5000)
    await expect(resend).toHaveText(/00:5[34]/)
    await page.reload()
    await expect(code).toBeVisible()
    await expect(resend).toBeDisabled()

    // A new tab has the browser's challenge cookie, but no saved step.
    await newTab.goto('/forgot-password')
    await newTab.getByRole('textbox', { name: 'Email address' }).fill(email)
    await newTab.getByRole('button', { name: 'Send verification code' }).click()
    await expect(newTab.getByRole('textbox', { name: 'Verification code' })).toBeFocused()
    await expect(newTab.getByRole('button', { name: /^Resend code in/ })).toBeDisabled()
    expect(receivedCodes(email).length).toBe(1)
    await newTab.getByRole('button', { name: 'Change Email Address' }).click()
    await expect(newTab.getByRole('textbox', { name: 'Email address' })).toBeFocused()
    await newTab.close()

    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, `verification at ${viewport.width}`)
      await expect(code).toBeVisible()
      if ([320, 820, 1440].includes(viewport.width)) {
        await panel.screenshot({ path: info.outputPath(`check-email-${viewport.width}.png`) })
      }
    }

    const first = receivedCodes(email)[0]
    const wrong = first.slice(0, 7) + (first.endsWith('0') ? '1' : '0')
    await code.pressSequentially(wrong)
    await code.press('Enter')
    await expect(panel.getByRole('alert')).toContainText('Code invalid')
    for (let attempt = 2; attempt <= 5; attempt++) {
      await verify.click()
      await expect(panel.getByRole('alert')).toContainText(attempt < 5 ? 'Code invalid' : 'Too many incorrect codes')
    }
    await pool.query(`
      UPDATE public.tblcustomer_auth_challenges SET expires_at=now()-interval '1 second'
      WHERE purpose='reset' AND email=$1
    `, [email])
    await code.fill(first)
    await verify.click()
    await expect(panel.getByRole('alert')).toContainText('expired')
    await page.clock.fastForward(60_000)
    await expect(resend).toBeEnabled()
    await resend.click()
    await expect(resend).toBeDisabled()
    await expect(resend).toHaveText(/Resend code in 00:/)
    await expect.poll(() => receivedCodes(email).length).toBe(1)
    await pool.query(`
      UPDATE public.tblcustomer_auth_limits SET expires_at=now()-interval '1 second'
      WHERE scope='code-cooldown:reset' AND subject_hash=$1
    `, [createHash('sha256').update(email).digest('hex')])
    await page.clock.fastForward(60_000)
    await resend.click()
    await expect.poll(() => receivedCodes(email).length).toBe(2)
    await expect(resend).toBeDisabled()
    await expect(panel.getByRole('status')).toContainText('If this address is eligible')

    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const nextCode = receivedCodes(email)[1]
    await page.evaluate(value => navigator.clipboard.writeText(value), nextCode.slice(0, 4) + ' ' + nextCode.slice(4))
    await code.focus()
    await code.press('ControlOrMeta+v')
    await expect(verify).toBeEnabled()
    await verify.click()
    const passwordInput = page.getByLabel('New password', { exact: true })
    const confirmation = page.getByLabel('Confirm new password', { exact: true })
    const reset = page.getByRole('button', { name: 'Reset Password' })
    await expect(passwordInput).toBeFocused()
    await expect(reset).toBeDisabled()
    await page.getByRole('button', { name: 'Show new password' }).click()
    await expect(passwordInput).toHaveAttribute('type', 'text')
    await expect(confirmation).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show confirm new password' }).click()
    await page.getByRole('button', { name: 'Hide new password' }).click()
    await expect(passwordInput).toHaveAttribute('type', 'password')
    await expect(confirmation).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Hide confirm new password' }).click()
    await passwordInput.fill('short')
    await confirmation.fill('short')
    await expect(reset).toBeDisabled()
    await passwordInput.fill(password)
    await expect(panel.getByText('Passwords do not match.')).toBeVisible()
    await expect(reset).toBeDisabled()
    await confirmation.fill(password)

    for (const viewport of [viewports[0], viewports[7], viewports[13]]) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, `new password at ${viewport.width}`)
      await panel.screenshot({ path: info.outputPath(`reset-${viewport.width}.png`) })
    }
    const before = await panel.boundingBox()
    await reset.click()
    const success = page.getByRole('heading', { name: 'Password reset successfully' })
    await expect(success).toBeFocused()
    expect((await panel.boundingBox())?.height).toBe(before?.height)
    const check = panel.locator('.password-recovery-success')
    await expect(check).toHaveCSS('animation-name', 'password-recovery-pop')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(check).toHaveCSS('animation-name', 'none')
    await expectPageFits(page, 'completion')
    await panel.screenshot({ path: info.outputPath('success.png') })
    expect((await pool.query(`
      SELECT 1 FROM public.tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1
    `, [email])).rowCount).toBe(0)

    await oldSession.goto('/customer/account')
    await expect(oldSession).toHaveURL(/\/sign-in/)
    await page.getByRole('link', { name: 'Back to Sign In' }).click()
    await page.getByLabel('Email Address').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page).toHaveURL(/\/customer$/)
  } finally {
    await Promise.all([pool.end(), outside.close()])
  }
})

test('provider rejection keeps the form neutral and the verification step usable', async ({ page }) => {
  test.skip(!database || !mailbox, 'Use the isolated database and captured mail service.')
  const pool = fixturePool()
  try {
    const { email } = await createCustomer(pool, 'rejected')
    await page.goto('/forgot-password')
    await page.getByRole('textbox', { name: 'Email address' }).fill(email)
    await page.getByRole('button', { name: 'Send verification code' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Verification code' })).toBeFocused()
    await expect(page.getByRole('button', { name: /^Resend code in/ })).toBeDisabled()
    await expect(page.getByRole('status')).toContainText('If this address is eligible')
    await expect(page.locator('#auth-form')).not.toContainText('Verification code sent')
    await expect.poll(() => receivedCodes(email).length).toBe(1)
  } finally {
    await pool.end()
  }
})
