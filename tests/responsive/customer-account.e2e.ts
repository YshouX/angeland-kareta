import { readFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { Pool } from 'pg'
import { expect, test } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const session = process.env.RESPONSIVE_CUSTOMER_STATE
const database = process.env.RESPONSIVE_ACCOUNT_DATABASE_URL
const mailbox = process.env.RESPONSIVE_ACCOUNT_MAILBOX
const email = 'visitor@account-updates.example'
const firstPassword = 'Fixture-account-pass-02'
const secondPassword = 'Fixture-account-pass-03'

test('Account fills its workspace and the password dialog fits the standard widths', async ({ browser }) => {
  test.skip(!session, 'Use an isolated customer session.')
  const context = await browser.newContext({ storageState: session })
  try {
    const page = await context.newPage()
    await page.goto('/customer/account')
    const account = page.locator('.my-account')
    const personal = page.getByRole('region', { name: 'Personal details' })
    const security = page.getByRole('region', { name: 'Sign-in and security' })
    const changePassword = security.getByRole('button', { name: 'Change Password' })
    const dialog = page.getByRole('dialog', { name: 'Change Password' })
    async function expectCenteredModal() {
      await expectInsideViewport(dialog)
      await expect(dialog).toHaveCSS('background-color', 'rgb(252, 250, 241)')
      await expect.poll(() => dialog.evaluate(element => {
        const bounds = element.getBoundingClientRect()
        return Math.max(Math.abs((bounds.left + bounds.right - innerWidth) / 2), Math.abs((bounds.top + bounds.bottom - innerHeight) / 2))
      })).toBeLessThan(1)
      expect(await page.evaluate(() => document.elementFromPoint(4, 4)?.getAttribute('data-slot'))).toBe('dialog-overlay')
    }
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, 'account at ' + viewport.width)
      expect(await account.evaluate(element => {
        const main = element.closest('main')!
        const style = getComputedStyle(main)
        return Math.abs(element.getBoundingClientRect().width - (main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)))
      })).toBeLessThan(2)
      const left = (await personal.boundingBox())!
      const right = (await security.boundingBox())!
      if (viewport.width >= 1024) {
        expect(Math.abs(left.width - right.width)).toBeLessThan(2)
        expect(Math.abs(left.y - right.y)).toBeLessThan(2)
      }
      if (viewport.width < 768) expect(right.y).toBeGreaterThan(left.y)
      await changePassword.click()
      await expectCenteredModal()
      await page.keyboard.press('Escape')
      await expect(changePassword).toBeFocused()
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await changePassword.click()
    await expectCenteredModal()
    await expect(dialog.getByRole('radio', { name: 'Use Current Password' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(dialog.getByRole('radio', { name: 'Verify via Email' })).toBeChecked()
    await dialog.getByRole('button', { name: 'Cancel' }).focus()
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(changePassword).toBeFocused()

    await page.setViewportSize({ width: 320, height: 350 })
    await changePassword.click()
    await expectCenteredModal()
    expect(await dialog.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(changePassword).toBeFocused()
    await page.setViewportSize({ width: 1440, height: 900 })
    await personal.getByRole('link', { name: 'Edit profile' }).click()
    await page.getByLabel('First name').fill('Account Fixture')
    await page.getByLabel('Date of birth').fill('1990-01-01')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Profile saved.')).toBeVisible()
  } finally {
    await context.close()
  }
})

test('customers can change passwords with current credentials or an expiring email code', async ({ browser }) => {
  test.skip(!session || !database || !mailbox, 'Use the isolated account database and captured test mailbox.')
  const target = new URL(database!)
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname)
  expect(target.pathname).toMatch(/^\/angeland_(?:account|modal)_test_[a-f0-9]{8}$/)
  const pool = new Pool({ connectionString: target.toString() })
  const context = await browser.newContext({ storageState: session, viewport: { width: 390, height: 844 }, hasTouch: true })
  const other = await browser.newContext()
  const oldPassword = process.env.RESPONSIVE_ACCOUNT_INITIAL_PASSWORD!
  const messages = () => {
    try { return readFileSync(mailbox!, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as { subject: string; text: string }) }
    catch { return [] }
  }
  try {
    const visitor = await context.newPage()
    const otherDevice = await other.newPage()
    await otherDevice.goto('/sign-in')
    await otherDevice.getByLabel('Email Address', { exact: true }).fill(email)
    await otherDevice.locator('input[type=password]').fill(oldPassword)
    await otherDevice.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(otherDevice).toHaveURL(/\/customer$/)
    await visitor.goto('/customer/account')
    const security = visitor.getByRole('region', { name: 'Sign-in and security' })
    const open = () => security.getByRole('button', { name: 'Change Password' }).click()
    const dialog = visitor.getByRole('dialog', { name: 'Change Password' })
    const submit = dialog.getByRole('button', { name: 'Change Password', exact: true })
    const setPassword = async (password: string, confirmation = password) => {
      await dialog.getByLabel('New password', { exact: true }).fill(password)
      await dialog.getByLabel('Confirm new password', { exact: true }).fill(confirmation)
      await submit.click()
    }
    await expect(security).toContainText('Email and password')
    await open()
    await dialog.getByLabel('Current password', { exact: true }).fill('wrong-password')
    await dialog.getByRole('button', { name: 'Show current password' }).click()
    await expect(dialog.getByLabel('Current password', { exact: true })).toHaveAttribute('type', 'text')
    await dialog.getByRole('button', { name: 'Hide current password' }).click()
    await setPassword('short')
    await expect(dialog.getByRole('alert')).toContainText('8 to 1,024 characters')
    await setPassword(firstPassword, 'different-password')
    await expect(dialog.getByRole('alert')).toContainText('must match')
    await setPassword(firstPassword)
    await expect(dialog.getByRole('alert')).toContainText('current password is incorrect')
    await dialog.getByLabel('Current password', { exact: true }).fill(oldPassword)
    const originalToken = (await context.cookies()).find(cookie => cookie.name === 'reserba-customer-session')?.value
    await setPassword(firstPassword)
    await expect(security.getByRole('status')).toContainText('Password changed.')
    await expect(dialog).toBeHidden()
    await expect(visitor).toHaveURL(/\/customer\/account$/)
    expect((await context.cookies()).find(cookie => cookie.name === 'reserba-customer-session')?.value).not.toBe(originalToken)
    await otherDevice.goto('/customer/account')
    await expect(otherDevice).toHaveURL(/\/sign-in/)
    await visitor.reload()
    await expect(security).toBeVisible()

    await pool.query("INSERT INTO public.tblauth_accounts (user_id,provider,provider_account_id) SELECT id,'google','fixture-linked-google' FROM public.tblusers WHERE email=$1", [email])
    await visitor.reload()
    await expect(security).toContainText('Email and password, Google')
    await visitor.clock.install()
    await open()
    await dialog.getByRole('radio', { name: 'Verify via Email' }).check()
    await expect(dialog).toContainText('v•••@account-updates.example')
    await expect(dialog.getByLabel('New password', { exact: true })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Send Verification Code' }).click()
    const input = dialog.getByLabel('8-digit verification code')
    const verify = dialog.getByRole('button', { name: 'Verify Code' })
    const resend = dialog.getByRole('button', { name: /Resend code/i })
    const latestCode = () => messages().filter(message => message.subject.includes('password change')).at(-1)?.text.match(/\b\d{8}\b/)?.[0]
    await expect(input).toBeVisible()
    await expect(resend).toBeDisabled()
    const code = latestCode()!
    expect(code).toMatch(/^\d{8}$/)
    await input.fill(code.slice(0, 7) + (code.endsWith('0') ? '1' : '0'))
    await verify.click()
    await expect(dialog.getByRole('alert')).toContainText('Code invalid')
    await pool.query("UPDATE public.tblcustomer_auth_challenges SET expires_at=now()-interval '1 second' WHERE purpose='reset' AND email=$1", [email])
    await input.fill(code)
    await verify.click()
    await expect(dialog.getByRole('alert')).toContainText('expired')
    await pool.query("UPDATE public.tblcustomer_auth_limits SET expires_at=now()-interval '1 second' WHERE scope='code-cooldown:reset'")
    await visitor.clock.fastForward(61_000)
    await expect(resend).toBeEnabled()
    await resend.click()
    await expect(input).toHaveValue('')
    await expect.poll(() => latestCode() !== code).toBe(true)
    await input.fill(latestCode()!)
    await verify.click()
    await expect(dialog.getByText('Email verified.')).toBeVisible()
    await setPassword(secondPassword)
    await expect(security.getByRole('status')).toContainText('Password changed.')
    expect(messages().filter(message => message.subject.endsWith('password changed')).length).toBe(2)
    expect((await pool.query("SELECT 1 FROM public.tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1", [email])).rowCount).toBe(0)

    await otherDevice.goto('/sign-in')
    await otherDevice.getByLabel('Email Address', { exact: true }).fill(email)
    await otherDevice.locator('input[type=password]').fill(firstPassword)
    await otherDevice.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(otherDevice.getByText(/sign-in failed/i)).toBeVisible()
    await otherDevice.locator('input[type=password]').fill(secondPassword)
    await otherDevice.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(otherDevice).toHaveURL(/\/customer$/)
  } finally {
    await Promise.all([context.close(), other.close(), pool.end()])
  }
})

test('Google-only accounts show their provider and public recovery still resets passwords', async ({ browser }) => {
  test.skip(!database || !mailbox, 'Use the isolated account database and test mailbox.')
  const target = new URL(database!)
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname)
  expect(target.pathname).toMatch(/^\/angeland_(?:account|modal)_test_[a-f0-9]{8}$/)
  const pool = new Pool({ connectionString: target.toString() })
  const token = randomBytes(32).toString('hex')
  const hash = createHash('sha256').update(token).digest('hex')
  const context = await browser.newContext()
  try {
    await pool.query(`
      WITH owner AS (
        INSERT INTO public.tblusers(email, display_name, email_verified) VALUES ('account-google-only@example.test', 'Google Fixture', true)
        ON CONFLICT (email) DO UPDATE SET email_verified=true RETURNING id
      ), profile AS (
        INSERT INTO public.tblcustomers(user_id,first_name,last_name,origin_location_id)
        SELECT id,'Google','Fixture',(SELECT min(id) FROM public.tbllocations) FROM owner
        ON CONFLICT (user_id) DO NOTHING
      ), provider AS (
        INSERT INTO public.tblauth_accounts(user_id,provider,provider_account_id)
        SELECT id,'google','fixture-google-only' FROM owner ON CONFLICT DO NOTHING
      )
      INSERT INTO public.tbluser_sessions(user_id,session_token,expires_at)
      SELECT id,$1,now()+interval '1 hour' FROM owner
    `, ['reserba-customer:sha256:' + hash])
    await context.addCookies([{ name: 'reserba-customer-session', value: token, url: process.env.RESPONSIVE_BASE_URL! }])
    const page = await context.newPage()
    await page.goto('/customer/account')
    const security = page.getByRole('region', { name: 'Sign-in and security' })
    await expect(security).toContainText('Google')
    await expect(security.getByRole('button', { name: 'Change Password' })).toHaveCount(0)
    await page.goto('/forgot-password')
    await pool.query("UPDATE public.tblcustomer_auth_limits SET expires_at=now()-interval '1 second' WHERE scope='code-cooldown:reset'")
    await page.getByRole('textbox', { name: 'Email Address' }).fill(email)
    await page.getByRole('button', { name: 'Send verification code' }).click()
    const publicCode = () => {
      try {
        const messages = readFileSync(mailbox!, 'utf8').trim().split('\n').map(line => JSON.parse(line) as { subject: string; text: string })
        return messages.filter(message => /^Reset your /.test(message.subject)).at(-1)?.text.match(/\b\d{8}\b/)?.[0] ?? ''
      } catch { return '' }
    }
    await expect.poll(publicCode).toMatch(/^\d{8}$/)
    await page.getByLabel('Verification code').fill(publicCode())
    await page.getByRole('button', { name: 'Verify code' }).click()
    await page.getByLabel('New password', { exact: true }).fill('Fixture-public-reset-04')
    await page.getByLabel('Confirm new password', { exact: true }).fill('Fixture-public-reset-04')
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page.getByRole('heading', { name: 'Password reset successfully' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to Sign In' }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
  } finally {
    await Promise.all([context.close(), pool.end()])
  }
})
