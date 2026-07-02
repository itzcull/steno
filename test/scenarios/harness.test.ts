import { afterEach, describe, expect, it } from 'vitest'
import { renderScenario, scenarioElement } from './support'

// Canary for every scenario suite: if Tailwind stops resolving utility
// classes, scroll-geometry scenarios would silently test nothing.
describe('scenario harness', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('applies Tailwind utility geometry to scenario markup', () => {
    const root = renderScenario(`
      <div data-testid="panel" class="h-24 w-48 overflow-y-scroll">
        <div class="h-[1000px]"></div>
      </div>
    `)

    const panel = scenarioElement(root, 'panel')
    expect(panel.offsetHeight).toBe(96)
    expect(panel.offsetWidth).toBe(192)
    expect(panel.scrollHeight).toBe(1000)
  })
})
