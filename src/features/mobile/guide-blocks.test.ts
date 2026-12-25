import { describe, expect, it } from 'vitest';
import { render } from '@almash/kit/guides';
import { forApps, guideBlocks } from './guide-blocks';

const md = ['## Book a clean', 'Plain *words* and **a button**.', '1. Open the quote', '2. Pick a date', '- one', '- two', '> Tip: save the email', '', '> Watch out: deposits are not refunded late', '| a | b |', '| --- | --- |', '| 1 | 2 |', ':::flow', 'Ask | you ask', 'Quote | we answer', ':::', '![A phone](/guides/img/a.jpg "phone; size: 390 645")'].join('\n');

describe('the guide as native blocks', () => {
  it('turns every construct of the kit Markdown into a block', () => {
    const b = guideBlocks(render(md).html);
    expect(b.map((x) => x.t)).toEqual(['h2', 'p', 'steps', 'ul', 'tip', 'warn', 'table', 'flow', 'img']);
    expect(b[1]).toMatchObject({ text: 'Plain words and a button.' });
    expect(b[2]).toMatchObject({ items: ['Open the quote', 'Pick a date'], start: 1 });
    expect(b[4]).toMatchObject({ label: 'Tip', text: 'save the email' });
    expect(b[6]).toMatchObject({ head: ['a', 'b'], rows: [['1', '2']] });
    expect(b[7]).toMatchObject({ items: [{ title: 'Ask', detail: 'you ask' }, { title: 'Quote', detail: 'we answer' }] });
    expect(b[8]).toMatchObject({ src: '/guides/img/a.jpg', phone: true });
  });
  it('an installed app gets its table cells bare, with every word of them', () => {
    const html = render('| a | b |\n| --- | --- |\n| 1 | 2 |').html;
    expect(html).toContain('<td data-label="a">');
    expect(forApps({ title: 't', sections: [{ html }] }).sections[0]!.html).toContain('<tr><td>1</td><td>2</td></tr>');
  });
  it('shows author text as text and drops an unsafe image address', () => {
    const b = guideBlocks(render('Use <b>this</b> & [x](javascript:alert(1))').html);
    expect(b[0]).toMatchObject({ text: 'Use <b>this</b> & [x](javascript:alert(1))' });
    expect(guideBlocks('<figure class="gd-fig gd-fig--desk"><img src="//evil.test/x.jpg" alt=""></figure>')).toEqual([]);
  });
});
