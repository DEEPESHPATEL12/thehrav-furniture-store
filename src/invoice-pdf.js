import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { SELLER } from './billing.js';

const require = createRequire(import.meta.url);
// The built-in PDF fonts have no rupee sign; DejaVu does.
const REGULAR = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf');
const BOLD = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf');

const INK = '#23211e';
const MUTED = '#625d56';
const LINE = '#d6d4ce';
const LEFT = 48;
const RIGHT = 547;
const money = (paise) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
const date = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const COLUMNS = [
  { title: 'Item', x: LEFT, width: 170, value: (i) => i.name },
  { title: 'HSN', x: 226, width: 40, value: (i) => i.hsn_code },
  { title: 'Qty', x: 268, width: 26, right: true, value: (i) => String(i.quantity) },
  { title: 'Taxable', x: 298, width: 82, right: true, value: (i) => money(i.taxable) },
  { title: 'GST', x: 384, width: 78, right: true, value: (i) => `${money(i.tax)}\n@ ${i.gst_rate}%` },
  { title: 'Total', x: 466, width: 81, right: true, value: (i) => money(i.line_total) },
];

export function invoicePdf(order) {
  const doc = new PDFDocument({ size: 'A4', margin: LEFT, info: { Title: `Invoice ${order.invoice_no}` } });
  doc.registerFont('r', REGULAR).registerFont('b', BOLD);
  const rule = (y) => doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.6).strokeColor(LINE).stroke();
  const text = (value, x, y, { font = 'r', size = 9, color = INK, ...options } = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(value, x, y, options);

  text(SELLER.name, LEFT, 48, { font: 'b', size: 17 });
  text([SELLER.address, SELLER.gstin && `GSTIN ${SELLER.gstin}`].filter(Boolean).join('\n'), LEFT, 72, { color: MUTED, width: 240 });
  text(SELLER.gstin ? 'Tax invoice' : 'Invoice (demo)', 330, 48, { font: 'b', size: 13, width: 217, align: 'right' });
  text(`${order.invoice_no}\nIssued ${date(order.issued_at)}\nOrder ${order.order_no}`, 330, 70, { color: MUTED, width: 217, align: 'right' });

  rule(124);
  text('Billed and delivered to', LEFT, 138, { color: MUTED });
  text(order.ship_name, LEFT, 153, { font: 'b', size: 10, width: 270 });
  text(`${order.ship_address}\n${order.ship_city}, ${order.ship_state} ${order.ship_pincode}\n+91 ${order.ship_phone}`, LEFT, doc.y + 2, { width: 270 });
  const addressBottom = doc.y;
  const label = { issued: 'Cash due on delivery', paid: 'Paid in cash', cancelled: 'Cancelled', refunded: 'Refunded' }[order.invoice_status];
  text('Payment', 380, 138, { color: MUTED, width: 167, align: 'right' });
  text(label, 380, 153, { font: 'b', size: 10, width: 167, align: 'right' });

  let y = Math.max(addressBottom, 200) + 24;
  const header = () => {
    for (const c of COLUMNS) text(c.title, c.x, y, { font: 'b', size: 8.5, color: MUTED, width: c.width, align: c.right ? 'right' : 'left' });
    y += 16;
    rule(y);
    y += 9;
  };
  header();
  for (const item of order.items) {
    doc.font('r').fontSize(9);
    const height = Math.max(...COLUMNS.map((c) => doc.heightOfString(c.value(item), { width: c.width })));
    if (y + height > 740) { doc.addPage(); y = 48; header(); }
    for (const c of COLUMNS) text(c.value(item), c.x, y, { width: c.width, align: c.right ? 'right' : 'left' });
    y += height + 9;
    rule(y);
    y += 9;
  }

  if (y + 130 > 780) { doc.addPage(); y = 48; }
  const rows = [['Taxable value', order.taxable]];
  if (order.igst) rows.push(['IGST', order.igst]);
  else rows.push(['CGST', order.cgst], ['SGST', order.sgst]);
  y += 4;
  for (const [name, amount] of rows) {
    text(name, 330, y, { color: MUTED });
    text(money(amount), 430, y, { width: 117, align: 'right' });
    y += 17;
  }
  text('Total', 330, y + 5, { font: 'b', size: 12 });
  text(money(order.total), 400, y + 5, { font: 'b', size: 12, width: 147, align: 'right' });
  text(`Place of supply: ${order.ship_state}. Prices include GST. This is a computer-generated invoice.`
    + (SELLER.gstin ? '' : '\nDemo project: not a valid tax document.'), LEFT, y + 48, { size: 8, color: MUTED, width: 499 });
  doc.end();
  return doc;
}
