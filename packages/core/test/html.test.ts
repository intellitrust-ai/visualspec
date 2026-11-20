import { describe, expect, it } from 'vitest';
import { readProject, renderDocument, resolveProject, type ProjectFile } from '../src';

/** Il progetto di un solo requisito con `body` come testo, letto e reso in HTML. */
function render(body: string) {
  const files: ProjectFile[] = [
    { path: 'spec/requirements/REQ-1-a.md', text: `# Requisito 1 - A\n\n${body}\n` },
    { path: 'spec/requirements/REQ-2-b.md', text: '# Requisito 2 - B\n' },
  ];
  const project = resolveProject(readProject(files));
  const html = renderDocument(project, files[0]!.path, files[0]!.text!)!.html;
  const element = project.read.documents[0]!.elements[0]!;
  return { html, references: element.references.map((r) => r.target) };
}

describe('HTML nei documenti (ADR-006 D6; format.md, sezione 2.1)', () => {
  it('i tag ammessi passano, riscritti; gli altri restano testo', () => {
    const { html } = render(
      'Uno<br>due<BR/>tre, H<sub>2</sub>O, <B>forte</B>, <ins>sotto</ins>, <span>no</span>, <kbd>Ctrl</kbd>.',
    );
    expect(html).toContain(
      'Uno<br>due<br>tre, H<sub>2</sub>O, <b>forte</b>, <ins>sotto</ins>, &lt;span&gt;no&lt;/span&gt;, &lt;kbd&gt;Ctrl&lt;/kbd&gt;.',
    );
  });

  it('un <br> in una cella di tabella va a capo, e i riferimenti intorno restano riferimenti', () => {
    const { html, references } = render('| A | B |\n|---|---|\n| Req-2<br>Req-1 | x |');
    expect(html).toContain('<td><a href="#" class="vs-ref" data-ref="Req-2">Req-2</a><br><a');
    expect(references).toEqual(['Req-2', 'Req-1']);
  });

  it('degli attributi restano solo quelli ammessi, con valori controllati', () => {
    const { html } = render(
      [
        '<table class="vs-ref" data-ref="Req-2" style="color:red">',
        '<tr><td colspan="2" rowspan=3 align="CENTER" onclick="x()">a</td><td colspan="2x" align="middle">b</td></tr>',
        '</table>',
        '',
        '<details open class="x"><summary title="t">S</summary>',
        '',
        'testo',
        '',
        '</details>',
        '',
        '<ol start="3" type="a"><li>c</li></ol>',
      ].join('\n'),
    );
    expect(html).toContain(
      '<table>\n<tr><td colspan="2" rowspan="3" align="center">a</td><td>b</td></tr>\n</table>',
    );
    expect(html).toContain('<details open><summary>S</summary>');
    expect(html).toContain('<ol start="3"><li>c</li></ol>');
    expect(html).not.toMatch(/class="x"|style=|onclick|title="t"|type="a"/);
  });

  it('script, eventi e indirizzi pericolosi non diventano mai HTML', () => {
    const { html } = render(
      [
        '<script>alert(1)</script>',
        '',
        'Testo <img src=x onerror="alert(1)"> e <a href="javascript:alert(1)">link</a>.',
        '',
        '<iframe src="https://example.com"></iframe>',
        '',
        '<details><summary>x</summary><script>alert(2)</script><img src=x onerror=alert(3)></details>',
        '',
        '<b onmouseover="alert(4)">b</b> <SCRIPT>alert(5)</SCRIPT>',
      ].join('\n'),
    );
    expect(html).not.toMatch(/<script|<img|<iframe|<a href="javascript|onerror="|onmouseover/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain(
      '<details><summary>x</summary>&lt;script&gt;alert(2)&lt;/script&gt;&lt;img src=x onerror=alert(3)&gt;</details>',
    );
    expect(html).toContain('<b>b</b> &lt;SCRIPT&gt;');
  });

  it('nessun attributo di marcatura scritto nel documento arriva al client', () => {
    const { html } = render(
      '<div class="vs-diagram" data-diagram="0">x</div>\n\nTesto <b data-element="Req-2" class="vs-ref">b</b>.',
    );
    expect(html).not.toMatch(/<div|data-diagram="|data-element="Req-2"|<b class/);
    expect(html).toContain('<b>b</b>');
  });

  it('i tag lasciati aperti si chiudono, le chiusure senza apertura restano testo', () => {
    const inline = render('Testo <b>aperto e Req-2.\n\nAltro </i> testo.').html;
    expect(inline).toContain(
      '<b>aperto e <a href="#" class="vs-ref" data-ref="Req-2">Req-2</a>.</b></p>',
    );
    expect(inline).toContain('Altro &lt;/i&gt; testo.');

    const block = render('<details>\n<summary>S</summary>\n\nfine').html;
    expect(block.trimEnd().endsWith('</details>')).toBe(true);
    expect(render('<table>\n</td></tr>\n</table>').html).toContain(
      '&lt;/td&gt;&lt;/tr&gt;\n</table>',
    );
  });

  it('i commenti non si vedono', () => {
    const { html, references } = render('Prima <!-- nota Req-2 --> dopo.\n\n<!--\nblocco\n-->');
    expect(html).toContain('Prima  dopo.');
    expect(html).not.toContain('nota');
    expect(html).not.toContain('blocco');
    expect(references).toEqual([]);
  });

  it('dentro un blocco HTML il testo non è markdown; con le righe vuote lo torna', () => {
    const chiuso = render('<details>\n<summary>S</summary>\nVedi **Req-2**.\n</details>');
    expect(chiuso.references).toEqual([]);
    expect(chiuso.html).toContain('Vedi **Req-2**.');

    const aperto = render('<details>\n<summary>S</summary>\n\nVedi **Req-2**.\n\n</details>');
    expect(aperto.references).toEqual(['Req-2']);
    expect(aperto.html).toContain(
      '<strong><a href="#" class="vs-ref" data-ref="Req-2">Req-2</a></strong>',
    );
  });

  it('una riga che inizia con un tag non ammesso resta markdown, come senza HTML', () => {
    const { html, references } = render('<nome>\nVedi **Req-2**.');
    expect(references).toEqual(['Req-2']);
    expect(html).toContain('<p data-line="3">&lt;nome&gt;\nVedi <strong>');
  });

  it('il testo resta codificato, le entità valide restano entità', () => {
    const { html } = render(
      '<table><caption>a &amp; b & c &nbsp; "d" &#x41; &bogus</caption></table>',
    );
    expect(html).toContain(
      '<caption>a &amp; b &amp; c &nbsp; &quot;d&quot; &#x41; &amp;bogus</caption>',
    );
  });
});
