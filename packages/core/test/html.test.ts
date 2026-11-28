import { describe, expect, it } from 'vitest';
import markdownIt from 'markdown-it';
import {
  allWarnings,
  elementDetail,
  readProject,
  renderDocument,
  resolveProject,
  type ProjectFile,
} from '../src';
import { allowedHtml } from '../src/html';

/** Il progetto di un solo requisito con `body` come testo, letto e reso in HTML. */
function render(body: string) {
  const files: ProjectFile[] = [
    { path: 'spec/requirements/REQ-1-a.md', text: `# Requisito 1 - A\n\n${body}\n` },
    { path: 'spec/requirements/REQ-2-b.md', text: '# Requisito 2 - B\n' },
  ];
  const project = resolveProject(readProject(files));
  const html = renderDocument(project, files[0]!.path, files[0]!.text!)!.html;
  const element = project.content.documents[0]!.elements[0]!;
  return {
    html,
    references: element.references.map((r) => r.target),
    lines: element.references.map((r) => `${r.target}@${r.line}`),
    element,
    warnings: allWarnings(project.content),
  };
}

describe('HTML nei documenti (ADR-006 D6; format-archcentric.md, sezione 2.1)', () => {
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

  it('un attributo non ammesso con il nome di una proprietà degli oggetti viene tolto, senza errori', () => {
    const { html } = render(
      'x <b constructor="x" __proto__="y" toString="z">a</b>\n\n<table><tr><td __proto__="x" hasOwnProperty=1>b</td></tr></table>',
    );
    expect(html).toContain('x <b>a</b>');
    expect(html).toContain('<td>b</td>');
  });

  it('una chiusura in un paragrafo chiude il tag aperto dal blocco HTML, e il resto del documento ne resta fuori', () => {
    const { html } = render(
      '<details>\n<summary>S</summary>\n\ncorpo</details>\n\n## Requisito 1.1 - Dopo\n\nfuori',
    );
    expect(html).not.toContain('&lt;/details&gt;');
    expect(html).toMatch(/corpo<\/details><\/div>\n<h2[^>]*>Requisito 1.1 - Dopo<\/h2>/);
    expect(html.trimEnd().endsWith('</details>')).toBe(false);
  });

  it('un tag aperto da un blocco HTML in una voce di elenco si chiude con la voce', () => {
    const { html } = render('- <details>\n  <summary>S</summary>\n- dopo');
    expect(html).toContain('<li>\n<details>\n<summary>S</summary>\n</details></li>\n<li>dopo</li>');
  });

  it('un tag di blocco in un paragrafo lo trasforma in un div; un <li> fuori da un elenco HTML resta testo', () => {
    const { html } = render(
      'Vedi <details><summary>x</summary>y</details> dopo\n\n- a <li>b\n\n<ul><li>uno<li>due</ul>',
    );
    expect(html).toContain(
      '<div class="vs-paragraph" data-line="3">Vedi <details><summary>x</summary>y</details> dopo</div>',
    );
    expect(html).toContain('<li>a &lt;li&gt;b</li>');
    expect(html).toContain('<ul><li>uno<li>due</li></li></ul>');
  });

  it('i blocchi HTML hanno la loro riga, su un segnaposto', () => {
    const { html } = render('Prima.\n\n<table>\n<tr><td>a</td></tr>\n</table>');
    expect(html).toContain('<span class="vs-line" data-line="5"></span><table>');
  });

  it('un commento che finisce con --> in un blocco HTML non si vede, comunque sia scritto', () => {
    const { html } = render('<!--\nnota privata Req-2\n---->\n\n<!-- a -- b -->\n\nfine');
    expect(html).not.toContain('nota');
    expect(html).not.toContain('a -- b');
    expect(html).toContain('fine');
  });

  it('i riferimenti dopo un commento o un tag su più righe hanno la loro riga', () => {
    expect(render('Testo <!-- nota\naltro --> Req-2').lines).toEqual(['Req-2@4']);
    expect(render('Testo <b\nopen>b</b> Req-2').lines).toEqual(['Req-2@4']);
    expect(render('[link <!-- a\nb -->](x.md) e\nReq-2').lines).toEqual(['Req-2@5']);
  });

  it('i commenti e i tag non fanno parte del valore di un attributo', () => {
    const files: ProjectFile[] = [
      {
        path: 'spec/requirements.md',
        text: [
          '# Requisiti',
          '',
          '## Requisito 1 - A',
          '- **Stato:** Accettato <!-- era',
          '  Bozza -->',
          '- **Priorità:** <b>Alta</b>',
          '',
          '## Requisito 2 - B',
          '- **Stato:** <!-- era Accettato --> Bozza',
          '',
        ].join('\n'),
      },
    ];
    const project = resolveProject(readProject(files));
    const [a, b] = project.content.documents[0]!.elements as unknown as [
      { attributes: { value: string }[]; status?: string; values?: Record<string, string> },
      { attributes: { value: string }[]; status?: string },
    ];
    expect(a.attributes.map((x) => x.value)).toEqual(['Accettato', '<b>Alta</b>']);
    expect(a.status).toBe('accepted');
    expect(a.values).toEqual({ priority: 'high' });
    expect(b.attributes[0]!.value).toBe('Bozza');
    expect(b.status).toBe('proposed');
    expect(
      allWarnings(project.content).filter((w) => w.kind === 'valore-non-riconosciuto'),
    ).toEqual([]);
  });

  it("l'estratto di un elemento dentro un <details> aperto prima non mostra la chiusura come testo", () => {
    const text = [
      '# ADR 001 - Token',
      '',
      '## Decisioni',
      '',
      '### D1 - Uno',
      'Testo.',
      '',
      '<details>',
      '<summary>Altre</summary>',
      '',
      '### D2 - Due',
      'Vedi Req-1 </b> qui.',
      '',
      '</details>',
      '',
    ].join('\n');
    const files: ProjectFile[] = [
      { path: 'spec/decisions/ADR-001-token.md', text },
      { path: 'spec/requirements/REQ-1-a.md', text: '# Requisito 1 - A\n' },
    ];
    const project = resolveProject(readProject(files));
    const d = elementDetail(project, 'ADR-001/D2', text)!;
    expect(d.html).not.toContain('details');
    // Una chiusura che non chiude niente, nemmeno prima dell'estratto, resta testo come nel documento.
    expect(d.html).toContain('qui');
    expect(d.html).toContain('&lt;/b&gt;');
    const full = renderDocument(project, files[0]!.path, text)!.html;
    expect(full).toContain('&lt;/b&gt;');
    expect(full).toContain('qui.</p>\n<span class="vs-line" data-line="14"></span></details>');
  });

  it('senza le regole HTML di markdown-it, il testo resta testo invece di fallire', () => {
    const md = markdownIt('commonmark', { html: true });
    md.block.ruler.__rules__ = md.block.ruler.__rules__.filter((r) => r.name !== 'html_block');
    expect(allowedHtml(md)).toBe(false);
    expect(md.render('<b>x</b>')).toBe('<p>&lt;b&gt;x&lt;/b&gt;</p>\n');
  });
});
