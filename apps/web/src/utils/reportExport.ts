import type { SpatialAnomaly, TelemetryHistoryPoint } from '../types/mill';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @) on string values
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildShiftCsv(points: readonly TelemetryHistoryPoint[]): string {
  const header = [
    'timestamp_iso',
    'tbs_intake_tph',
    'estimated_oer_pct',
    'total_cpo_stock_tons',
    'sterilizer_1_bar',
    'tank_2_temp_c',
    'tank_2_level_pct',
    'tank_2_ffa_pct',
    'cst_oil_loss_pct',
    'ramp_unripe_pct',
  ];

  const lines = [header.join(',')];
  for (const pt of points) {
    lines.push(
      [
        escapeCsvCell(new Date(pt.timestamp).toISOString()),
        pt.global_metrics.tbs_intake_tph.toFixed(1),
        pt.global_metrics.estimated_oer_pct.toFixed(2),
        pt.global_metrics.total_cpo_stock_tons.toFixed(1),
        pt.sterilizer_1_bar.toFixed(2),
        pt.tank_2_temp_c.toFixed(1),
        (pt.tank_2_level_pct * 100).toFixed(1),
        pt.tank_2_ffa_pct.toFixed(2),
        pt.cst_oil_loss_pct.toFixed(2),
        pt.ramp_unripe_pct.toFixed(1),
      ].join(','),
    );
  }
  // Prepend UTF-8 BOM for seamless Excel import
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadShiftCsv(points: readonly TelemetryHistoryPoint[]): void {
  const csv = buildShiftCsv(points);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mill-flow-3d-shift-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function openPrintableShiftReport(
  points: readonly TelemetryHistoryPoint[],
  anomalies: readonly SpatialAnomaly[],
): void {
  const latest = points[points.length - 1];
  const avgOer =
    points.length > 0
      ? points.reduce((acc, p) => acc + p.global_metrics.estimated_oer_pct, 0) / points.length
      : 0;
  const avgTbs =
    points.length > 0
      ? points.reduce((acc, p) => acc + p.global_metrics.tbs_intake_tph, 0) / points.length
      : 0;

  const anomalyRows =
    anomalies.length === 0
      ? '<tr><td colspan="4">Tidak ada anomali aktif pada shift ini.</td></tr>'
      : anomalies
          .slice(0, 15)
          .map(
            (a) =>
              `<tr><td>${escapeHtml(a.asset_name)}</td><td>${escapeHtml(a.anomaly_type)}</td><td>${a.severity.toFixed(2)}</td><td>${escapeHtml(a.message)}</td></tr>`,
          )
          .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Laporan Shift MILL-FLOW 3D</title>
<style>
  body { font-family: system-ui, sans-serif; color: #111827; padding: 28px; max-width: 840px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: #4B5563; font-size: 12px; margin-bottom: 20px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
  .card { border: 1px solid #D1D5DB; border-radius: 6px; padding: 10px 12px; }
  .label { font-size: 11px; color: #6B7280; }
  .val { font-size: 18px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { border: 1px solid #D1D5DB; padding: 6px 8px; text-align: left; }
  th { background: #F3F4F6; }
</style>
</head>
<body>
  <h1>MILL-FLOW 3D — Ringkasan Operasional Shift PKS</h1>
  <div class="sub">Dicetak pada ${escapeHtml(new Date().toLocaleString('id-ID'))} · Sampel historis: ${points.length} titik</div>
  <div class="grid">
    <div class="card"><div class="label">Rata-rata TBS Masuk</div><div class="val">${avgTbs.toFixed(1)} t/jam</div></div>
    <div class="card"><div class="label">Rata-rata OER</div><div class="val">${avgOer.toFixed(2)}%</div></div>
    <div class="card"><div class="label">Stok CPO Terkini</div><div class="val">${latest ? latest.global_metrics.total_cpo_stock_tons.toFixed(1) : '0.0'} t</div></div>
    <div class="card"><div class="label">Suhu Tank CPO #2</div><div class="val">${latest ? latest.tank_2_temp_c.toFixed(1) : '0.0'} &deg;C</div></div>
  </div>
  <h2>Log Anomali Aktif (${anomalies.length})</h2>
  <table>
    <thead><tr><th>Aset</th><th>Tipe</th><th>Severity</th><th>Deskripsi</th></tr></thead>
    <tbody>${anomalyRows}</tbody>
  </table>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=920,height=720');
  if (!win) {
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}
