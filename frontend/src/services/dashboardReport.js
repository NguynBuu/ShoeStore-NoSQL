import { ORDER_STATUS, STORE } from '../constants/index.js';
import { formatNumber, formatVND } from '../utils/format.js';

const GREEN = '#304C45';
const MINT = '#E5F0EA';
const INK = '#24342F';
const LINE = '#DDE5DF';
const MUTED = '#64746B';
const MONEY = '#,##0" ₫"';
const DATE = 'dd/mm/yyyy';
const TIMESTAMP = 'dd/mm/yyyy hh:mm:ss';
const timeZone = 'Asia/Ho_Chi_Minh';

const localDate = (value) => value.split('-').reverse().join('/');
const exportedTime = (date) => new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone,
}).format(date);
const excelDate = (value) => new Date(value + 'T00:00:00Z');
function excelTimestamp(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second));
}

function reportRows(data) {
  const k = data.kpis;
  return {
    metrics: [
      ['Tổng doanh thu', k.revenue, MONEY],
      ['Tổng đơn hàng', k.totalOrders, '#,##0'],
      ['Số đơn hoàn thành', k.completedOrders, '#,##0'],
      ['Giá trị đơn hàng trung bình', k.avgOrderValue, MONEY],
      ['Tổng sản phẩm', k.totalProducts, '#,##0'],
      ['Sản phẩm đang bán', k.activeProducts, '#,##0'],
      ['Tổng khách hàng', k.totalCustomers, '#,##0'],
      ['Khách hàng mới trong kỳ', k.newCustomers, '#,##0'],
    ],
    monthly: data.monthly.map((m) => [m.label, m.revenue, m.orders]),
    statuses: data.byStatus.map((s) => [ORDER_STATUS[s.status].label, s.count]),
    products: data.topProducts.map((p, i) => [i + 1, p.name, p.quantity, p.revenue]),
    stock: [
      ...data.lowStock.map((v) => [v.productName, v.sku, v.size, v.color, v.stock, 'Sắp hết']),
      ...data.outOfStock.map((v) => [v.productName, v.sku, v.size, v.color, v.stock, 'Hết hàng']),
    ],
  };
}

function table(headers, rows, widths, numeric = []) {
  if (!rows.length) return { text: 'Không có dữ liệu phù hợp.', italics: true, color: MUTED, margin: [0, 4, 0, 12] };
  return {
    table: {
      headerRows: 1, dontBreakRows: true, keepWithHeaderRows: 1, widths,
      body: [
        headers.map((text) => ({ text, bold: true, color: '#FFFFFF', fillColor: GREEN })),
        ...rows.map((row) => row.map((value, i) => ({ text: String(value), alignment: numeric.includes(i) ? 'right' : 'left' }))),
      ],
    },
    layout: {
      hLineWidth: (i, node) => i === 0 || i === node.table.body.length ? 0.6 : 0.35,
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      fillColor: (i) => i > 0 && i % 2 === 0 ? '#F5F8F6' : null,
      paddingLeft: () => 6, paddingRight: () => 6,
      paddingTop: () => 5, paddingBottom: () => 5,
    },
    margin: [0, 0, 0, 12],
  };
}

const heading = (text) => ({ text, style: 'section', margin: [0, 12, 0, 6] });

function revenueChart(rows) {
  const max = Math.max(0, ...rows.map((r) => r[1]));
  if (!max) return { text: 'Chưa có doanh thu trong khoảng thời gian này.', color: MUTED, italics: true, margin: [0, 2, 0, 10] };
  return {
    table: { widths: [60, '*', 105], body: rows.map(([label, value]) => [
      { text: label, color: MUTED },
      { canvas: [
        { type: 'rect', x: 0, y: 1, w: 280, h: 9, color: '#EDF2EF' },
        ...(value > 0 ? [{ type: 'rect', x: 0, y: 1, w: 280 * value / max, h: 9, color: GREEN }] : []),
      ] },
      { text: formatVND(value), alignment: 'right' },
    ]) },
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 2, paddingBottom: () => 2 },
    margin: [0, 0, 0, 8],
  };
}

