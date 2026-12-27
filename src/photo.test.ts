import { test, expect } from 'vitest'
import { dimensions, frame } from './photo'
test('crop uses source area in rotated coordinates', () => {
  const f = frame()
  expect(dimensions(4000, 3000, f, '')).toEqual([4000, 3000])
  f.turn = 1
  expect(dimensions(4000, 3000, f, '')).toEqual([3000, 4000])
  f.ratio = 0.8
  f.zoom = 2
  expect(dimensions(4000, 3000, f, '')).toEqual([1500, 1875])
})
test('framing never changes publishing dimensions', () => {
  const f = { ...frame(), fit: true, zoom: 1.2 }
  for (const [name, h] of Object.entries({
    'Tall post': 1440,
    'Portrait post': 1350,
    'Square post': 1080,
    Story: 1920,
    'Reel cover': 1920,
  })) {
    expect(dimensions(1200, 600, f, name)).toEqual([1080, h])
  }
})
import { withinBudget, suggestedWidth } from './photo'
test('a full 16 MP phone frame and panorama fit without silent resizing', () => {
  expect(withinBudget(4608, 3456)).toBe(true)
  expect(withinBudget(8192, 1600)).toBe(true)
  expect(withinBudget(8193, 1000)).toBe(false)
  for (const [w, h] of [
    [8000, 6000],
    [6000, 8000],
    [4096, 4096],
  ]) {
    expect(withinBudget(w, h)).toBe(false)
    const reduced = suggestedWidth(w, h)
    expect(withinBudget(reduced, Math.round((h * reduced) / w))).toBe(true)
  }
})
