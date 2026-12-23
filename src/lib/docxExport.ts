/** Minimal Word document writer. Uses stored ZIP entries so the browser needs no extra library. */

export type DocBlock =
  | { kind: "title"; text: string }
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "p"; text: string }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | {
      kind: "image";
      key: string;
      bytes: Uint8Array;
      width: number;
      height: number;
      alt: string;
    };

const LOGO_WIDTH_EMU = 4_937_760;
const LOGO_HEIGHT_EMU = Math.round((LOGO_WIDTH_EMU * 304) / 999);

function xml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function paragraph(text: string, style?: string) {
  const styleXml = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${styleXml}<w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
}

const MAP_WIDTH_EMU = 5_760_720;

function drawingParagraph(opts: {
  relId: string;
  docId: number;
  name: string;
  alt: string;
  widthEmu: number;
  heightEmu: number;
}) {
  return `<w:p><w:r><w:drawing>
    <wp:inline distT="0" distB="0" distL="0" distR="0">
      <wp:extent cx="${opts.widthEmu}" cy="${opts.heightEmu}"/>
      <wp:docPr id="${opts.docId}" name="${xml(opts.name)}" descr="${xml(opts.alt)}"/>
      <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:nvPicPr>
              <pic:cNvPr id="${opts.docId}" name="${xml(opts.name)}"/>
              <pic:cNvPicPr/>
            </pic:nvPicPr>
            <pic:blipFill>
              <a:blip r:embed="${opts.relId}"/>
              <a:stretch><a:fillRect/></a:stretch>
            </pic:blipFill>
            <pic:spPr>
              <a:xfrm>
                <a:off x="0" y="0"/>
                <a:ext cx="${opts.widthEmu}" cy="${opts.heightEmu}"/>
              </a:xfrm>
              <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
            </pic:spPr>
          </pic:pic>
        </a:graphicData>
      </a:graphic>
    </wp:inline>
  </w:drawing></w:r></w:p>`;
}

type EmbeddedImage = {
  key: string;
  relId: string;
  file: string;
  bytes: Uint8Array;
  width: number;
  height: number;
};

function collectImages(blocks: DocBlock[], logo?: Uint8Array) {
  const images: EmbeddedImage[] = [];
  if (logo && logo.length > 0) {
    images.push({
      key: "logo",
      relId: "rId2",
      file: "cienergy-logo.png",
      bytes: logo,
      width: 999,
      height: 304,
    });
  }
  for (const block of blocks) {
    if (block.kind !== "image" || images.some((image) => image.key === block.key)) continue;
    const index = images.length + 2;
    images.push({
      key: block.key,
      relId: `rId${index}`,
      file: `${block.key.replace(/[^\w.-]+/g, "_")}.png`,
      bytes: block.bytes,
      width: block.width,
      height: block.height,
    });
  }
  return images;
}

function cell(text: string, header: boolean) {
  const shade = header ? `<w:shd w:val="clear" w:fill="E7EFE8"/>` : "";
  const bold = header ? "<w:b/>" : "";
  return `<w:tc><w:tcPr>${shade}<w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr>${bold}<w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p></w:tc>`;
}

