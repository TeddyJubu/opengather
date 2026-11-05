// AT-EVT-002 unit layer: a description becomes React elements, never HTML. Markup stays text, only http(s) links
// become anchors (opened safely), and "- " lines become a list.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichText } from './rich-text.tsx';

const html = (text: string) => renderToStaticMarkup(createElement(RichText, { text }));

describe('RichText (AT-EVT-002)', () => {
  it('escapes markup instead of rendering it', () => {
    const out = html('<script>alert(1)</script> <img src=x onerror=alert(2)>');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('links http(s) URLs with safe rel and leaves other schemes as text', () => {
    const out = html('Map: https://example.org/map. Not javascript:alert(1) or data:text/html,x');
    expect(out).toContain('<a href="https://example.org/map" rel="noopener noreferrer nofollow ugc" target="_blank"');
    expect(out).not.toContain('href="javascript:');
    expect(out).not.toContain('href="data:');
    expect(out.match(/<a /g)).toHaveLength(1);
  });

  it('turns "- " lines into one list and blank lines into paragraphs', () => {
    expect(html('Bring a dish.\n- Dates\n- Water\n\nSee you')).toContain(
      '<p>Bring a dish.</p><ul class="ml-6 list-disc"><li>Dates</li><li>Water</li></ul><p>See you</p>',
    );
  });
});
