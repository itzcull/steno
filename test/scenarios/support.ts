import './styles.css'

/**
 * Mount a scenario's UI — normal HTML styled with Tailwind classes — into
 * the document and return the mount root. Scenario tests clear
 * `document.body.innerHTML` in their `afterEach`, per the suite convention.
 */
export function renderScenario(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.appendChild(root)
  return root
}

/**
 * Query a scenario element by test id (`data-testid`), throwing when the
 * scenario markup and the test drifted apart.
 */
export function scenarioElement<T extends Element = HTMLElement>(
  root: ParentNode,
  testId: string,
): T {
  const element = root.querySelector<T & Element>(`[data-testid="${testId}"]`)
  if (element === null) throw new Error(`scenario element "${testId}" is missing from the markup`)
  return element as T
}

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