function table(headers: string[], rows: string[][]) {
  const head = `<w:tr>${headers.map((h) => cell(h, true)).join("")}</w:tr>`;
  const body = rows.map((row) => `<w:tr>${headers.map((_, i) => cell(row[i] ?? "", false)).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>
    <w:top w:val="single" w:sz="4" w:color="C5D1C8"/>
    <w:left w:val="single" w:sz="4" w:color="C5D1C8"/>
    <w:bottom w:val="single" w:sz="4" w:color="C5D1C8"/>
    <w:right w:val="single" w:sz="4" w:color="C5D1C8"/>
    <w:insideH w:val="single" w:sz="4" w:color="C5D1C8"/>
    <w:insideV w:val="single" w:sz="4" w:color="C5D1C8"/>
  </w:tblBorders></w:tblPr>${head}${body}</w:tbl>`;
}

function documentXml(blocks: DocBlock[], images: EmbeddedImage[]) {
  let docId = 1;
  const body = blocks
    .map((block) => {
      if (block.kind === "title") return paragraph(block.text, "Title");
      if (block.kind === "h1") return paragraph(block.text, "Heading1");
      if (block.kind === "h2") return paragraph(block.text, "Heading2");
      if (block.kind === "p") return paragraph(block.text);
      if (block.kind === "image") {
        const image = images.find((item) => item.key === block.key);
        if (!image) return "";
        docId += 1;
        const widthEmu = MAP_WIDTH_EMU;
        const heightEmu = Math.round((widthEmu * block.height) / Math.max(block.width, 1));
        return drawingParagraph({
          relId: image.relId,
          docId,
          name: image.file,
          alt: block.alt,
          widthEmu,
          heightEmu,
        });
      }
      return table(block.headers, block.rows);
    })
    .join("");
  const logo = images.find((image) => image.key === "logo");
  const logoXml = logo
    ? drawingParagraph({
        relId: logo.relId,
        docId: 1,
        name: "Cienergy",
        alt: "Cienergy logo",
        widthEmu: LOGO_WIDTH_EMU,
        heightEmu: LOGO_HEIGHT_EMU,
      })
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>${logoXml}${body}<w:sectPr><w:headerReference w:type="default" r:id="rId${images.length + 2}"/><w:footerReference w:type="default" r:id="rId${images.length + 3}"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720"/></w:sectPr></w:body>
</w:document>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:before="120" w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="0F3D4C"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="280" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="0F3D4C"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="14532D"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="21"/></w:rPr></w:style>
</w:styles>`;

const HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="5B6B62"/></w:rPr><w:t>Compressed Biogas (CBG) Plant Feasibility Report</w:t></w:r></w:p>
</w:hdr>`;

const FOOTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:pPr><w:jc w:val="right"/></w:pPr>
    <w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">Page </w:t></w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>`;

function contentTypes(withImages: boolean) {
  const png = withImages ? `<Default Extension="png" ContentType="image/png"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${png}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;
}

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

function docRels(images: EmbeddedImage[]) {
  const imageRels = images
    .map(
      (image) =>
        `<Relationship Id="${image.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${image.file}"/>`
    )
    .join("");
  const headerId = `rId${images.length + 2}`;
  const footerId = `rId${images.length + 3}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${imageRels}
  <Relationship Id="${headerId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="${footerId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
}

function writeU32(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
  target[offset + 3] = (value >>> 24) & 255;
}

function zipStore(files: { name: string; data: Uint8Array }[]) {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = file.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    local.set([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0);
    writeU32(local, 14, crc);
    writeU32(local, 18, data.length);
    writeU32(local, 22, data.length);
    writeU16(local, 26, name.length);
    local.set(name, 30);
    local.set(data, 30 + name.length);

    const central = new Uint8Array(46 + name.length);
    central.set([0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0);
    writeU32(central, 16, crc);
    writeU32(central, 20, data.length);
    writeU32(central, 24, data.length);
    writeU16(central, 28, name.length);
    writeU32(central, 42, offset);
    central.set(name, 46);

    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  end.set([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0], 0);
  writeU16(end, 8, files.length);
  writeU16(end, 10, files.length);
  writeU32(end, 12, centralSize);
  writeU32(end, 16, offset);

  const out = new Uint8Array(offset + centralSize + end.length);
  let cursor = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

export function buildDocx(blocks: DocBlock[], logo?: Uint8Array) {
  const encoder = new TextEncoder();
  const images = collectImages(blocks, logo);
  const files: { name: string; data: Uint8Array }[] = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes(images.length > 0)) },
    { name: "_rels/.rels", data: encoder.encode(RELS) },
    { name: "word/document.xml", data: encoder.encode(documentXml(blocks, images)) },
    { name: "word/styles.xml", data: encoder.encode(STYLES) },
    { name: "word/header1.xml", data: encoder.encode(HEADER) },
    { name: "word/footer1.xml", data: encoder.encode(FOOTER) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(docRels(images)) },
  ];
  for (const image of images) files.push({ name: `word/media/${image.file}`, data: image.bytes });
  return zipStore(files);
}

async function loadLogo() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}cienergy-logo.png`);
    if (!response.ok) return undefined;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}

export async function downloadDocx(filename: string, blocks: DocBlock[]) {
  const logo = await loadLogo();
  const bytes = buildDocx(blocks, logo);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
