import { b } from '../i18n.js';
import { updateDocItem, getVisiblePhone, pushNotification } from '../services/db.js';
import { downloadOrderInvoicePdf } from '../services/pdf.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const PAYMENT_METHODS = [
  { id: 'cash', icon: '<i data-lucide="banknote"></i>', name: 'Cash on Delivery / Pickup', kn: 'ಸ್ಥಳದಲ್ಲೇ ನಗದು ಪಾವತಿ (COD / Pickup)', desc: 'Pay cash at farm pickup or delivery weighbridge' },
  { id: 'upi', icon: '<i data-lucide="qr-code"></i>', name: 'UPI (ID / QR Prototype)', kn: 'UPI (ಐಡಿ / QR ಪ್ರೋಟೋಟೈಪ್)', desc: 'Simulated UPI ID or demo QR scan' },
  { id: 'gpay', icon: '<i data-lucide="smartphone"></i>', name: 'Google Pay (Prototype)', kn: 'Google Pay (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Branded Google Pay demo approval screen' },
  { id: 'phonepe', icon: '<i data-lucide="smartphone"></i>', name: 'PhonePe (Prototype)', kn: 'PhonePe (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Branded PhonePe demo approval screen' },
  { id: 'paytm', icon: '<i data-lucide="smartphone"></i>', name: 'Paytm (Prototype)', kn: 'Paytm (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Branded Paytm UPI / Wallet demo flow' },
  { id: 'bhim', icon: '<i data-lucide="smartphone"></i>', name: 'BHIM UPI (Prototype)', kn: 'BHIM UPI (ಪ್ರೋಟೋಟೈಪ್)', desc: 'NPCI BHIM demo payment interface' },
  { id: 'debit', icon: '<i data-lucide="credit-card"></i>', name: 'Debit Card (Prototype)', kn: 'ಡೆಬಿಟ್ ಕಾರ್ಡ್ (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Demo-only card UI (no real card stored)' },
  { id: 'credit', icon: '<i data-lucide="credit-card"></i>', name: 'Credit Card (Prototype)', kn: 'ಕ್ರೆಡಿಟ್ ಕಾರ್ಡ್ (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Demo-only card UI (no real card stored)' },
  { id: 'netbanking', icon: '<i data-lucide="landmark"></i>', name: 'Net Banking (Prototype)', kn: 'ನೆಟ್ ಬ್ಯಾಂಕಿಂಗ್ (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Select bank for demo redirect flow' },
  { id: 'wallet', icon: '<i data-lucide="wallet"></i>', name: 'Digital Wallet (Prototype)', kn: 'ಡಿಜಿಟಲ್ ವಾಲೆಟ್ (ಪ್ರೋಟೋಟೈಪ್)', desc: 'Select wallet for demo checkout' },
];

