import type { ProjectFile } from '../src';

/**
 * Il grafo sintetico del Requisito 16, scritto come documenti: 300 requisiti (60 principali e 240 figli) in
 * `requirements.md` e 50 ADR in `adr/` con da 1 a 8 decisioni, come `prototypes/diagram-lib/data/graph-large.json`.
 * I numeri casuali sono deterministici, così il grafo è sempre lo stesso.
 */
export function syntheticProject(): ProjectFile[] {
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;

  const numbers: string[] = [];
  for (let i = 1; i <= 300; i++) {
    numbers.push(i <= 60 ? String(i) : `${1 + ((i - 61) % 60)}.${1 + Math.floor((i - 61) / 60)}`);
  }
  numbers.sort((a, b) => {
    const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
    return x[0]! - y[0]! || (x[1] ?? 0) - (y[1] ?? 0);
  });

  const req = ['# Requisiti sintetici', ''];
  for (const n of numbers) {
    req.push(
      `## Requisito ${n} - Requisito sintetico ${n}`,
      `- **Priorità:** ${pick(['alta', 'media', 'bassa'])}`,
      `- **Stato:** ${pick(['✅ accettato', '🟡 proposto'])}`,
      '',
      `Testo del requisito ${n}, che cita Req-${pick(numbers)} e ADR-${1 + Math.floor(rnd() * 50)}.`,
      '',
    );
  }
  const files: ProjectFile[] = [{ path: 'spec/requirements.md', text: req.join('\n') }];

  for (let a = 1; a <= 50; a++) {
    const decisions = 1 + Math.floor(rnd() * 8);
    const lines = [
      `# ADR ${a} - ADR sintetico ${a}`,
      '- **Stato:** ✅ accettato',
      `- **Correlato:** [Req-${pick(numbers)}](../requirements.md#req-${pick(numbers)}), Req-${pick(numbers)}`,
      ...(a > 1 && rnd() < 0.6 ? [`- **Presuppone:** ADR-${1 + Math.floor(rnd() * (a - 1))}`] : []),
      '',
      '## Contesto',
      `Contesto dell'ADR ${a}.`,
      '',
      '## Decisioni',
      '',
    ];
    for (let d = 1; d <= decisions; d++) {
      lines.push(
        `### D${d} - Decisione ${d} dell'ADR ${a}`,
        `- **Soddisfa:** Req-${pick(numbers)}`,
        '',
        `Testo della decisione, che cita Req-${pick(numbers)} e D${1 + Math.floor(rnd() * decisions)}.`,
        '',
      );
    }
    files.push({
      path: `spec/adr/ADR-${String(a).padStart(3, '0')}-sintetico.md`,
      text: lines.join('\n'),
    });
  }
  return files;
}
