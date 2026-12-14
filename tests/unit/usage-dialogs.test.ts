import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsageDialogHost } from '../../src/renderer/models/UsageDialogs';
import {
  budgetFormCents,
  budgetFormProblem,
  budgetPrefill,
  EMPTY_PRICE_FORM,
  noProblems,
  pricePrefill,
  priceFormProblems,
  priceFormRequest,
  shownProblems,
  type PriceFormValues,
} from '../../src/renderer/models/usage-dialog-form';
import type { PriceRow } from '../../src/shared/usage-page';
import { SETTINGS_REASONS } from '../../src/shared/usage-settings';

// The Usage and budgets dialogs (p9-usage-page-and-budgets, G1, G3, G7, AC9 part). The form rules and their reasons are checked
// as values; the four dialogs are drawn to static markup. Focus, Escape and Enter are a browser's job (a native modal dialog,
// as the Add provider dialog is) and are checked by the e2e walk, since this environment has no DOM.

const FILLED: PriceFormValues = {
  model: 'gpt-4o',
  input: '2.5',
  output: '10',
  cacheRead: '',
  cacheWrite: '',
};

function row(over: Partial<PriceRow> = {}): PriceRow {
  return {
    key: 'gpt-4o',
    source: 'list',
    sourceText: 'List price, read on 2026-12-13',
    prices: { input: 2.5, output: 10, cacheRead: 1.25, cacheWrite: 2.5 },
    userPrice: null,
    canUseList: false,
    canRemove: false,
    longPromptText: null,
    ...over,
  };
}

describe('the price form (p9 G1, G7)', () => {
  it('takes a filled form with empty cache prices, as cache prices that use the input price', () => {
    expect(noProblems(priceFormProblems(FILLED, false))).toBe(true);
    expect(priceFormRequest(FILLED, false, 'gpt-4o')).toEqual({
      model: 'gpt-4o',
      input: 2.5,
      output: 10,
      cacheRead: null,
      cacheWrite: null,
    });
  });

  it('gives each bad field its fixed reason, and saves nothing', () => {
    const bad: PriceFormValues = {
      model: '',
      input: '',
      output: '10001',
      cacheRead: '0.00001',
      cacheWrite: '$1',
    };
    expect(priceFormProblems(bad, true)).toEqual({
      model: SETTINGS_REASONS.model,
      input: SETTINGS_REASONS.priceRequired,
      output: SETTINGS_REASONS.price,
      cacheRead: SETTINGS_REASONS.price,
      cacheWrite: SETTINGS_REASONS.price,
    });
    expect(priceFormRequest(bad, true, '')).toBeNull();
  });

  it('keeps a model name for Edit and asks for one only for Add a price', () => {
    expect(noProblems(priceFormProblems({ ...FILLED, model: '' }, false))).toBe(true);
    expect(priceFormProblems({ ...FILLED, model: '' }, true).model).toBe(SETTINGS_REASONS.model);
    expect(
      priceFormRequest({ ...FILLED, model: 'Vendor/Qwen-Flash-2026-01-02' }, true, ''),
    ).toMatchObject({
      model: 'qwen-flash',
    });
  });

  it('takes a price of 0 and the four-decimal limit, and refuses more decimals', () => {
    expect(noProblems(priceFormProblems({ ...FILLED, input: '0', output: '0.0001' }, false))).toBe(
      true,
    );
    expect(priceFormProblems({ ...FILLED, input: '0.00001' }, false).input).toBe(
      SETTINGS_REASONS.price,
    );
  });

  it('shows a reason once its field changed or a save was tried, never before', () => {
    const problems = priceFormProblems(EMPTY_PRICE_FORM, true);
    expect(shownProblems(problems, {}, false)).toEqual({});
    expect(shownProblems(problems, { input: true }, false)).toEqual({
      input: SETTINGS_REASONS.priceRequired,
    });
    expect(Object.keys(shownProblems(problems, {}, true)).sort()).toEqual([
      'input',
      'model',
      'output',
    ]);
  });

  it('pre-fills an Edit dialog with the price in use, and a list price with its cache prices', () => {
    expect(pricePrefill(row())).toEqual({
      model: 'gpt-4o',
      input: '2.5',
      output: '10',
      cacheRead: '1.25',
      cacheWrite: '2.5',
    });
    const user = row({
      source: 'user',
      sourceText: 'Your price',
      userPrice: { model: 'gpt-4o', input: 1, output: 2, cacheRead: null, cacheWrite: 0.5 },
      prices: { input: 1, output: 2, cacheRead: 1, cacheWrite: 0.5 },
    });
    expect(pricePrefill(user)).toEqual({
      model: 'gpt-4o',
      input: '1',
      output: '2',
      cacheRead: '',
      cacheWrite: '0.5',
    });
  });
});

