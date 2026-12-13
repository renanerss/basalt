import { expect, test } from '@playwright/test'
import { temporaryCanvas } from './helpers'

test('toggles dark mode and persists across reload', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    await expect(page.locator('[data-testid="canvas-surface"]')).toHaveAttribute('data-renderer', 'webgl')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    await page.getByTestId('theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await page.reload()
    await expect(page.locator('[data-testid="canvas-surface"]')).toHaveAttribute('data-renderer', 'webgl')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
