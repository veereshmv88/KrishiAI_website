export function downloadDiseaseHealthPdf(scan, user) {
  const jsPDF = window.jspdf?.jsPDF;
  const dateStr = new Date(scan.createdAt || Date.now()).toLocaleString();

  if (jsPDF) {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 48;
    doc.setFillColor(27, 67, 50);
    doc.rect(0, 0, 595, 72, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('KrishiAI — Crop Leaf Health Screening Report', 40, 36);
    doc.setFontSize(10);
    doc.text(`Generated: ${dateStr} | Karnataka Agricultural Platform`, 40, 54);

    y = 104;
    doc.setTextColor(23, 26, 23);
    doc.setFontSize(11);
    doc.text(`Farmer: ${user?.name || 'Farmer'} (${user?.district || 'Karnataka'})`, 40, y);
    y += 18;
    doc.text(`Crop: ${scan.cropName || 'Crop Leaf'}`, 40, y);
    y += 18;
    doc.text(`Analysis Source: ${scan.source || 'AI Visual Screening'}`, 40, y);
    y += 26;

    doc.setFontSize(13);
    doc.setTextColor(27, 67, 50);
    doc.text(`Preliminary Finding: ${scan.possibleCondition}`, 40, y, { maxWidth: 515 });
    y += 28;
    doc.setFontSize(11);
    doc.setTextColor(23, 26, 23);
    doc.text(`Estimated Confidence: ${scan.confidencePct ?? 'N/A'}% (Preliminary — Not Confirmed Diagnosis)`, 40, y);
    y += 24;

    doc.setFontSize(12);
    doc.text('Observed Visual Symptoms:', 40, y);
    y += 16;
    doc.setFontSize(10.5);
    (scan.symptoms || []).forEach((s) => {
      const lines = doc.splitTextToSize(`• ${s}`, 505);
      doc.text(lines, 48, y);
      y += lines.length * 14 + 4;
    });

    y += 10;
    doc.setFontSize(12);
    doc.text('Explanation:', 40, y);
    y += 16;
    doc.setFontSize(10.5);
    const expLines = doc.splitTextToSize(scan.explanation || '', 515);
    doc.text(expLines, 40, y);
    y += expLines.length * 14 + 14;

    doc.setFontSize(12);
    doc.text('Preventive Suggestions:', 40, y);
    y += 16;
    doc.setFontSize(10.5);
    (scan.prevention || []).forEach((p) => {
      const lines = doc.splitTextToSize(`• ${p}`, 505);
      doc.text(lines, 48, y);
      y += lines.length * 14 + 4;
    });

    y += 18;
    doc.setFillColor(254, 243, 199);
    doc.rect(36, y - 12, 523, 44, 'F');
    doc.setTextColor(120, 53, 15);
    doc.setFontSize(9.5);
    const disc = doc.splitTextToSize(
      scan.disclaimer || 'Disclaimer: This AI report is a preliminary visual screening only and NOT a confirmed diagnosis. Consult your nearest RSK or KVK officer before applying treatments.',
      505
    );
    doc.text(disc, 44, y + 2);

    doc.save(`KrishiAI_Health_Report_${Date.now()}.pdf`);
    return true;
  }

  // Fallback printable window
  openPrintWindow(
    'KrishiAI Crop Health Report',
    `<h1>KrishiAI — Crop Leaf Health Screening Report</h1>
     <p><strong>Farmer:</strong> ${escapeHtml(user?.name || '')} | <strong>Date:</strong> ${escapeHtml(dateStr)}</p>
     <p><strong>Crop:</strong> ${escapeHtml(scan.cropName)}</p>
     <h2>Preliminary Finding: ${escapeHtml(scan.possibleCondition)} (${scan.confidencePct}%)</h2>
     <p><strong>Explanation:</strong> ${escapeHtml(scan.explanation)}</p>
     <h3>Symptoms</h3><ul>${(scan.symptoms || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
     <h3>Preventive Suggestions</h3><ul>${(scan.prevention || []).map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
     <p style="background:#FEF3C7;padding:10px;border:1px solid #F59E0B;"><strong>Disclaimer:</strong> ${escapeHtml(scan.disclaimer || 'Preliminary screening only — consult RSK/KVK.')}</p>`
  );
  return true;
}

export function downloadOrderInvoicePdf(order, farmerPhone = null, buyerPhone = null) {
  const jsPDF = window.jspdf?.jsPDF;
  const dateStr = new Date(order.updatedAt || order.createdAt || Date.now()).toLocaleString();

  if (jsPDF) {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFillColor(27, 67, 50);
    doc.rect(0, 0, 595, 72, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('KrishiAI — Order & Settlement Record', 40, 36);
    doc.setFontSize(10);
    doc.text(`Order ID: ${order.id} | Date: ${dateStr}`, 40, 54);

    let y = 104;
    doc.setTextColor(23, 26, 23);
    doc.setFontSize(11);
    doc.text(`Farmer (Seller): ${order.farmerName} ${farmerPhone ? `| Phone: ${farmerPhone}` : '| Phone: Masked until accepted'}`, 40, y);
    y += 18;
    doc.text(`Buyer: ${order.buyerName} ${buyerPhone ? `| Phone: ${buyerPhone}` : ''}`, 40, y);
    y += 26;

    doc.setDrawColor(226, 224, 216);
    doc.line(40, y, 555, y);
    y += 20;
    doc.setFontSize(12);
    doc.text(`Commodity: ${order.cropName}`, 40, y);
    y += 20;
    doc.text(`Quantity: ${order.quantityQuintal} Quintals`, 40, y);
    y += 20;
    doc.text(`Agreed Price: Rs. ${order.offeredPricePerQuintal} / Quintal`, 40, y);
    y += 20;
    doc.setFontSize(14);
    doc.setTextColor(27, 67, 50);
    doc.text(`Total Order Value: Rs. ${Number(order.totalAmount).toLocaleString('en-IN')}`, 40, y);
    y += 26;

    doc.setFontSize(10.5);
    doc.setTextColor(23, 26, 23);
    doc.text(`Order Status: ${order.status.toUpperCase()}`, 40, y);
    y += 18;
    doc.text(`Payment Method: ${order.paymentMethod || 'N/A'} | Payment Status: ${order.paymentStatus || 'unpaid'}`, 40, y);
    y += 18;
    if (order.transactionId) {
      doc.text(`Settlement Reference / UTR: ${order.transactionId}`, 40, y);
      y += 22;
    }

    doc.setFillColor(254, 243, 199);
    doc.rect(36, y, 523, 42, 'F');
    doc.setFontSize(10.5);
    doc.setTextColor(146, 64, 14);
    doc.text('DEMO TRANSACTION – NO REAL MONEY TRANSFERRED. Prototype order receipt only.', 44, y + 24, { maxWidth: 505 });

    doc.save(`KrishiAI_Invoice_${order.id}.pdf`);
    return true;
  }

  openPrintWindow(
    `KrishiAI Invoice ${order.id}`,
    `<h1>KrishiAI — Order &amp; Demo Receipt</h1>
     <p style="background:#FEF3C7;border:2px dashed #B45309;padding:10px;font-weight:bold;">DEMO TRANSACTION – NO REAL MONEY TRANSFERRED</p>
     <p><strong>Order ID:</strong> ${escapeHtml(order.id)} | <strong>Date:</strong> ${escapeHtml(dateStr)}</p>
     <p><strong>Farmer:</strong> ${escapeHtml(order.farmerName)} ${farmerPhone ? `(${escapeHtml(farmerPhone)})` : ''}</p>
     <p><strong>Buyer:</strong> ${escapeHtml(order.buyerName)}</p>
     <hr/>
     <p><strong>Crop:</strong> ${escapeHtml(order.cropName)}</p>
     <p><strong>Quantity:</strong> ${order.quantityQuintal} Quintals @ ₹${order.offeredPricePerQuintal}/qtl</p>
     <h2>Total: ₹${Number(order.totalAmount).toLocaleString('en-IN')}</h2>
     <p><strong>Status:</strong> ${escapeHtml(order.status)} | <strong>Demo Payment:</strong> ${escapeHtml(order.paymentStatus)} (${escapeHtml(order.paymentMethod || '')})</p>`
  );
  return true;
}

function openPrintWindow(title, bodyHtml) {
  const win = window.open('', '_blank', 'width=760,height=840');
  if (!win) {
    window.print();
    return;
  }
  win.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title>
    <style>body{font-family:sans-serif;padding:32px;color:#171A17;line-height:1.6;}h1{color:#1B4332;}</style>
    </head><body>${bodyHtml}<script>window.onload=()=>window.print();</script></body></html>`);
  win.document.close();
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
