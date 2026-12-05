import {strToU8,zipSync} from 'fflate'
const escapeXml=(value:string)=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function workbook(rows:(number|string)[][]){
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map(value=>typeof value==='number'?'<c><v>'+value+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>').join('')+'</row>').join('')
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
 const packageRel='http://schemas.openxmlformats.org/package/2006/relationships'
 const officeRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const files={
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+officeRel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+officeRel+'"><sheets><sheet name="Transakce" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+officeRel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><sheetData>'+cells+'</sheetData></worksheet>'
 }
 const encoded=Object.fromEntries(Object.entries(files).map(([name,xml])=>[name,strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml)]))
 return Uint8Array.from(zipSync(encoded)).buffer
}