export function pdfDefinition(data, now = new Date()) {
  const r = reportRows(data);
  return {
    pageSize: 'A4', pageMargins: [40, 38, 40, 42],
    info: { title: 'Báo cáo hoạt động kinh doanh ShoeStore', author: STORE.name },
    defaultStyle: { font: 'Roboto', fontSize: 9, color: INK },
    styles: { section: { fontSize: 13, bold: true, color: GREEN } },
    footer: (page, total) => ({
      margin: [40, 9, 40, 0], columns: [
        { text: STORE.name + ' · Báo cáo hoạt động kinh doanh', color: MUTED, fontSize: 8 },
        { text: 'Trang ' + page + '/' + total, alignment: 'right', color: MUTED, fontSize: 8 },
      ],
    }),
    content: [
      { text: [{ text: 'Shoe', bold: true }, { text: 'Store', bold: true, italics: true }], fontSize: 24, color: GREEN, margin: [0, 0, 0, 8] },
      { text: 'BÁO CÁO HOẠT ĐỘNG KINH DOANH', bold: true, fontSize: 19, color: GREEN },
      { text: 'Kỳ báo cáo ' + localDate(data.from) + ' – ' + localDate(data.to), fontSize: 11, margin: [0, 5, 0, 3] },
      { text: 'Xuất lúc ' + exportedTime(now) + ' (giờ Việt Nam)', color: MUTED, margin: [0, 0, 0, 12] },
      { table: { widths: ['*', '*'], body: [0, 2].map((start) => r.metrics.slice(start, start + 2).map(([label, value, fmt]) => ({
        stack: [{ text: label, color: MUTED, fontSize: 9 }, { text: fmt === MONEY ? formatVND(value) : formatNumber(value), fontSize: 16, bold: true, color: GREEN, margin: [0, 4, 0, 0] }],
        fillColor: MINT, margin: [8, 8, 8, 8],
      }))) }, layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#FFFFFF', vLineColor: () => '#FFFFFF' } },
      heading('Doanh thu theo tháng'),
      { text: 'Chỉ tính đơn COMPLETED theo ngày hoàn thành.', color: MUTED, margin: [0, 0, 0, 5] },
      revenueChart(r.monthly),
      table(['Tháng', 'Doanh thu', 'Đơn hoàn thành'], r.monthly.map(([month, revenue, orders]) => [month, formatVND(revenue), formatNumber(orders)]), ['*', 150, 115], [1, 2]),
      heading('Thống kê đơn hàng theo trạng thái'),
      { text: 'Đếm đơn theo ngày tạo trong kỳ báo cáo.', color: MUTED, margin: [0, 0, 0, 5] },
      table(['Trạng thái', 'Số đơn'], r.statuses.map(([status, count]) => [status, formatNumber(count)]), ['*', 120], [1]),
      heading('Top 5 sản phẩm bán chạy'),
      { text: 'Xếp theo số lượng bán trong đơn hoàn thành.', color: MUTED, margin: [0, 0, 0, 5] },
      table(['Hạng', 'Sản phẩm', 'Số lượng', 'Doanh thu'], r.products.map(([rank, name, qty, revenue]) => [rank, name, formatNumber(qty), formatVND(revenue)]), [35, '*', 64, 112], [0, 2, 3]),
      heading('Cảnh báo tồn kho'),
      { text: 'Hiện trạng tại thời điểm lấy dữ liệu để xuất báo cáo (' + exportedTime(now) + '), gồm biến thể sắp hết và hết hàng do Dashboard trả về.', color: MUTED, margin: [0, 0, 0, 5] },
      table(['Sản phẩm', 'SKU', 'Size', 'Màu sắc', 'Tồn', 'Cảnh báo'], r.stock, ['*', 100, 30, 65, 32, 63], [2, 4]),
    ],
  };
}

export async function createPdf(data, now = new Date()) {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js'),
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  return pdfMake.createPdf(pdfDefinition(data, now)).getBlob();
}

function worksheet(workbook, name, title, description, headers, widths, rows, formats = {}) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = widths.map((width) => ({ width }));
  sheet.mergeCells(1, 1, 1, headers.length);
  const titleCell = sheet.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF304C45' } };
  sheet.getRow(1).height = 28;
  sheet.mergeCells(2, 1, 2, headers.length);
  sheet.getCell('A2').value = description;
  sheet.getCell('A2').alignment = { wrapText: true, vertical: 'middle' };
  sheet.getRow(2).height = 34;
  const header = sheet.getRow(4);
  header.values = headers;
  header.height = 23;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF304C45' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  rows.forEach((values, index) => {
    const row = sheet.addRow(values);
    row.height = Math.max(22, ...values.map((value, i) => typeof value === 'string' ? Math.ceil(value.length / (widths[i] - 2)) * 15 + 7 : 22));
    row.eachCell((cell, col) => {
      cell.alignment = { vertical: 'middle', wrapText: true };
      if (formats[col]) cell.numFmt = formats[col];
      if (index % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F6F3' } };
    });
  });
  if (rows.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: headers.length } };
  return sheet;
}

