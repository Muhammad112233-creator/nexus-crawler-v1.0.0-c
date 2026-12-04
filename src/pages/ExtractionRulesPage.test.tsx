import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEFAULT_RULE_SET, createRule, serializeRuleSet } from '@/extraction/ruleset'
import { useRulesStore } from '@/store/rules-store'
import { renderApp, resetAppState } from '@/test/render-app'

async function renderPage() {
  renderApp('/extraction-rules')
  await screen.findByRole('heading', { level: 1, name: 'Extraction Rules' })
}

const rules = () => useRulesStore.getState().ruleSet.rules
const pasteHtml = (html: string) => fireEvent.change(screen.getByLabelText('Page HTML'), { target: { value: html } })

describe('Extraction Rules page', () => {
  beforeEach(() => {
    resetAppState()
  })

  it('shows the built-in extractors and the consent reminder', async () => {
    await renderPage()
    for (const name of ['Email addresses', 'Phone numbers', 'Social profiles', 'Structured business data', 'Page title and description']) {
      expect(screen.getByRole('switch', { name })).toBeChecked()
    }
    expect(screen.getByText(/does not mean the person agreed to be contacted for marketing/)).toBeInTheDocument()
    expect(screen.getByText(/No rules yet/)).toBeInTheDocument()
  })

  it('switching a built-in extractor off updates the store and the preview', async () => {
    const user = userEvent.setup()
    await renderPage()
    const values = screen.getByLabelText('Extracted values')
    expect(within(values).getByText('info@acme.example')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Email addresses' }))
    expect(useRulesStore.getState().ruleSet.builtins.emails).toBe(false)
    expect(within(screen.getByLabelText('Extracted values')).queryByText('info@acme.example')).not.toBeInTheDocument()
  })

  it('previews the sample page with where each value came from, and never runs its script', async () => {
    await renderPage()
    const values = screen.getByLabelText('Extracted values')
    expect(within(values).getByText('Acme Realty')).toBeInTheDocument()
    expect(within(values).getAllByText('json-ld').length).toBeGreaterThan(0)
    expect(within(values).getByText('+924235550100')).toBeInTheDocument()
    expect(within(values).getByText('https://www.linkedin.com/company/acme-realty')).toBeInTheDocument()
    expect((window as unknown as Record<string, unknown>).thisNeverRuns).toBeUndefined()
  })

  it('adds a rule, explains an invalid selector, then shows what a valid one reads', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Add rule/ }))
    const editor = screen.getByRole('listitem', { name: /Rule 1/ })
    const selector = within(editor).getByLabelText('CSS selector')

    fireEvent.change(selector, { target: { value: 'h1[' } })
    expect(await within(editor).findByRole('alert')).toHaveTextContent(/not a valid CSS selector/)
    expect(selector).toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(selector, { target: { value: 'h1' } })
    expect(within(editor).queryByRole('alert')).not.toBeInTheDocument()
    expect(selector).toHaveAttribute('aria-invalid', 'false')
    await waitFor(() => expect(editor).toHaveTextContent('1 matched, 1 accepted'))
    expect(editor).toHaveTextContent('Contact Acme Realty')
  })

  it('inserts example rules that work on the sample page', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Add example rules/ }))
    expect(rules()).toHaveLength(3)
    const values = screen.getByLabelText('Extracted values')
    await waitFor(() => expect(within(values).getByText(/rule: Page heading as business name/)).toBeInTheDocument())
    expect(within(values).getByText('12 Main Boulevard, Lahore')).toBeInTheDocument()
  })

  it('shows which rules matched nothing', async () => {
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, rules: [createRule({ id: 'x', label: 'Ghost', selector: '.does-not-exist' })] })
    await renderPage()
    expect(await screen.findByText('0 matched, 0 accepted')).toBeInTheDocument()
  })

  it('shows only text for hostile HTML: nothing is rendered as markup or run', async () => {
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, rules: [createRule({ id: 'n', label: 'Name', target: 'name', selector: 'h1' })] })
    await renderPage()
    pasteHtml('<h1>&lt;img src=x onerror="window.__xss=1"&gt;<img src=x onerror="window.__xss=1"></h1><a href="mailto:a@b.example">m</a><script>window.__xss=1</script>')
    const values = await screen.findByLabelText('Extracted values')
    await waitFor(() => expect(values).toHaveTextContent('<img src=x onerror="window.__xss=1">'))
    expect(document.querySelector('img')).toBeNull()
    expect((window as unknown as Record<string, unknown>).__xss).toBeUndefined()
  })

  it('explains an empty sample, a bad address and a page with no leads', async () => {
    const user = userEvent.setup()
    await renderPage()
    pasteHtml('')
    expect(await screen.findByText(/Paste some page HTML/)).toBeInTheDocument()
    pasteHtml('<h1>Just an article</h1>')
    expect(await screen.findByText(/No candidate lead on this page/)).toBeInTheDocument()
    const url = screen.getByLabelText(/Address of the page/)
    await user.clear(url)
    await user.type(url, 'javascript:alert(1)')
    expect(await screen.findByText(/full http or https URL/)).toBeInTheDocument()
  })

  it('rejects a sample that is too large for the preview', async () => {
    await renderPage()
    pasteHtml('x'.repeat(300_001))
    expect(await screen.findByText(/too large for the preview/)).toBeInTheDocument()
  })

  it('reorders rules and keeps their ids', async () => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({
      ...DEFAULT_RULE_SET,
      rules: [createRule({ id: 'a', label: 'First', selector: 'h1' }), createRule({ id: 'b', label: 'Second', selector: 'h1' })],
    })
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Move rule 2 up' }))
    expect(rules().map((rule) => rule.id)).toEqual(['b', 'a'])
    expect(screen.getByRole('button', { name: 'Move rule 1 up' })).toBeDisabled()
  })

  it('deletes a rule and can undo it', async () => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, rules: [createRule({ id: 'a', label: 'Keep me', selector: 'h1' })] })
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Delete rule 1' }))
    expect(rules()).toHaveLength(0)
    await user.click(await screen.findByRole('button', { name: /Undo/ }))
    expect(rules().map((rule) => rule.label)).toEqual(['Keep me'])
  })

  it('resets everything, with undo', async () => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, name: 'Mine', rules: [createRule({ selector: 'h1' })] })
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Reset everything/ }))
    expect(useRulesStore.getState().ruleSet).toEqual(DEFAULT_RULE_SET)
    await user.click(screen.getByRole('button', { name: /Undo/ }))
    expect(useRulesStore.getState().ruleSet.name).toBe('Mine')
  })

  it('disables adding rules at the maximum', async () => {
    for (let i = 0; i < 50; i += 1) useRulesStore.getState().addRule({ selector: 'h1' })
    await renderPage()
    expect(screen.getByRole('button', { name: /Add rule/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Add example rules/ })).toBeDisabled()
  })

  it('exports the rules as a JSON download without internal ids', async () => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, name: 'Export me', rules: [createRule({ label: 'H', selector: 'h1', target: 'name' })] })
    let blob: Blob | null = null
    Object.assign(URL, { createObjectURL: (value: Blob) => { blob = value; return 'blob:test' }, revokeObjectURL: () => undefined })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    await renderPage()
    await user.click(screen.getByRole('button', { name: /Export/ }))
    expect(click).toHaveBeenCalled()
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsText(blob as unknown as Blob)
    })
    expect(text).toContain('"name": "Export me"')
    expect(text).not.toContain('"id"')
    click.mockRestore()
  })

  it('imports a rule set, tells the user what happened and can undo it', async () => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, name: 'Before', rules: [] })
    await renderPage()
    const file = new File([serializeRuleSet({ ...DEFAULT_RULE_SET, name: 'Imported', rules: [createRule({ label: 'H', selector: 'h1', target: 'name' })] })], 'rules.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Import a rule set JSON file'), file)
    expect(await screen.findByText(/Imported 1 rule/)).toBeInTheDocument()
    expect(useRulesStore.getState().ruleSet.name).toBe('Imported')
    await user.click(screen.getByRole('button', { name: /Undo/ }))
    expect(useRulesStore.getState().ruleSet.name).toBe('Before')
  })

  it.each([
    ['not json at all', 'rules.json', /not valid JSON/],
    ['{"version":1,"rules":[{"target":"password","selector":"x"}]}', 'rules.json', /unknown target/],
  ])('refuses a bad import (%s)', async (content, name, message) => {
    const user = userEvent.setup()
    useRulesStore.getState().setRuleSet({ ...DEFAULT_RULE_SET, name: 'Untouched' })
    await renderPage()
    await user.upload(screen.getByLabelText('Import a rule set JSON file'), new File([content], name, { type: 'application/json' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(useRulesStore.getState().ruleSet.name).toBe('Untouched')
  })

  it('refuses an oversized import file', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.upload(screen.getByLabelText('Import a rule set JSON file'), new File(['x'.repeat(250_000)], 'big.json', { type: 'application/json' }))
    expect(await screen.findByText(/too large to be a rule set/)).toBeInTheDocument()
  })
})