export function openCheckoutModal(order, ctx) {
  const { user, state, openModal, closeModal, toast } = ctx;
  const farmerPhone = getVisiblePhone(order.farmerId, user, state.users, state.orders);

  let step = 1;
  let selectedId = 'cash';
  let receiptData = null;

  const renderStep = (modalEl) => {
    const method = PAYMENT_METHODS.find((m) => m.id === selectedId) || PAYMENT_METHODS[0];
    const body = modalEl.querySelector('#checkout-body');
    const stepBadges = [
      '1. Review', '2. Summary', '3. Method', '4. Interface', '5. Confirm', '6. Receipt',
    ].map((lbl, i) => `<div class="step-pill ${i + 1 === step ? 'active' : i + 1 < step ? 'done' : ''}" style="min-width:85px;font-size:0.76rem;padding:7px 8px">${lbl}</div>`).join('');

    body.innerHTML = `
      <div class="demo-receipt-banner">PROTOTYPE ONLY — NO REAL PAYMENT PROCESSED</div>
      <div class="stepper" style="margin-bottom:14px">${stepBadges}</div>

      ${step === 1 ? `
        <h4>${b('Step 1: Review Order Details', 'ಹಂತ 1: ಆರ್ಡರ್ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ')}</h4>
        <div class="card" style="background:var(--bg-canvas);margin:12px 0">
          <p><strong>${b('Order ID:', 'ಆರ್ಡರ್ ಸಂಖ್ಯೆ:')}</strong> <span class="mono">${esc(order.id)}</span></p>
          <p><strong>${b('Crop:', 'ಬೆಳೆ:')}</strong> ${esc(order.cropName)} (${order.quantityQuintal} qtl)</p>
          <p><strong>${b('Farmer:', 'ರೈತರು:')}</strong> ${esc(order.farmerName)} ${farmerPhone ? `(${esc(farmerPhone)})` : ''}</p>
        </div>
        <button type="button" class="btn btn-primary btn-block" id="co-next">${b('Continue to Order Summary', 'ಮುಂದುವರಿಸಿ')} &rarr;</button>
      ` : ''}

      ${step === 2 ? `
        <h4>${b('Step 2: Order Summary', 'ಹಂತ 2: ಆರ್ಡರ್ ಸಾರಾಂಶ')}</h4>
        <div class="card" style="background:var(--bg-canvas);margin:12px 0">
          <div style="display:flex;justify-content:space-between"><span>${esc(order.cropName)} × ${order.quantityQuintal} qtl</span><span class="mono">₹${Number(order.totalAmount).toLocaleString('en-IN')}</span></div>
          <div style="display:flex;justify-content:space-between" class="muted"><span>Platform Fee (Prototype)</span><span class="mono">₹0</span></div>
          <hr style="border:none;border-top:1px solid var(--border-hairline);margin:8px 0"/>
          <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.15rem;color:var(--green-900)"><span>${b('Total Demo Amount', 'ಒಟ್ಟು ಮೊತ್ತ')}</span><span class="mono">₹${Number(order.totalAmount).toLocaleString('en-IN')}</span></div>
        </div>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-outline" id="co-prev">&larr; ${b('Back', 'ಹಿಂದಕ್ಕೆ')}</button>
          <button type="button" class="btn btn-primary" style="flex:1" id="co-next">${b('Choose Payment Method', 'ಪಾವತಿ ವಿಧಾನ ಆರಿಸಿ')} &rarr;</button>
        </div>
      ` : ''}

      ${step === 3 ? `
        <h4>${b('Step 3: Select Payment Method (10 Prototype Options)', 'ಹಂತ 3: ಪಾವತಿ ವಿಧಾನ ಆಯ್ಕೆಮಾಡಿ')}</h4>
        <div class="pay-grid" style="margin-top:12px">
          ${PAYMENT_METHODS.map((m) => `
            <label class="pay-card ${selectedId === m.id ? 'selected' : ''}" data-pay-id="${m.id}">
              <input type="radio" name="pay_opt" value="${m.id}" ${selectedId === m.id ? 'checked' : ''} />
              <span class="pay-icon">${m.icon}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem">${esc(b(m.name, m.kn))}</div>
                <div class="muted" style="font-size:0.76rem">${esc(m.desc)}</div>
              </div>
            </label>
          `).join('')}
        </div>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-outline" id="co-prev">&larr; ${b('Back', 'ಹಿಂದಕ್ಕೆ')}</button>
          <button type="button" class="btn btn-primary" style="flex:1" id="co-next">${b('Open Prototype Interface', 'ಮುಂದುವರಿಸಿ')} &rarr;</button>
        </div>
      ` : ''}

      ${step === 4 ? `
        <h4>${b(`Step 4: ${method.name}`, `ಹಂತ 4: ${method.kn}`)}</h4>
        <div class="card" style="background:var(--bg-canvas);margin:12px 0">
          ${selectedId === 'cash' ? `
            <div class="form-group">
              <label>${b('Cash Settlement Mode', 'ನಗದು ಪಾವತಿ ವಿಧಾನ')}</label>
              <select id="proto-cash-mode">
                <option value="Cash on Delivery">${b('Cash on Delivery (at Buyer Warehouse)', 'ತಲುಪಿಸಿದಾಗ ನಗದು (COD)')}</option>
                <option value="Cash on Pickup">${b('Cash on Pickup (at Farmer Field / APMC)', 'ಬೆಳೆ ಪಡೆಯುವಾಗ ನಗದು (Cash on Pickup)')}</option>
              </select>
            </div>
            <p class="muted">${b('Status will be recorded as "Cash Payment Pending" until marked collected.', 'ಹಣ ನೀಡುವವರೆಗೆ "Cash Payment Pending" ಎಂದು ದಾಖಲಾಗುತ್ತದೆ.')}</p>
          ` : ''}

          ${selectedId === 'upi' ? `
            <div class="form-group"><label>${b('Simulated UPI ID (Demo Only)', 'ಡೆಮೊ UPI ಐಡಿ')}</label><input type="text" id="proto-upi-id" value="demo.buyer@upi" /></div>
            <div style="text-align:center;padding:12px;background:#fff;border:1px dashed var(--border-strong);border-radius:10px">
              <div style="font-size:2rem">▦</div>
              <div class="muted">${b('Simulated UPI QR Preview — Prototype Only (Do NOT scan for real payment)', 'ಪ್ರೋಟೋಟೈಪ್ QR — ನಿಜವಾದ ಹಣ ಪಾವತಿ ಮಾಡಬೇಡಿ')}</div>
            </div>
          ` : ''}

          ${['gpay', 'phonepe', 'paytm', 'bhim'].includes(selectedId) ? `
            <div style="text-align:center;padding:16px">
              <div style="font-size:2.2rem;margin-bottom:6px">${method.icon}</div>
              <h4>${esc(method.name)}</h4>
              <p class="muted">${b(`Simulating ${method.name.replace(' (Prototype)', '')} request for ₹${Number(order.totalAmount).toLocaleString('en-IN')}. No UPI PIN is collected.`, 'ಇದು ಕೇವಲ ಡೆಮೊ ಪರದೆ. ಯಾವುದೇ UPI PIN ಸಂಗ್ರಹಿಸುವುದಿಲ್ಲ.')}</p>
            </div>
          ` : ''}

          ${['debit', 'credit'].includes(selectedId) ? `
            <p class="muted" style="margin-bottom:10px">${b('Demo-only validation. Real card credentials and CVV are NEVER stored.', 'ಇದು ಡೆಮೊ ಮಾತ್ರ. ನಿಜವಾದ ಕಾರ್ಡ್ ಸಂಖ್ಯೆ ಅಥವಾ CVV ಉಳಿಸುವುದಿಲ್ಲ.')}</p>
            <div class="form-group"><label>Test Card Number (Demo Format Only)</label><input type="text" id="proto-card-num" value="4000 0000 0000 0000" maxlength="19" /></div>
            <div class="form-row">
              <div class="form-group"><label>Demo Expiry (MM/YY)</label><input type="text" id="proto-card-exp" value="12/29" maxlength="5" /></div>
              <div class="form-group"><label>Demo CVV (Not Saved)</label><input type="password" id="proto-card-cvv" value="000" maxlength="4" /></div>
            </div>
          ` : ''}

          ${selectedId === 'netbanking' ? `
            <div class="form-group"><label>${b('Select Bank (Demo)', 'ಬ್ಯಾಂಕ್ ಆಯ್ಕೆಮಾಡಿ (ಡೆಮೊ)')}</label>
              <select id="proto-bank">
                <option>State Bank of India (Demo)</option>
                <option>Canara Bank (Demo)</option>
                <option>Karnataka Bank (Demo)</option>
                <option>Karnataka Gramin Bank (Demo)</option>
                <option>HDFC / ICICI Bank (Demo)</option>
              </select>
            </div>
          ` : ''}

          ${selectedId === 'wallet' ? `
            <div class="form-group"><label>${b('Select Wallet (Demo)', 'ವಾಲೆಟ್ ಆಯ್ಕೆಮಾಡಿ (ಡೆಮೊ)')}</label>
              <select id="proto-wallet">
                <option>Paytm Wallet (Demo)</option>
                <option>Amazon Pay (Demo)</option>
                <option>PhonePe Wallet (Demo)</option>
              </select>
            </div>
          ` : ''}
        </div>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-outline" id="co-prev">&larr; ${b('Back', 'ಹಿಂದಕ್ಕೆ')}</button>
          <button type="button" class="btn btn-primary" style="flex:1" id="co-next">${b('Review Confirmation', 'ದೃಢೀಕರಣಕ್ಕೆ ಹೋಗಿ')} &rarr;</button>
        </div>
      ` : ''}

      ${step === 5 ? `
        <h4>${b('Step 5: Confirm Demo Payment Outcome', 'ಹಂತ 5: ಡೆಮೊ ಪಾವತಿ ಫಲಿತಾಂಶ ಆಯ್ಕೆಮಾಡಿ')}</h4>
        <p class="muted" style="margin:8px 0 14px">${b('Test any prototype outcome below without transferring real money:', 'ನಿಜವಾದ ಹಣ ವರ್ಗಾವಣೆಯಿಲ್ಲದೆ ಪ್ರೋಟೋಟೈಪ್ ಸ್ಥಿತಿಯನ್ನು ಪರೀಕ್ಷಿಸಿ:')}</p>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${selectedId === 'cash' ? `
            <button type="button" class="btn btn-primary" data-confirm-status="Cash Payment Pending">Confirm: Cash Payment Pending</button>
            <button type="button" class="btn btn-secondary" data-confirm-status="Cash Payment Collected">Confirm: Cash Payment Collected</button>
          ` : `
            <button type="button" class="btn btn-primary" data-confirm-status="Demo Payment Successful">Simulate: Demo Payment Successful</button>
            <button type="button" class="btn btn-secondary" data-confirm-status="Demo Payment Pending">Simulate: Demo Payment Pending</button>
            <button type="button" class="btn btn-danger" data-confirm-status="Demo Payment Failed">Simulate: Demo Payment Failed</button>
          `}
        </div>
        <button type="button" class="btn btn-outline btn-sm" style="margin-top:12px" id="co-prev">&larr; ${b('Back', 'ಹಿಂದಕ್ಕೆ')}</button>
      ` : ''}

      ${step === 6 && receiptData ? `
        <div class="demo-receipt-banner">DEMO TRANSACTION – NO REAL MONEY TRANSFERRED</div>
        <div class="card" style="background:var(--bg-canvas);margin-bottom:14px">
          <h4>${b('Demo Receipt Generated', 'ಡೆಮೊ ರಶೀದಿ ಸಿದ್ಧವಾಗಿದೆ')}</h4>
          <p class="mono">Ref ID: ${esc(receiptData.transactionId)}</p>
          <p><strong>Method:</strong> ${esc(receiptData.paymentMethod)}</p>
          <p><strong>Demo Status:</strong> <span class="badge ${receiptData.paymentStatus.includes('Failed') ? 'badge-red' : receiptData.paymentStatus.includes('Successful') || receiptData.paymentStatus.includes('Collected') ? 'badge-green' : 'badge-amber'}">${esc(receiptData.paymentStatus)}</span></p>
          <p><strong>Amount:</strong> <span class="mono">₹${Number(order.totalAmount).toLocaleString('en-IN')}</span> (Demo Only)</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="co-dl-pdf">${b('Download Demo Receipt PDF', 'PDF ರಶೀದಿ ಡೌನ್‌ಲೋಡ್')}</button>
          <button type="button" class="btn btn-outline" id="co-done">${b('Close', 'ಮುಚ್ಚಿ')}</button>
        </div>
      ` : ''}
    `;

    body.querySelectorAll('.pay-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectedId = card.dataset.payId;
        renderStep(modalEl);
      });
    });
    body.querySelector('#co-prev')?.addEventListener('click', () => { step = Math.max(1, step - 1); renderStep(modalEl); });
    body.querySelector('#co-next')?.addEventListener('click', () => {
      if (step === 4 && ['debit', 'credit'].includes(selectedId)) {
        const cardVal = body.querySelector('#proto-card-num')?.value.replace(/\s+/g, '') || '';
        const expVal = body.querySelector('#proto-card-exp')?.value || '';
        if (cardVal.length < 12 || !/^\d{2}\/\d{2}$/.test(expVal)) {
          toast('Enter valid demo card format (12–16 digits & MM/YY). Real credentials are never saved.', 'warn');
          return;
        }
      }
      step = Math.min(5, step + 1);
      renderStep(modalEl);
    });

    body.querySelectorAll('[data-confirm-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const demoStatus = btn.dataset.confirmStatus;
        const txnId = `DEMO-PROTO-${Date.now().toString(36).toUpperCase()}`;
        const label = selectedId === 'cash'
          ? (body.querySelector('#proto-cash-mode')?.value || method.name)
          : method.name;
        receiptData = {
          paymentMethod: label,
          paymentStatus: demoStatus,
          transactionId: txnId,
        };
        await updateDocItem('orders', order.id, receiptData);
        await pushNotification({
          userId: order.farmerId,
          title: 'Demo Payment Status Updated',
          body: `${order.buyerName} recorded "${demoStatus}" (${label}) for ${order.cropName}.`,
          linkView: 'farmer_orders',
        });
        step = 6;
        renderStep(modalEl);
      });
    });

    body.querySelector('#co-dl-pdf')?.addEventListener('click', () => {
      downloadOrderInvoicePdf({ ...order, ...receiptData }, farmerPhone, user.phone);
    });
    body.querySelector('#co-done')?.addEventListener('click', closeModal);
    window.lucide?.createIcons();
  };

  openModal(b('Payment Gateway Prototype (Demo Only)', 'ಪಾವತಿ ಪ್ರೋಟೋಟೈಪ್ (ಡೆಮೊ ಮಾತ್ರ)'), `<div id="checkout-body"></div>`, renderStep);
}