describe('the budget form (p9 G3, G7)', () => {
  it('reads a budget in dollars as whole cents, and refuses what is out of range', () => {
    expect(budgetFormCents('50.5')).toBe(5050);
    expect(budgetFormCents('1000000.00')).toBe(100_000_000);
    expect(budgetFormProblem('0')).toBe(SETTINGS_REASONS.budget);
    expect(budgetFormProblem('1000000.01')).toBe(SETTINGS_REASONS.budget);
    expect(budgetFormProblem('$50')).toBe(SETTINGS_REASONS.budget);
    expect(budgetFormCents('abc')).toBeNull();
    expect(budgetFormProblem('0.01')).toBeNull();
  });

  it('opens a change with the budget as two decimals, and a new budget empty', () => {
    expect(budgetPrefill(5000)).toBe('50.00');
    expect(budgetPrefill(5)).toBe('0.05');
    expect(budgetPrefill(null)).toBe('');
  });
});

describe('the four dialogs (p9 G7, AC9 part)', () => {
  const base = {
    providerId: '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e',
    name: 'Claude',
    onDone: () => undefined,
  };

  it('draws Edit price for the model, with its fields, the list note and Save and Cancel', () => {
    const markup = renderToStaticMarkup(
      createElement(UsageDialogHost, {
        dialog: { kind: 'edit-price', row: row() },
        onDone: base.onDone,
      }),
    );
    expect(markup).toContain('<dialog');
    expect(markup).toContain('Edit the price of gpt-4o');
    expect(markup).toContain('Input price, per million tokens');
    expect(markup).toContain('Output price, per million tokens');
    expect(markup).toContain('Cache read price (optional)');
    expect(markup).toContain('Cache write price (optional)');
    expect(markup).toContain('applies to every prompt length');
    expect(markup).toContain('>Save<');
    expect(markup).toContain('>Cancel<');
    expect(markup).toContain('aria-labelledby=');
    expect(markup).not.toContain('Model name');
    // Nothing is wrong yet, so no reason shows.
    expect(markup).not.toContain('role="alert"');
  });

  it('draws Add a price with a model name field, and no reason before a field is changed', () => {
    const markup = renderToStaticMarkup(
      createElement(UsageDialogHost, { dialog: { kind: 'add-price' }, onDone: base.onDone }),
    );
    expect(markup).toContain('Add a price');
    expect(markup).toContain('Model name');
    expect(markup).not.toContain(SETTINGS_REASONS.model);
    expect(markup).not.toContain(SETTINGS_REASONS.priceRequired);
  });

  it('draws Set a monthly budget for a provider with no budget yet', () => {
    const markup = renderToStaticMarkup(
      createElement(UsageDialogHost, {
        dialog: { kind: 'set-budget', providerId: base.providerId, name: base.name, cents: null },
        onDone: base.onDone,
      }),
    );
    expect(markup).toContain('Set a monthly budget for Claude');
    expect(markup).toContain('Monthly budget, in US dollars');
    expect(markup).toContain('Nothing is stopped');
    expect(markup).not.toContain('value="5');
  });

  it('draws Change the monthly budget with the current amount in the field', () => {
    const markup = renderToStaticMarkup(
      createElement(UsageDialogHost, {
        dialog: { kind: 'set-budget', providerId: base.providerId, name: base.name, cents: 5000 },
        onDone: base.onDone,
      }),
    );
    expect(markup).toContain('Change the monthly budget of Claude');
    expect(markup).toContain('value="50.00"');
  });
});
