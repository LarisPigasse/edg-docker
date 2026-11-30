// =============================================================================
// Demo — un PDF di prova, generato al momento (fase 4, ADR117)
// =============================================================================
// Una pagina A4 con qualche riga di testo (Helvetica, codifica WinAnsi): basta
// per mostrare i documenti allegati alle registrazioni. Nessuna libreria.
// =============================================================================

/** Testo per una stringa PDF: parentesi e barre protette, € e — in WinAnsi */
function testoPdf(s: string): string {
  return s
    .replace(/[\\()]/g, m => `\\${m}`)
    .replace(/€/g, '\\200')
    .replace(/—/g, '\\227')
    .replace(/[^\x20-\x7e\xa0-\xff\\]/g, '?');
}

/** Il PDF: la prima riga come titolo, le altre sotto */
export function pdfDiProva(righe: readonly string[]): Buffer {
  const [titolo, ...resto] = righe;
  const corpo = [
    'BT /F1 18 Tf 56 770 Td',
    `(${testoPdf(titolo ?? '')}) Tj`,
    '/F1 11 Tf 0 -32 Td 16 TL',
    ...resto.map(r => `(${testoPdf(r)}) '`),
    'ET',
  ].join('\n');
  const oggetti = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(corpo, 'latin1')} >>\nstream\n${corpo}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => {
    posizioni.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n`;
  pdf += posizioni.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
