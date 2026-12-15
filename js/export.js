export async function exportTrackRecordPng(elementId, filename = 'werkroom-fantasy-track-record.png') {
  const target = document.getElementById(elementId);
  if (!target) return;

  if (typeof window.html2canvas === 'function') {
    const canvas = await window.html2canvas(target, {
      backgroundColor: '#ffffff',
      scale: 2
    });
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } else {
    alert('PNG renderer is still loading. Try again in a second or use Copy Text Summary.');
  }
}

export function buildTextSummary(state) {
  const lines = [
    `=== ${state.config.seasonName.toUpperCase()} ===`,
    `Mode: ${state.mode.toUpperCase()} | Judging: ${state.config.judgingMode.toUpperCase()}`,
    ''
  ];

  const sorted = [...state.cast].sort((a, b) => (b.points || 0) - (a.points || 0));
  sorted.forEach((q, i) => {
    const hist = (q.history || []).join(' - ');
    lines.push(`${i + 1}. ${q.name} (${q.franchise}) — ${q.points || 0} pts [${hist}]`);
  });

  return lines.join('\n');
}
