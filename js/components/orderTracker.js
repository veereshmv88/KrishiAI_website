import { b } from '../i18n.js';

export const ORDER_STAGES = [
  { key: 'request_submitted', en: 'Request Submitted', kn: 'ಬೇಡಿಕೆ ಸಲ್ಲಿಸಲಾಗಿದೆ' },
  { key: 'farmer_accepted', en: 'Farmer Accepted', kn: 'ರೈತರು ಸ್ವೀಕರಿಸಿದ್ದಾರೆ' },
  { key: 'order_confirmed', en: 'Order Confirmed', kn: 'ಆರ್ಡರ್ ದೃಢಪಟ್ಟಿದೆ' },
  { key: 'preparing_crop', en: 'Preparing Crop', kn: 'ಬೆಳೆ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ' },
  { key: 'ready_for_pickup', en: 'Ready for Pickup', kn: 'ಸಾಗಾಟಕ್ಕೆ ಸಿದ್ಧ' },
  { key: 'in_transit', en: 'In Transit', kn: 'ಸಾಗಾಟದಲ್ಲಿದೆ' },
  { key: 'delivered', en: 'Delivered', kn: 'ತಲುಪಿಸಲಾಗಿದೆ' },
  { key: 'completed', en: 'Completed', kn: 'ಪೂರ್ಣಗೊಂಡಿದೆ' },
];

export function resolveStageIndex(order) {
  if (typeof order.stageIndex === 'number') return order.stageIndex;
  if (order.status === 'completed') return 7;
  if (order.status === 'accepted') return 2;
  return 0;
}

export function renderOrderTimeline(order) {
  if (order.status === 'rejected') {
    return `<div class="alert alert-danger" style="margin:10px 0"><span>${b('Order Request Rejected', 'ಆರ್ಡರ್ ವಿನಂತಿಯನ್ನು ತಿರಸ್ಕರಿಸಲಾಗಿದೆ')}</span></div>`;
  }
  const currentIdx = resolveStageIndex(order);
  const history = Array.isArray(order.stageHistory) ? order.stageHistory : [];

  return `
    <div class="order-timeline" aria-label="Order progress timeline">
      ${ORDER_STAGES.map((st, idx) => {
        const isDone = idx < currentIdx || (idx === 7 && currentIdx === 7);
        const isCurrent = idx === currentIdx && idx < 7;
        const entry = history.find((h) => h.stage === st.key);
        const ts = entry?.timestamp
          ? new Date(entry.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
          : (idx === 0 && order.createdAt ? new Date(order.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
        return `
          <div class="timeline-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}">
            <div class="timeline-dot">${isDone ? '✓' : idx + 1}</div>
            <div class="timeline-label">${b(st.en, st.kn)}</div>
            ${ts ? `<div class="timeline-time">${ts}</div>` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;
}