export async function createExcel(data, now = new Date()) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  book.creator = STORE.name;
  book.created = now;
  const r = reportRows(data);
  const period = 'Kỳ báo cáo ' + localDate(data.from) + ' – ' + localDate(data.to);
  const overview = worksheet(book, 'Tổng quan', 'BÁO CÁO HOẠT ĐỘNG KINH DOANH – ShoeStore',
    'Doanh thu chỉ tính đơn COMPLETED theo ngày hoàn thành. Ngày xuất theo giờ Việt Nam.',
    ['Chỉ số', 'Giá trị', 'Ghi chú'], [42, 26, 64], [
      ['Từ ngày', excelDate(data.from)], ['Đến ngày', excelDate(data.to)], ['Ngày xuất (giờ Việt Nam)', excelTimestamp(now)],
      ...r.metrics.map(([label, value]) => [label, value]),
    ]);
  overview.getCell('B5').numFmt = DATE;
  overview.getCell('B6').numFmt = DATE;
  overview.getCell('B7').numFmt = TIMESTAMP;
  r.metrics.forEach(([, , fmt], i) => { overview.getCell('B' + (8 + i)).numFmt = fmt; });
  worksheet(book, 'Doanh thu theo tháng', 'DOANH THU THEO THÁNG', period + ' · Đơn hoàn thành theo completedAt.',
    ['Tháng', 'Doanh thu (VNĐ)', 'Đơn hoàn thành'], [20, 25, 22], data.monthly.map((m) => [excelDate(m.key + '-01'), m.revenue, m.orders]), { 1: 'mm/yyyy', 2: MONEY, 3: '#,##0' });
  worksheet(book, 'Trạng thái đơn hàng', 'TRẠNG THÁI ĐƠN HÀNG', period + ' · Theo ngày tạo đơn.',
    ['Trạng thái', 'Số đơn'], [32, 18], r.statuses, { 2: '#,##0' });
  worksheet(book, 'Sản phẩm bán chạy', 'TOP 5 SẢN PHẨM BÁN CHẠY', period,
    ['Hạng', 'Sản phẩm', 'Số lượng', 'Doanh thu (VNĐ)'], [12, 48, 18, 25], r.products, { 3: '#,##0', 4: MONEY });
  const inventory = worksheet(book, 'Tồn kho', 'CẢNH BÁO TỒN KHO',
    'Hiện trạng tại thời điểm lấy dữ liệu để xuất báo cáo · ' + exportedTime(now) + ' (giờ Việt Nam).',
    ['Sản phẩm', 'SKU', 'Size', 'Màu sắc', 'Tồn kho', 'Cảnh báo'], [42, 28, 12, 20, 13, 17], r.stock, { 3: '0.##', 5: '#,##0' });
  inventory.getColumn(2).numFmt = '@';
  return new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export async function downloadDashboardReport(format, data, now = new Date()) {
  const blob = await (format === 'pdf' ? createPdf(data, now) : createExcel(data, now));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ShoeStore-Bao-cao-' + data.from + '_' + data.to + '.' + format;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
