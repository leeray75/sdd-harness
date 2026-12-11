import { describe, expect, it } from 'vitest';
import {
  connectPrefill,
  connectionRequestOf,
  effectiveAddress,
  FORM_REASONS,
  HOSTED_VENDORS,
  hostedFormProblem,
  hostedNameOf,
  hostedTestInputsOf,
  hostedTestMatches,
  initialServerForm,
  nextStep,
  offersFormatChoice,
  pillState,
  previousStep,
  REMOVE_TEXT,
  serverCards,
  serverFormProblem,
  serverRequestOf,
  SERVER_DETAILS,
  testFailureOf,
  testInputsOf,
  testMatches,
  TEST_TEXTS,
  type ServerForm,
} from '../../src/shared/add-server';
import { getServerPreset, SERVER_PRESETS } from '../../src/shared/server-presets';

// The shared rules of the Add a server wizard and the Add provider dialog (p8-add-server, AC1). Pure functions only.

function formFor(presetId: string): ServerForm {
  const preset = getServerPreset(presetId);
  if (preset === undefined) throw new Error('test preset missing');
  return initialServerForm(preset);
}

describe('the step-1 cards', () => {
  it('has one card per preset, in the presets order, with the design detail lines', () => {
    const cards = serverCards();
    expect(cards.map((card) => card.id)).toEqual(SERVER_PRESETS.map((preset) => preset.id));
    expect(cards.map((card) => [card.label, card.detail])).toEqual([
      ['vLLM', 'OpenAI-compatible · :8000'],
      ['Ollama', 'OpenAI-compatible · :11434/v1'],
      ['LM Studio', 'OpenAI-compatible · :1234'],
      ['llama.cpp server', 'OpenAI-compatible · :8080'],
      ['TGI / SGLang', 'OpenAI-compatible'],
      ['LiteLLM', 'Gateway to many providers'],
      ['agentgateway', 'Gateway for models and tools'],
      ['Other', 'Any OpenAI- or Anthropic-format URL'],
    ]);
    expect(Object.keys(SERVER_DETAILS)).toHaveLength(8);
  });
});

describe('the step-2 prefill and the format choice', () => {
  it('prefills the name and the default address, with the design hint', () => {
    expect(connectPrefill(getServerPreset('vllm')!)).toEqual({
      name: 'vLLM',
      address: 'http://localhost:8000',
      hint: 'Filled in from the vLLM default. Change the host if needed.',
    });
  });

  it('leaves the address empty and required when the preset has no default', () => {
    const prefill = connectPrefill(getServerPreset('tgi-sglang')!);
    expect(prefill.address).toBe('');
    expect(prefill.name).toBe('TGI / SGLang');
    expect(formFor('tgi-sglang').address).toBe('');
    expect(serverFormProblem(formFor('tgi-sglang'))).toBe(FORM_REASONS.address);
  });

  it('offers the format choice only for the two-format presets', () => {
    const offered = SERVER_PRESETS.filter((preset) => offersFormatChoice(preset)).map((p) => p.id);
    expect(offered).toEqual(['agentgateway', 'other']);
  });

  it('starts a form with the first format, no headers and the private flag on', () => {
    expect(formFor('agentgateway')).toMatchObject({
      format: 'openai',
      headers: [],
      private: true,
    });
  });
});

describe('the form checks', () => {
  it('accepts a prefilled default form', () => {
    expect(serverFormProblem(formFor('vllm'))).toBeNull();
  });

  it('refuses a blank name and a name with a line break, with the fixed reason', () => {
    expect(serverFormProblem({ ...formFor('vllm'), name: '   ' })).toBe(FORM_REASONS.name);
    expect(serverFormProblem({ ...formFor('vllm'), name: 'a\nb' })).toBe(FORM_REASONS.name);
    expect(serverFormProblem({ ...formFor('vllm'), name: 'x'.repeat(101) })).toBe(
      FORM_REASONS.name,
    );
  });

  it('refuses an address that is not http or https, or that holds a user name', () => {
    expect(serverFormProblem({ ...formFor('vllm'), address: 'ftp://host' })).toBe(
      FORM_REASONS.addressRule,
    );
    expect(serverFormProblem({ ...formFor('vllm'), address: 'http://u:p@host' })).toBe(
      FORM_REASONS.addressRule,
    );
    expect(serverFormProblem({ ...formFor('vllm'), address: 'not a url' })).toBe(
      FORM_REASONS.addressRule,
    );
  });

  it('uses the preset default when the address is blank and the preset has one', () => {
    const form = { ...formFor('vllm'), address: '  ' };
    expect(serverFormProblem(form)).toBeNull();
    expect(effectiveAddress(form)).toBe('http://localhost:8000');
  });

  it('refuses a reserved header such as Authorization with the fixed reason', () => {
    const form = {
      ...formFor('vllm'),
      headers: [{ name: 'Authorization', value: 'Bearer x' }],
    };
    expect(serverFormProblem(form)).toBe(FORM_REASONS.headerRule);
  });

  it('refuses a header row with a value and an empty name', () => {
    const form = { ...formFor('vllm'), headers: [{ name: ' ', value: 'v' }] };
    expect(serverFormProblem(form)).toBe(FORM_REASONS.headerName);
  });

  it('refuses two headers with the same name, ignoring case', () => {
    const form = {
      ...formFor('vllm'),
      headers: [
        { name: 'X-Team', value: 'a' },
        { name: 'x-team', value: 'b' },
      ],
    };
    expect(serverFormProblem(form)).toBe(FORM_REASONS.headerDuplicate);
  });

  it('skips a blank header row', () => {
    const form = { ...formFor('vllm'), headers: [{ name: '', value: '' }] };
    expect(serverFormProblem(form)).toBeNull();
  });

  it('builds the save request with trimmed fields and the header record', () => {
    const request = serverRequestOf({
      ...formFor('vllm'),
      name: '  gpu-box ',
      headers: [{ name: ' X-Team ', value: 'platform' }],
    });
    expect(request).toEqual({
      kind: 'server',
      name: 'gpu-box',
      preset: 'vllm',
      address: 'http://localhost:8000',
      format: 'openai',
      headers: { 'X-Team': 'platform' },
      private: true,
    });
    expect(connectionRequestOf(formFor('vllm'))).not.toHaveProperty('name');
  });
});

