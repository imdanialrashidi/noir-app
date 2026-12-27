import { expect, test } from 'vitest'
import { controls, measure, presets, resolve } from './engine'

const dark = measure(
  new Uint8ClampedArray([10, 10, 10, 255, 90, 90, 90, 255]),
  2,
)
const fixed = {
  preset: 0,
  intensity: 50,
  adaptive: false,
  values: { exposure: 0.25 },
}

test('all desktop parameters have sliders and every look has Persian guidance', () => {
  expect(presets.length).toBe(21)
  const keys = new Set(controls.map((c) => c.key))
  expect(keys.size).toBe(controls.length)
  for (const p of presets) {
    expect(p.fa).toBeTruthy()
    for (const key of Object.keys(p.settings)) expect(keys.has(key)).toBe(true)
  }
})
test('intensity scales creative settings, preserves grade hue and adds offsets last', () => {
  const half = resolve(fixed, dark)
  expect(half.exposure).toBeCloseTo(0.175)
  expect(half.shadow_angle).toBe(210)
  expect(half.grain).toBe(9)
  for (const preset of presets.keys()) {
    const off = resolve({ ...fixed, preset, intensity: 0, values: {} }, dark)
    expect(Object.values(off).every((x) => x === 0)).toBe(true)
  }
})
test('adaptive mode avoids crushing dark frames without mutating recipes', () => {
  expect(dark.tag).toBe('night')
  expect(new Set(dark.recommended).size).toBe(3)
  expect(dark.corrections.exposure).toBeGreaterThan(0)
  expect(resolve({ ...fixed, adaptive: true }, dark).exposure).toBeCloseTo(0.22)
  expect(presets[0].settings.exposure).toBe(-0.15)
})
test('flat transparent pixels have finite estimates and no auto offsets', () => {
  const s = measure(new Uint8ClampedArray(16), 2)
  expect(s.focus).toEqual([0.5, 0.5])
  expect(Object.values(s.corrections).every((n) => n === 0)).toBe(true)
})
