// Documenti (allegati) di soggetti, scadenze e registrazioni (B9a)
import { LIMITI_ALLEGATI, TIPI_ALLEGATO, byteMassimi, intestazioneNome, nomeDaMacchina, nomeFoto, nomePulito, quandoFoto, tipoDaFirma } from '../../src/domini/allegati/allegati';

const byte = (...x: (number | string)[]) => Uint8Array.from(x.flatMap(v => (typeof v === 'string' ? [...v].map(c => c.charCodeAt(0)) : [v])));

describe('documenti: tipo dai primi byte (B9a)', () => {
  test('PDF, JPEG, PNG, WEBP, HEIC, HEIF', () => {
    expect(tipoDaFirma(byte('%PDF-1.7'))?.mime).toBe('application/pdf');
    expect(tipoDaFirma(byte(0xff, 0xd8, 0xff, 0xe0))?.mime).toBe('image/jpeg');
    expect(tipoDaFirma(byte(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))?.mime).toBe('image/png');
    expect(tipoDaFirma(byte('RIFF', 0, 0, 0, 0, 'WEBP'))?.mime).toBe('image/webp');
    expect(tipoDaFirma(byte(0, 0, 0, 24, 'ftypheic'))?.mime).toBe('image/heic');
    expect(tipoDaFirma(byte(0, 0, 0, 24, 'ftypmif1'))?.mime).toBe('image/heif');
  });

  test('il resto no: eseguibili travestiti, zip, testo, file vuoti, video', () => {
    expect(tipoDaFirma(byte('MZ', 0x90, 0))).toBeNull();
    expect(tipoDaFirma(byte('PK', 3, 4))).toBeNull();
    expect(tipoDaFirma(byte('ciao'))).toBeNull();
    expect(tipoDaFirma(new Uint8Array())).toBeNull();
    expect(tipoDaFirma(byte(0, 0, 0, 24, 'ftypisom'))).toBeNull();
  });

  test('solo PDF e immagini mostrabili si aprono nel browser', () => {
    expect(TIPI_ALLEGATO['application/pdf'].apribile).toBe(true);
    expect(TIPI_ALLEGATO['image/heic'].apribile).toBe(false);
  });
});

describe('documenti: nomi (B9a)', () => {
  const pdf = TIPI_ALLEGATO['application/pdf'];
  test('senza cartelle e caratteri di controllo, con l estensione', () => {
    expect(nomePulito('C:\\Users\\mario\\Patente  rinnovata.pdf', pdf)).toBe('Patente rinnovata.pdf');
    expect(nomePulito('../../etc/passwd', pdf)).toBe('passwd.pdf');
    expect(nomePulito('fattura\u0007"<1>".pdf', pdf)).toBe('fattura1.pdf');
    expect(nomePulito('', pdf)).toBe('documento.pdf');
  });

  test('entro il limite, l estensione resta', () => {
    const n = nomePulito(`${'a'.repeat(400)}.pdf`, pdf);
    expect(n).toHaveLength(LIMITI_ALLEGATI.nomeFile);
    expect(n.endsWith('.pdf')).toBe(true);
  });

  test('Content-Disposition con UTF-8 e ripiego ASCII', () => {
    expect(intestazioneNome('Visita medica è.pdf', true)).toBe(`inline; filename="Visita medica e_.pdf"; filename*=UTF-8''Visita%20medica%20%C3%A8.pdf`);
    expect(intestazioneNome('a.pdf', false).startsWith('attachment;')).toBe(true);
    expect(byteMassimi(16)).toBe(16 * 1024 * 1024);
  });
});

describe('documenti: nome delle foto dal contenuto (ADR130)', () => {
  test('i nomi delle macchine si riconoscono, quelli delle persone no', () => {
    for (const n of ['17962908496467059326710680187658.jpg', 'PXL_20261119_080201282.jpg', 'PXL_20261119_080201282.MP.jpg', 'IMG_1234.HEIC', 'IMG-20261119-WA0001.jpg', 'DSC01234.JPG', 'Screenshot_20261203-105800.png', 'image (1).png', 'IMG_20261203_105800_HDR.jpg', '.jpg'])
      expect([n, nomeDaMacchina(n)]).toEqual([n, true]);
    for (const n of ['Fattura 1234.pdf', 'Verbale revisione 2024.jpg', '2024-revisione.jpg', 'foto gomma posteriore.jpg', 'Libretto.png'])
      expect([n, nomeDaMacchina(n)]).toEqual([n, false]);
  });
  test('il nome: che cosa, foto del giorno e ora italiana, progressivo', () => {
    const d = new Date('2026-12-03T09:58:12Z'); // 10.58 a Roma
    expect(quandoFoto(d)).toBe('3 dic 2026, 10.58');
    expect(nomeFoto('Foratura', d, 'jpg')).toBe('Foratura · foto del 3 dic 2026, 10.58.jpg');
    expect(nomeFoto('  Fiat Ducato   AB123CD ', d, 'jpg', 2)).toBe('Fiat Ducato AB123CD · foto del 3 dic 2026, 10.58 2.jpg');
    expect(nomeFoto(null, new Date('2026-07-01T06:05:00Z'), 'png')).toBe('Foto del 1 lug 2026, 08.05.png');
  });
});
