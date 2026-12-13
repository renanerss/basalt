import { expect, test } from 'vitest'
import { canvasPathFromArgs } from '../../src/main/open-path'

test('keeps a complete Windows path and accepts uppercase extensions', () => {
  expect(canvasPathFromArgs(['app.exe', 'F:\\Quadros\\Fluxo ágil.CNV'], 'F:\\')).toBe('F:\\Quadros\\Fluxo ágil.CNV')
  expect(canvasPathFromArgs(['app.exe', 'Pessoal.cnv'], 'F:\\Quadros')).toBe('F:\\Quadros\\Pessoal.cnv')
  expect(canvasPathFromArgs(['app.exe', '--profile=test.cnv'], 'F:\\')).toBeNull()
})
