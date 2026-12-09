import { deflateRawSync } from 'node:zlib';

/**
 * Gerador mínimo de planilha .xlsx (uma aba, texto e números), sem dependências.
 * Serve para exportar listas; fórmulas e estilos não são necessários aqui.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: readonly { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const compressed = deflateRawSync(file.data);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

// Caracteres de controle que o XML não aceita (tab, quebra de linha e retorno ficam).
const INVALID_XML_CHARS = new RegExp(
  `[${String.fromCharCode(0)}-${String.fromCharCode(8)}${String.fromCharCode(11)}${String.fromCharCode(12)}${String.fromCharCode(14)}-${String.fromCharCode(31)}]`,
  'g',
);

function escapeXml(value: string): string {
  return value
    .replace(INVALID_XML_CHARS, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

export type SheetCell = string | number | boolean | null | undefined;

/** Evita que a planilha trate texto vindo da fonte como fórmula. */
export function safeCellText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export type XlsxOptions = {
  /** Largura de cada coluna, em caracteres. */
  widths?: readonly number[];
  /** Mantém a primeira linha visível ao rolar. */
  freezeHeader?: boolean;
};

export function buildXlsx(
  sheetName: string,
  header: readonly string[],
  rows: readonly (readonly SheetCell[])[],
  options: XlsxOptions = {},
): Buffer {
  const cell = (value: SheetCell, row: number, col: number): string => {
    const ref = `${columnName(col)}${row}`;
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'number' && Number.isFinite(value))
      return `<c r="${ref}"><v>${value}</v></c>`;
    const text = escapeXml(safeCellText(String(value)));
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
  };
  const sheetRows = [header, ...rows]
    .map(
      (line, rowIndex) =>
        `<row r="${rowIndex + 1}">${line.map((value, colIndex) => cell(value, rowIndex + 1, colIndex)).join('')}</row>`,
    )
    .join('');
  const views = options.freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '';
  const cols = options.widths?.length
    ? `<cols>${options.widths
        .map(
          (width, index) =>
            `<col min="${index + 1}" max="${index + 1}" width="${Math.min(100, Math.max(6, width))}" customWidth="1"/>`,
        )
        .join('')}</cols>`
    : '';
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${views}${cols}<sheetData>${sheetRows}</sheetData></worksheet>`;
  const name = escapeXml(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Planilha');
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ].map((file) => ({ name: file.name, data: Buffer.from(file.data, 'utf8') }));
  return zip(files);
}

const BOM = String.fromCharCode(0xfeff);

/** CSV com BOM e `;` (abre direto no Excel em português) e proteção contra fórmulas. */
export function buildCsv(
  header: readonly string[],
  rows: readonly (readonly SheetCell[])[],
): string {
  const quote = (value: SheetCell): string => {
    if (value === null || value === undefined) return '';
    const text = typeof value === 'string' ? safeCellText(value) : String(value);
    return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `${BOM}${[header, ...rows].map((line) => line.map(quote).join(';')).join('\r\n')}\r\n`;
}

/** Célula com fórmula (o Excel calcula ao abrir; `valor` é só o que aparece antes disso). */
export type FormulaCell = { formula: string; valor?: number };
export type WorkbookCell = SheetCell | FormulaCell;
export type WorkbookSheet = {
  nome: string;
  cabecalho: readonly string[];
  linhas: readonly (readonly WorkbookCell[])[];
  larguras?: readonly number[];
  /** Estilo do cabeçalho em destaque e texto quebrado em linhas. Padrão: ligado. */
  destaque?: boolean;
};

function isFormula(value: WorkbookCell): value is FormulaCell {
  return typeof value === 'object' && value !== null && 'formula' in value;
}

/**
 * Planilha com várias abas (cabeçalho em negrito, texto quebrado, primeira linha fixa e
 * fórmulas simples). Não mexe em `buildXlsx`, que segue sendo usado pelas outras exportações.
 */
export function buildWorkbook(sheets: readonly WorkbookSheet[]): Buffer {
  const list = sheets.slice(0, 12);
  const usados = new Set<string>();
  const nomes = list.map((sheet, index) => {
    const base = sheet.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Aba ${index + 1}`;
    let nome = base;
    for (let n = 2; usados.has(nome.toLowerCase()); n += 1) nome = `${base.slice(0, 28)} ${n}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
  const cell = (value: WorkbookCell, row: number, col: number, style: number): string => {
    const ref = `${columnName(col)}${row}`;
    const s = style ? ` s="${style}"` : '';
    if (isFormula(value)) {
      const cached = value.valor !== undefined ? `<v>${value.valor}</v>` : '';
      return `<c r="${ref}"${s}><f>${escapeXml(value.formula)}</f>${cached}</c>`;
    }
    if (value === null || value === undefined || value === '')
      return style ? `<c r="${ref}"${s}/>` : '';
    if (typeof value === 'number' && Number.isFinite(value))
      return `<c r="${ref}"${s}><v>${value}</v></c>`;
    const text = escapeXml(safeCellText(String(value)));
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
  };
  const sheetXml = (sheet: WorkbookSheet): string => {
    const destaque = sheet.destaque !== false;
    const rows = [sheet.cabecalho, ...sheet.linhas]
      .map((line, rowIndex) => {
        const style = destaque ? (rowIndex === 0 ? 1 : 2) : 0;
        return `<row r="${rowIndex + 1}">${line.map((value, colIndex) => cell(value, rowIndex + 1, colIndex, style)).join('')}</row>`;
      })
      .join('');
    const views =
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    const cols = sheet.larguras?.length
      ? `<cols>${sheet.larguras
          .map(
            (width, index) =>
              `<col min="${index + 1}" max="${index + 1}" width="${Math.min(100, Math.max(6, width))}" customWidth="1"/>`,
          )
          .join('')}</cols>`
      : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${views}${cols}<sheetData>${rows}</sheetData></worksheet>`;
  };
  const overrides = list
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const styles = `${header}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const files = [
    {
      name: '[Content_Types].xml',
      data: `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `${header}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes
        .map(
          (nome, i) => `<sheet name="${escapeXml(nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join(
          '',
        )}<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: styles },
    ...list.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sheet) })),
  ].map((file) => ({ name: file.name, data: Buffer.from(file.data, 'utf8') }));
  return zip(files);
}
