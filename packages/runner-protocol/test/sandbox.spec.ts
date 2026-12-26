/**
 * @fileoverview
 * @summary Tests of the HTML of the sandbox page. `pnpm check:playground` runs the page in Chrome.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { sandboxPage, sandboxScripts } from '../src/index.ts';

describe('the sandbox page', () => {
  it('names the origin of its address, and has both scripts in it', () => {
    const html = sandboxPage('https://Docs-Sandbox.example.net:443/examples/index.html');
    expect(html).toContain('<html lang="en" data-origin="https://docs-sandbox.example.net">');
    const scripts = [...sandboxScripts()];
    expect(scripts.map(([name]) => name)).toEqual(['console-format.js', 'playground-frame.js']);
    for (const [name, text] of scripts) {
      expect(html, name).toContain(text);
      // Such a text would end the script, or start a comment in it.
      expect(text, name).not.toMatch(/<\/script|<!--/i);
    }
    expect(html.match(/<script>/g)).toHaveLength(2);
  });

  it('has an empty body, because the frame shows a body that has content', () => {
    expect(sandboxPage('http://sandbox.localhost:4280/').endsWith('<body></body></html>')).toBe(
      true,
    );
  });

  it('refuses an address that is not on the web, and keeps the address in its attribute', () => {
    for (const address of ['javascript:alert(1)', 'data:text/html,x', 'sandbox.example.com']) {
      expect(() => sandboxPage(address), address).toThrow(TypeError);
    }
    expect(sandboxPage('https://a"onclick="b/')).toContain(
      'data-origin="https://a&quot;onclick=&quot;b"',
    );
  });
});