describe('whether a test matches the form', () => {
  it('matches the same fields and key, and not after a change that reaches the server', () => {
    const form = formFor('vllm');
    const tested = testInputsOf(form, 'k1');
    expect(testMatches(tested, form, 'k1')).toBe(true);
    expect(testMatches(tested, { ...form, address: 'http://other:8000' }, 'k1')).toBe(false);
    expect(testMatches(tested, form, 'k2')).toBe(false);
    expect(testMatches(tested, { ...form, format: 'anthropic' }, 'k1')).toBe(false);
    expect(testMatches(tested, { ...form, headers: [{ name: 'X-A', value: 'b' }] }, 'k1')).toBe(
      false,
    );
  });

  it('keeps a match when only the name or the private flag changes', () => {
    const form = formFor('vllm');
    const tested = testInputsOf(form, 'k1');
    expect(testMatches(tested, { ...form, name: 'other' }, 'k1')).toBe(true);
    expect(testMatches(tested, { ...form, private: false }, 'k1')).toBe(true);
  });

  it('is never a match when no test ran', () => {
    expect(testMatches(null, formFor('vllm'), '')).toBe(false);
  });
});

describe('the Test connection texts', () => {
  it('has one fixed text per failure kind, and maps each listing failure to one', () => {
    expect(TEST_TEXTS.unreachable).toBe('The server could not be reached.');
    expect(TEST_TEXTS.timeout).toBe('The server did not answer in time.');
    expect(TEST_TEXTS['refused-key']).toBe('The server refused the key.');
    expect(TEST_TEXTS['not-a-server']).toBe('The address did not answer as a model server.');
    expect(testFailureOf('auth')).toBe('refused-key');
    expect(testFailureOf('network')).toBe('unreachable');
    expect(testFailureOf('timeout')).toBe('timeout');
    expect(testFailureOf('bad-request')).toBe('not-a-server');
    expect(testFailureOf('something the server wrote')).toBe('failed');
  });
});

describe('the vendor defaults and Add provider', () => {
  it('uses the official addresses and formats (D65)', () => {
    expect(HOSTED_VENDORS.anthropic).toEqual({
      label: 'Anthropic',
      address: 'https://api.anthropic.com',
      format: 'anthropic',
    });
    expect(HOSTED_VENDORS.openai).toEqual({
      label: 'OpenAI',
      address: 'https://api.openai.com/v1',
      format: 'openai',
    });
    expect(hostedNameOf('openai')).toBe('OpenAI');
  });

  it('requires a name and a key', () => {
    expect(hostedFormProblem('Anthropic', '')).not.toBeNull();
    expect(hostedFormProblem('  ', 'k')).toBe(FORM_REASONS.name);
    expect(hostedFormProblem('Anthropic', 'k')).toBeNull();
  });

  it('matches a hosted test to its vendor and key, not to the name', () => {
    const tested = hostedTestInputsOf('openai', 'k1');
    expect(hostedTestMatches(tested, 'openai', 'k1')).toBe(true);
    expect(hostedTestMatches(tested, 'anthropic', 'k1')).toBe(false);
    expect(hostedTestMatches(tested, 'openai', 'k2')).toBe(false);
    expect(hostedTestMatches(null, 'openai', 'k1')).toBe(false);
  });
});

describe('the wizard steps and the remove question', () => {
  it('moves from step 1 to step 2 and back, and never past step 2', () => {
    expect(nextStep('type')).toBe('connect');
    expect(nextStep('connect')).toBeNull();
    expect(previousStep('connect')).toBe('type');
    expect(previousStep('type')).toBeNull();
  });

  it('marks step 1 done and step 3 future on step 2', () => {
    expect(pillState('type', 'type')).toBe('current');
    expect(pillState('connect', 'type')).toBe('done');
    expect(pillState('connect', 'connect')).toBe('current');
    expect(pillState('connect', 'test')).toBe('future');
    expect(pillState('type', 'connect')).toBe('future');
  });

  it('asks the remove question with the name', () => {
    expect(REMOVE_TEXT('gpu-box')).toBe(
      'Remove gpu-box? Its key is deleted too, and any job that uses it is set to Not set.',
    );
  });
});
