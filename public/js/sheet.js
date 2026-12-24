// Excel (.xlsx), CSV файлыг браузер дотор уншиж, мөр, баганын хүснэгт болгоно.
// Нэмэлт сан хэрэггүй: .xlsx бол дотроо XML файлуудтай zip. Файл сервер рүү илгээгдэхгүй.
window.ShineSheet = (function () {
  const tidy = (t) => String(t).replace(/\s+/g, ' ').trim();
  const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];

  async function unzip(buf) {
    const view = new DataView(buf);
    let end = buf.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0) throw new Error('Файл гэмтсэн байна. Excel дээр нээж, дахин хадгална уу');
    const files = new Map();
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
      const nameLen = view.getUint16(at + 28, true);
      const name = new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLen));
      files.set(name.replace(/\\/g, '/'), {
        method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), head: view.getUint32(at + 42, true),
      });
      at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return async (name) => {
      const f = files.get(name);
      if (!f) return null;
      const from = f.head + 30 + view.getUint16(f.head + 26, true) + view.getUint16(f.head + 28, true);
      const raw = new Blob([new Uint8Array(buf, from, f.size)]);
      const text = f.method === 0 ? await raw.text()
        : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return new DOMParser().parseFromString(text, 'application/xml');
    };
  }

  // «BC12» → { row: 11, col: 54 }
  function place(ref) {
    const [, letters, digits] = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref);
    return { row: digits - 1, col: [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 };
  }
  // Rich text-ийн хэсгүүдийг нийлүүлнэ, дуудлагын тэмдэглэлийг (rPh) алгасна
  const textOf = (node) => tags(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');

  function sheetRows(doc, strings) {
    const rows = [];
    let nextRow = 0;
    for (const rowEl of tags(doc, 'row')) {
      const r = rowEl.hasAttribute('r') ? rowEl.getAttribute('r') - 1 : nextRow;
      nextRow = r + 1;
      const row = rows[r] = [];
      for (const c of tags(rowEl, 'c')) {
        const col = c.hasAttribute('r') ? place(c.getAttribute('r')).col : row.length;
        const type = c.getAttribute('t');
        const v = tags(c, 'v')[0];
        row[col] = tidy(type === 'inlineStr' ? textOf(c) : !v || type === 'e' ? '' : type === 's' ? strings[v.textContent] || '' : v.textContent);
      }
    }
    // Босоогоор нэгтгэсэн нүд (нэг тэнхимд олон хүн): утгыг доод мөрүүдэд нь давтана
    for (const m of tags(doc, 'mergeCell')) {
      const [from, to = from] = m.getAttribute('ref').split(':').map(place);
      const value = (rows[from.row] || [])[from.col];
      for (let r = from.row + 1; value && r <= to.row; r += 1) if (rows[r]) rows[r][from.col] = value;
    }
    return Array.from(rows, (r) => Array.from(r || [], (c) => c || '')).filter((r) => r.some(Boolean));
  }

  async function readXlsx(buf) {
    if (!window.DecompressionStream) throw new Error('Энэ хөтөч хуучин тул Excel файл уншихгүй. Хөтчөө шинэчлэх эсвэл мөрүүдээ хуулж буулгана уу');
    const open = await unzip(buf);
    const [book, rels, shared] = await Promise.all(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].map(open));
    if (!book || !rels) throw new Error('Энэ нь Excel (.xlsx) файл биш байна');
    const strings = shared ? tags(shared, 'si').map(textOf) : [];
    const target = new Map(tags(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const sheets = [];
    for (const s of tags(book, 'sheet')) {
      if ((s.getAttribute('state') || 'visible') !== 'visible') continue;
      const id = [...s.attributes].find((a) => a.localName === 'id' && a.prefix);
      const path = (id && target.get(id.value)) || '';
      const doc = await open(path.startsWith('/') ? path.slice(1) : `xl/${path}`);
      const rows = doc ? sheetRows(doc, strings) : [];
      if (rows.length) sheets.push({ name: s.getAttribute('name'), rows });
    }
    return sheets;
  }

  function readText(buf) {
    const b = new Uint8Array(buf);
    let text;
    if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder('utf-16le').decode(buf);
    else {
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      } catch { // Excel-ийн энгийн «CSV»: Windows-ийн кирилл
        text = new TextDecoder('windows-1251').decode(buf);
      }
    }
    return [{ name: '', rows: split(text) }];
  }

  // Буулгасан текст эсвэл CSV → мөрүүд. Хоосон эхний нүдийг хадгална (багана шилжихгүй)
  function split(text) {
    return text.split(/\r?\n/).filter((l) => l.trim()).map((line) => {
      const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      return line.split(sep).map((c) => tidy(c.trim().replace(/^"(.*)"$/, '$1')));
    }).filter((r) => r.some(Boolean));
  }

  // → [{ name, rows }]: өгөгдөлтэй хуудас бүр
  async function read(file) {
    const buf = await file.arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('Хуучин .xls эсвэл нууц үгтэй файл байна. Excel дээр «Save As → Excel Workbook (.xlsx)» гэж нууц үггүй хадгалаад дахин оруулна уу');
    const sheets = b[0] === 0x50 && b[1] === 0x4b ? await readXlsx(buf) : readText(buf);
    if (!sheets.length || !sheets[0].rows.length) throw new Error('Файлд мөр алга');
    return sheets;
  }

  return { read, split };
})();
