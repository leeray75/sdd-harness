import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AddServerWizard } from '../../src/renderer/models/AddServerWizard';
import { AddProviderDialog } from '../../src/renderer/models/AddProviderDialog';
import { RemoveProviderDialog } from '../../src/renderer/models/RemoveProviderDialog';

// The Add a server wizard's first step (p8-add-server, T4). The page is rendered to static markup: the title, the three
// step pills with step 1 current and step 3 future, and the eight server cards with their detail lines. The later steps,
// the fields and the buttons are covered by the e2e (tests/e2e/models.spec.ts). The state rules are in add-server.test.ts.

function markupOf(): string {
  return renderToStaticMarkup(createElement(AddServerWizard, { onDone: () => undefined }));
}

describe('the wizard, step 1 (G1, AC7)', () => {
  it('shows the title, the subtitle and the three step pills, with step 1 current and step 3 future', () => {
    const html = markupOf();
    expect(html).toContain('Add a self-hosted server');
    expect(html).toContain('Open-weight models on your own hardware or network.');
    expect(html).toContain('aria-current="step"');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('add-server__step--current');
    expect(html).toContain('add-server__step--future');
    expect(html).toContain('Test and assign');
  });

  it('shows one radio card per server type, in the presets order, with the design detail lines', () => {
    const html = markupOf();
    const labels = [
      'vLLM',
      'Ollama',
      'LM Studio',
      'llama.cpp server',
      'TGI / SGLang',
      'LiteLLM',
      'agentgateway',
      'Other',
    ];
    let at = 0;
    for (const label of labels) {
      const found = html.indexOf(`add-server__card-name">${label}<`, at);
      expect(found, label).toBeGreaterThanOrEqual(at);
      at = found;
    }
    expect(html.match(/type="radio" name="preset"/g)).toHaveLength(8);
    expect(html).toContain('OpenAI-compatible · :8000');
    expect(html).toContain('Any OpenAI- or Anthropic-format URL');
  });

  it('checks vLLM by default and offers Next and Cancel', () => {
    const html = markupOf();
    const vllmInput = html.slice(
      html.indexOf('value="vllm"') - 200,
      html.indexOf('value="vllm"') + 200,
    );
    expect(vllmInput).toContain('checked=""');
    expect(html).toContain('>Next<');
    expect(html).toContain('>Cancel<');
  });
});

describe('the Add provider and Remove dialogs (p8-add-server, G3, G4)', () => {
  it('the Add provider dialog shows the vendor radio, the name, the key and the three actions', () => {
    const html = renderToStaticMarkup(
      createElement(AddProviderDialog, { onDone: () => undefined }),
    );
    expect(html).toContain('Add a provider');
    expect(html.match(/type="radio" name="[^"]*"/g)).toHaveLength(2);
    expect(html).toContain('>Anthropic<');
    expect(html).toContain('>OpenAI<');
    expect(html).toContain('type="password"');
    expect(html).toContain('value="Anthropic"');
    expect(html).toContain('>Test connection<');
    expect(html).toContain('>Save<');
    expect(html).toContain('>Cancel<');
    // The dialog's own status region is in the dialog from its opening, empty, and visually hidden, so it adds no space (G5, R1-1).
    expect(html).toContain('<p role="status" class="sr-only"></p>');
  });

  it('the Remove confirmation asks the question with the provider name', () => {
    const html = renderToStaticMarkup(
      createElement(RemoveProviderDialog, {
        provider: { id: 'p-1', name: 'gpu-box' },
        onDone: () => undefined,
      }),
    );
    expect(html).toContain(
      'Remove gpu-box? Its key is deleted too, and any job that uses it is set to Not set.',
    );
    expect(html).toContain('>Remove<');
    expect(html).toContain('>Cancel<');
  });
});
