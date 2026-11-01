// AT-FND-009: primitives wire labels, descriptions and error state for assistive technology, not just visually.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ErrorSummary } from './error-summary';
import { Button, Skeleton, TextField } from './primitives';

// ponytail: regex over static markup; add jsdom when a test needs real DOM behaviour.
const tag = (html: string, name: string) => new RegExp(`<${name}\\b[^>]*>`).exec(html)?.[0] ?? '';
const attr = (el: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(el)?.[1] ?? null;
const textOf = (html: string, id: string) => new RegExp(`id="${id}"[^>]*>(.*?)</p>`).exec(html)?.[1]?.replace(/<[^>]+>/g, '');

describe('TextField', () => {
  it('links the label, hint and error to the input and marks it invalid', () => {
    const html = renderToStaticMarkup(
      h(TextField, { id: 'email', name: 'email', label: 'Email', hint: 'We send a code.', error: 'Enter an email address.' }),
    );
    const input = tag(html, 'input');
    expect(attr(tag(html, 'label'), 'for')).toBe('email');
    expect(attr(input, 'id')).toBe('email');
    expect(attr(input, 'aria-invalid')).toBe('true');
    const described = attr(input, 'aria-describedby')!
      .split(' ')
      .map((id) => textOf(html, id));
    expect(described).toEqual(['We send a code.', 'Error: Enter an email address.']);
  });

  it('keeps the error authoritative and merges a caller description', () => {
    const html = renderToStaticMarkup(
      h(TextField, {
        id: 'email',
        label: 'Email',
        error: 'Enter an email address.',
        'aria-invalid': false,
        'aria-describedby': 'extra',
      }),
    );
    const input = tag(html, 'input');
    expect(attr(input, 'aria-invalid')).toBe('true');
    expect(attr(input, 'aria-describedby')).toBe('extra email-error');
  });

  it('has no error state or dangling description when valid', () => {
    const input = tag(
      renderToStaticMarkup(h(TextField, { id: 'name', name: 'name', label: 'Name', defaultValue: 'নুসরাত' })),
      'input',
    );
    expect(attr(input, 'aria-invalid')).toBeNull();
    expect(attr(input, 'aria-describedby')).toBeNull();
    expect(attr(input, 'value')).toBe('নুসরাত');
  });
});

describe('ErrorSummary', () => {
  it('lists each error as a link to its field and can take focus', () => {
    const html = renderToStaticMarkup(
      h(ErrorSummary, {
        errors: [
          { fieldId: 'name', message: 'Enter your name.' },
          { fieldId: 'email', message: 'Enter an email address.' },
        ],
      }),
    );
    const summary = tag(html, 'div');
    expect(attr(summary, 'tabindex')).toBe('-1');
    expect(attr(summary, 'role')).toBe('group');
    expect(textOf(html.replace('</h2>', '</p>'), attr(summary, 'aria-labelledby')!)).toBe('There is a problem');
    expect([...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['#name', 'Enter your name.'],
      ['#email', 'Enter an email address.'],
    ]);
  });

  it('renders nothing without errors', () => {
    expect(renderToStaticMarkup(h(ErrorSummary, { errors: [] }))).toBe('');
  });
});

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    expect(attr(tag(renderToStaticMarkup(h(Button, null, 'Save')), 'button'), 'type')).toBe('button');
  });

  it('renders its child element with button styling when asChild is set', () => {
    const html = renderToStaticMarkup(h(Button, { asChild: true }, h('a', { href: '/system' }, 'Status')));
    expect(html).not.toContain('<button');
    expect(attr(tag(html, 'a'), 'href')).toBe('/system');
    expect(attr(tag(html, 'a'), 'class')).toContain('min-h-11');
  });
});

describe('Skeleton', () => {
  it('is hidden from assistive technology', () => {
    expect(attr(tag(renderToStaticMarkup(h(Skeleton, { className: 'h-8' })), 'div'), 'aria-hidden')).toBe('true');
  });
});
