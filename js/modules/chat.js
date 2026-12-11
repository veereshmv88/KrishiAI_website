import { t, b, getLang } from '../i18n.js';
import { createDoc, updateDocItem, compressAndUploadImage, getVisiblePhone, maskPhone } from '../services/db.js';
import { getNegotiationSuggestion, startVoiceRecognition, speakText, translateMessageText, getGuardedChatAssist } from '../services/ai.js';
import { getDistrictById } from '../data/karnataka.js';

const OFFLINE_QUEUE_KEY = 'krishiai_offline_msg_queue';
let activeChatId = null;
let chatFilterTab = 'all';
let chatSearchQuery = '';
let chatAiNote = '';
let chatSuggestedReplies = [];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function getUnreadCountForUser(user, chats) {
  if (!user) return 0;
  return chats
    .filter((c) => c.farmerId === user.uid || c.buyerId === user.uid)
    .reduce((sum, c) => sum + Number(user.uid === c.farmerId ? c.unreadFarmer || 0 : c.unreadBuyer || 0), 0);
}

export async function ensureChatThread({ listing, buyer, farmer }) {
  const chatId = `${listing.id}__${buyer.uid}__${farmer.uid}`;
  await createDoc('chats', {
    id: chatId,
    listingId: listing.id,
    listingTitle: `${listing.cropName} — ${getDistrictById(listing.district).en}`,
    cropId: listing.cropId,
    farmerId: farmer.uid,
    farmerName: farmer.name,
    buyerId: buyer.uid,
    buyerName: buyer.name,
    lastMessage: 'Conversation started',
    lastTimestamp: Date.now(),
    unreadFarmer: 0,
    unreadBuyer: 0,
  }, chatId);
  activeChatId = chatId;
  return chatId;
}

export function setActiveChat(chatId) {
  activeChatId = chatId;
}

export async function flushOfflineMessages() {
  if (!navigator.onLine) return 0;
  const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  if (!queue.length) return 0;
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  for (const item of queue) {
    await createDoc('messages', { ...item.msg, pendingOffline: false });
    await updateDocItem('chats', item.chatId, item.chatPatch);
  }
  return queue.length;
}

export function renderChatView(ctx) {
  const { user, state } = ctx;
  const mutedSet = new Set(JSON.parse(localStorage.getItem(`krishiai_muted_chats_${user.uid}`) || '[]'));
  const myChats = state.chats
    .filter((c) => c.farmerId === user.uid || c.buyerId === user.uid)
    .filter((c) => {
      if (chatFilterTab === 'muted') return mutedSet.has(c.id);
      if (chatFilterTab === 'unread') return (user.uid === c.farmerId ? c.unreadFarmer || 0 : c.unreadBuyer || 0) > 0;
      if (chatFilterTab === 'active') return !mutedSet.has(c.id);
      return true;
    })
    .filter((c) => {
      if (!chatSearchQuery) return true;
      const hay = `${c.farmerName} ${c.buyerName} ${c.listingTitle} ${c.lastMessage}`.toLowerCase();
      return hay.includes(chatSearchQuery.toLowerCase());
    })
    .sort((a, b2) => (b2.lastTimestamp || 0) - (a.lastTimestamp || 0));

  if (!activeChatId && myChats.length) activeChatId = myChats[0].id;
  const currentChat = myChats.find((c) => c.id === activeChatId) || state.chats.find((c) => c.id === activeChatId) || null;
  const messages = currentChat
    ? state.messages.filter((m) => m.chatId === currentChat.id).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    : [];

  const offlineQueue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  const queuedForCurrent = currentChat
    ? offlineQueue.filter((q) => q.chatId === currentChat.id).map((q) => q.msg)
    : [];
  const allMessages = [...messages, ...queuedForCurrent];

  const peerId = currentChat ? (currentChat.farmerId === user.uid ? currentChat.buyerId : currentChat.farmerId) : null;
  const peerName = currentChat ? (currentChat.farmerId === user.uid ? currentChat.buyerName : currentChat.farmerName) : '';
  const peerPhone = peerId ? getVisiblePhone(peerId, user, state.users, state.orders) : null;
  const listing = currentChat ? state.listings.find((l) => l.id === currentChat.listingId) : null;
  const negHint = listing
    ? getNegotiationSuggestion({ askingPrice: listing.pricePerQuintal, offerPrice: listing.pricePerQuintal, mandiMedian: null, role: user.role })
    : null;

  const quickReplies = getLang() === 'kn'
    ? ['ನಮಸ್ಕಾರ, ಈ ಬೆಳೆ ಲಭ್ಯವಿದೆಯೇ?', 'ಗುಣಮಟ್ಟ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ (Grade A)', 'ಸಾಗಾಟಕ್ಕೆ ಸಿದ್ಧವಾಗಿದೆ', 'ದಯವಿಟ್ಟು ಅಂತಿಮ ದರ ತಿಳಿಸಿ']
    : ['Namaskara, is this lot ready for pickup?', 'Moisture is tested below 11% (Grade A)', 'Can we finalize transport tomorrow?', 'Please share your best final rate'];

  return `
    <div class="chat-layout">
      <div class="chat-threads">
        <div style="padding:10px 12px;border-bottom:1px solid var(--border-hairline)">
          <div style="font-weight:700;font-size:0.85rem;margin-bottom:8px">${b('Trade Conversations', 'ಬೆಳೆ ಸಂಭಾಷಣೆಗಳು')} (${myChats.length})</div>
          <input type="search" id="chat-thread-search" value="${esc(chatSearchQuery)}" placeholder="${b('Search peer / crop...', 'ಹುಡುಕಿ...')}" style="min-height:34px;font-size:0.84rem;margin-bottom:8px" />
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${[['all', 'All'], ['active', 'Active'], ['unread', 'Unread'], ['muted', 'Muted']].map(([id, lbl]) => `
              <button type="button" class="btn ${chatFilterTab === id ? 'btn-primary' : 'btn-outline'} btn-xs" data-chat-tab="${id}">${lbl}</button>
            `).join('')}
          </div>
        </div>
        ${myChats.map((c) => {
          const unread = user.uid === c.farmerId ? c.unreadFarmer || 0 : c.unreadBuyer || 0;
          const other = user.uid === c.farmerId ? c.buyerName : c.farmerName;
          return `
            <button type="button" class="chat-thread-item ${c.id === currentChat?.id ? 'active' : ''}" data-chat-id="${c.id}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>${esc(other)}</strong>
                ${unread ? `<span class="badge badge-amber">${unread}</span>` : ''}
              </div>
              <div class="muted" style="font-size:0.78rem">${esc(c.listingTitle)}</div>
              <div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:0.78rem">${esc(c.lastMessage)}</div>
            </button>
          `;
        }).join('') || `<div style="padding:16px" class="muted">${b('No conversations yet. Start a chat from any listing or order.', 'ಇನ್ನೂ ಯಾವುದೇ ಸಂಭಾಷಣೆ ಇಲ್ಲ.')}</div>`}
      </div>

      <div class="chat-pane">
        ${currentChat ? `
          <div class="chat-header">
            <div>
              <strong>${esc(peerName)}</strong> — <span class="muted">${esc(currentChat.listingTitle)}</span>
              <div class="muted" style="font-size:0.78rem">
                ${b('Phone:', 'ಫೋನ್:')} ${peerPhone ? `<span class="mono text-green">${esc(peerPhone)}</span>` : `<span>${maskPhone('+919800000000')} (${t('phone_masked')})</span>`}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${listing ? `<button type="button" class="btn btn-outline btn-xs" id="btn-send-listing-card">${b('Listing Card', 'ಬೆಳೆ ಕಾರ್ಡ್')}</button>` : ''}
              <button type="button" class="btn btn-secondary btn-xs" id="btn-send-offer-modal">₹ ${b('Price Offer', 'ದರ ಪ್ರಸ್ತಾವನೆ')}</button>
              <button type="button" class="btn btn-outline btn-xs" id="btn-ai-suggest-replies">✨ ${b('AI Replies', 'AI ಉತ್ತರ')}</button>
              <button type="button" class="btn btn-outline btn-xs" id="btn-ai-summarize-chat">📋 ${b('Summarize', 'ಸಾರಾಂಶ')}</button>
              <button type="button" class="btn btn-outline btn-xs" id="btn-export-chat-txt">⬇ ${b('Export PII-Safe', 'ರಫ್ತು')}</button>
              <button type="button" class="btn btn-ghost btn-xs" id="btn-toggle-mute-chat">${mutedSet.has(currentChat.id) ? b('Unmute', 'ಅನ್‌ಮ್ಯೂಟ್') : b('Mute', 'ಮ್ಯೂಟ್')}</button>
              <button type="button" class="btn btn-ghost btn-xs" id="btn-chat-feedback">★ ${b('Feedback', 'ಪ್ರತಿಕ್ರಿಯೆ')}</button>
            </div>
          </div>
          ${chatAiNote ? `<div class="alert alert-info" style="margin:6px 12px 0"><span>${esc(chatAiNote)}</span></div>` : ''}

          <div class="chat-messages" id="chat-scroll-box">
            ${negHint ? `<div class="alert alert-info" style="margin-bottom:6px"><span>💡 ${esc(negHint.rationale)}</span></div>` : ''}
            ${allMessages.map((m) => {
              const mine = m.senderId === user.uid;
              return `
                <div class="msg-bubble ${mine ? 'mine' : ''}">
                  <div class="muted" style="font-size:0.72rem;margin-bottom:3px">${esc(m.senderName)} ${m.pendingOffline ? '• Queued Offline' : ''}</div>
                  ${m.text ? `<div>${esc(m.text)}</div>` : ''}
                  ${m.translatedText ? `<div class="muted" style="margin-top:4px;font-style:italic">🌐 ${esc(m.translatedText)}</div>` : ''}
                  ${m.imageUrl ? `<img src="${esc(m.imageUrl)}" alt="Shared photo" style="max-width:220px;border-radius:6px;margin-top:6px" />` : ''}
                  ${m.type === 'location' && m.location ? `<div class="msg-offer-card">📍 Shared Location: <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${m.location.lat},${m.location.lng}">${m.location.lat.toFixed(4)}, ${m.location.lng.toFixed(4)}</a></div>` : ''}
                  ${m.type === 'listing' && listing ? `<div class="msg-offer-card"><strong>${esc(listing.cropName)}</strong><br/>${listing.quantityQuintal} qtl @ ₹${listing.pricePerQuintal}/qtl (${esc(listing.quality)})</div>` : ''}
                  ${m.type === 'offer' ? `
                    <div class="msg-offer-card">
                      <strong>₹ ${m.offerPrice}/qtl × ${m.offerQty} qtl</strong> = <span class="mono">₹${(m.offerPrice * m.offerQty).toLocaleString('en-IN')}</span>
                      <div style="margin-top:6px;display:flex;gap:6px;align-items:center">
                        <span class="badge ${m.offerStatus === 'accepted' ? 'badge-green' : 'badge-amber'}">${esc(m.offerStatus || 'open')}</span>
                        ${!mine && m.offerStatus !== 'accepted' && user.role === 'farmer' ? `<button class="btn btn-primary btn-xs" data-action="accept-chat-offer" data-msg-id="${m.id}" data-price="${m.offerPrice}" data-qty="${m.offerQty}">${t('accept')}</button>` : ''}
                      </div>
                    </div>
                  ` : ''}
                  <div style="display:flex;gap:8px;margin-top:5px">
                    ${m.text ? `<button type="button" class="btn btn-ghost btn-xs" style="padding:1px 5px;color:inherit" data-action="translate-msg" data-id="${m.id}" data-text="${esc(m.text)}">🌐 ${b('Translate', 'ಅನುವಾದ')}</button>` : ''}
                    ${m.text ? `<button type="button" class="btn btn-ghost btn-xs" style="padding:1px 5px;color:inherit" data-action="tts-msg" data-text="${esc(m.text)}">🔊</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="chat-quick-bar">
            ${(chatSuggestedReplies.length ? chatSuggestedReplies : quickReplies).map((qr) => `<button type="button" class="quick-chip chat-quick-btn">${esc(qr)}</button>`).join('')}
          </div>

          <form class="chat-composer" id="form-chat-send">
            <button type="button" class="icon-btn" id="btn-chat-voice" title="Voice Input">🎙</button>
            <button type="button" class="icon-btn" id="btn-chat-img" title="Share Image">📷</button>
            <input type="file" id="chat-img-file" accept="image/*" class="hidden" />
            <button type="button" class="icon-btn" id="btn-chat-loc" title="Share Location">📍</button>
            <input type="text" id="chat-text-input" placeholder="${b('Type message in English or ಕನ್ನಡ...', 'ಸಂದೇಶ ಟೈಪ್ ಮಾಡಿ...')}" />
            <button type="submit" class="btn btn-primary btn-sm">${b('Send', 'ಕಳುಹಿಸಿ')}</button>
          </form>
        ` : `<div style="padding:28px" class="muted">${b('Select a conversation thread on the left to start messaging.', 'ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಲು ಎಡಭಾಗದ ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ.')}</div>`}
      </div>
    </div>
  `;
}

export function bindChatEvents(root, ctx) {
  const { user, state, refresh, toast, openModal, closeModal } = ctx;
  const currentChat = state.chats.find((c) => c.id === activeChatId);

  // Scroll to bottom
  const box = root.querySelector('#chat-scroll-box');
  if (box) box.scrollTop = box.scrollHeight;

  root.querySelectorAll('[data-chat-tab]').forEach((btn) => {
    btn.addEventListener('click', () => { chatFilterTab = btn.dataset.chatTab; refresh(); });
  });
  root.querySelector('#chat-thread-search')?.addEventListener('input', (e) => {
    chatSearchQuery = e.target.value;
    refresh();
  });

  root.querySelector('#btn-toggle-mute-chat')?.addEventListener('click', () => {
    if (!currentChat) return;
    const key = `krishiai_muted_chats_${user.uid}`;
    const list = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
    if (list.has(currentChat.id)) list.delete(currentChat.id);
    else list.add(currentChat.id);
    localStorage.setItem(key, JSON.stringify(Array.from(list)));
    refresh();
  });

  root.querySelector('#btn-export-chat-txt')?.addEventListener('click', () => {
    if (!currentChat) return;
    const msgs = state.messages.filter((m) => m.chatId === currentChat.id).sort((a, b2) => (a.timestamp || 0) - (b2.timestamp || 0));
    const redactPii = (str) => String(str || '').replace(/(\+?91[\-\s]?)?\d{10}/g, '[REDACTED_PHONE]').replace(/[a-zA-Z0-9.\-_]+@[a-zA-Z]+/g, '[REDACTED_ID]');
    const lines = [
      `KrishiAI Trade Chat Transcript (PII-Sanitized)`,
      `Listing: ${currentChat.listingTitle}`,
      `Participants: ${currentChat.farmerName} <-> ${currentChat.buyerName}`,
      `Exported: ${new Date().toISOString()}`,
      `----------------------------------------`,
      ...msgs.map((m) => `[${new Date(m.timestamp).toLocaleString()}] ${m.senderName}: ${redactPii(m.text)}`),
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krishiai_chat_${currentChat.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  root.querySelector('#btn-ai-suggest-replies')?.addEventListener('click', async () => {
    if (!currentChat) return;
    try {
      const msgs = state.messages.filter((m) => m.chatId === currentChat.id).slice(-8).map((m) => `${m.senderName}: ${m.text}`);
      const r = await getGuardedChatAssist({ mode: 'suggest_replies', role: user.role, listingTitle: currentChat.listingTitle, messages: msgs, lang: getLang() });
      if (Array.isArray(r.replies)) chatSuggestedReplies = r.replies;
      refresh();
    } catch (err) { toast(err.message, 'warn'); }
  });

  root.querySelector('#btn-ai-summarize-chat')?.addEventListener('click', async () => {
    if (!currentChat) return;
    try {
      const msgs = state.messages.filter((m) => m.chatId === currentChat.id).slice(-15).map((m) => `${m.senderName}: ${m.text}`);
      const r = await getGuardedChatAssist({ mode: 'summarize', role: user.role, listingTitle: currentChat.listingTitle, messages: msgs, lang: getLang() });
      chatAiNote = r.summary || '';
      refresh();
    } catch (err) { toast(err.message, 'warn'); }
  });

  // Switch threads and clear unread
  root.querySelectorAll('[data-chat-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeChatId = btn.dataset.chatId;
      const c = state.chats.find((x) => x.id === activeChatId);
      if (c) {
        const patch = user.uid === c.farmerId ? { unreadFarmer: 0 } : { unreadBuyer: 0 };
        await updateDocItem('chats', c.id, patch);
      }
      refresh();
    });
  });

  const sendPayload = async (msgFields) => {
    if (!currentChat) return;
    const msg = {
      chatId: currentChat.id,
      senderId: user.uid,
      senderName: user.name,
      senderRole: user.role,
      timestamp: Date.now(),
      ...msgFields,
    };
    const isFarmerSender = user.uid === currentChat.farmerId;
    const chatPatch = {
      lastMessage: msg.text || `[${msg.type}]`,
      lastTimestamp: msg.timestamp,
      unreadBuyer: isFarmerSender ? (currentChat.unreadBuyer || 0) + 1 : 0,
      unreadFarmer: !isFarmerSender ? (currentChat.unreadFarmer || 0) + 1 : 0,
    };

    if (!navigator.onLine) {
      const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
      queue.push({ chatId: currentChat.id, msg: { ...msg, id: `off_${Date.now()}`, pendingOffline: true }, chatPatch });
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      toast(b('Offline: message queued and will sync automatically when online.', 'ಆಫ್‌ಲೈನ್: ಆನ್‌ಲೈನ್ ಆದ ತಕ್ಷಣ ಸಂದೇಶ ಕಳುಹಿಸಲಾಗುವುದು.'), 'warn');
      refresh();
      return;
    }

    await createDoc('messages', msg);
    await updateDocItem('chats', currentChat.id, chatPatch);
  };

  root.querySelector('#form-chat-send')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = root.querySelector('#chat-text-input');
    const txt = input.value.trim();
    if (!txt) return;
    input.value = '';
    await sendPayload({ type: 'text', text: txt });
  });

  root.querySelectorAll('.chat-quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelector('#chat-text-input').value = btn.textContent;
    });
  });

  root.querySelector('#btn-chat-voice')?.addEventListener('click', () => {
    startVoiceRecognition(getLang(), (txt) => {
      root.querySelector('#chat-text-input').value = txt;
    }, (err) => toast(err, 'warn'));
  });

  root.querySelector('#btn-chat-img')?.addEventListener('click', () => root.querySelector('#chat-img-file').click());
  root.querySelector('#chat-img-file')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = await compressAndUploadImage(file, `chats/${currentChat.id}`);
    await sendPayload({ type: 'image', text: 'Shared image', imageUrl: url });
  });

  root.querySelector('#btn-chat-loc')?.addEventListener('click', () => {
    if (!navigator.geolocation) return toast('Geolocation unavailable', 'warn');
    navigator.geolocation.getCurrentPosition(
      (pos) => sendPayload({ type: 'location', text: 'Shared pickup location', location: { lat: pos.coords.latitude, lng: pos.coords.longitude } }),
      () => {
        const d = getDistrictById(user.district);
        sendPayload({ type: 'location', text: `Shared ${d.en} district location`, location: { lat: d.lat, lng: d.lng } });
      }
    );
  });

  root.querySelector('#btn-send-listing-card')?.addEventListener('click', () => {
    sendPayload({ type: 'listing', text: `Shared product card: ${currentChat.listingTitle}` });
  });

  root.querySelector('#btn-send-offer-modal')?.addEventListener('click', () => {
    const listing = state.listings.find((l) => l.id === currentChat.listingId);
    openModal(b('Send Structured Price Offer', 'ದರ ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ'), `
      <form id="form-chat-offer">
        <div class="form-row">
          <div class="form-group"><label>${b('Price (₹ / Qtl)', 'ದರ (₹/ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="co-price" value="${listing?.pricePerQuintal || 3500}" required /></div>
          <div class="form-group"><label>${b('Quantity (Qtl)', 'ಪ್ರಮಾಣ')}</label><input type="number" id="co-qty" value="10" min="1" required /></div>
        </div>
        <button type="submit" class="btn btn-primary">${b('Send Offer Card', 'ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ')}</button>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#form-chat-offer').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const price = Number(modalEl.querySelector('#co-price').value);
        const qty = Number(modalEl.querySelector('#co-qty').value);
        closeModal();
        await sendPayload({
          type: 'offer',
          text: `Offer: ${qty} qtl @ ₹${price}/qtl`,
          offerPrice: price,
          offerQty: qty,
          offerStatus: 'open',
        });
      });
    });
  });

  root.querySelectorAll('[data-action="accept-chat-offer"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await updateDocItem('messages', btn.dataset.msgId, { offerStatus: 'accepted' });
      const listing = state.listings.find((l) => l.id === currentChat.listingId);
      await createDoc('orders', {
        listingId: currentChat.listingId,
        cropId: currentChat.cropId || listing?.cropId || 'ragi',
        cropName: listing?.cropName || currentChat.listingTitle,
        farmerId: currentChat.farmerId,
        farmerName: currentChat.farmerName,
        buyerId: currentChat.buyerId,
        buyerName: currentChat.buyerName,
        quantityQuintal: Number(btn.dataset.qty),
        offeredPricePerQuintal: Number(btn.dataset.price),
        totalAmount: Number(btn.dataset.qty) * Number(btn.dataset.price),
        status: 'accepted',
        paymentMethod: '',
        paymentStatus: 'unpaid',
        transactionId: '',
        ratedByBuyer: false,
        ratedByFarmer: false,
      });
      toast(b('Offer accepted & confirmed order created! Phone numbers unlocked.', 'ಪ್ರಸ್ತಾವನೆ ಸ್ವೀಕರಿಸಲಾಗಿದೆ! ಫೋನ್ ಸಂಖ್ಯೆ ಅನ್‌ಲಾಕ್ ಆಗಿದೆ.'));
    });
  });

  root.querySelectorAll('[data-action="translate-msg"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const target = getLang() === 'kn' ? 'kn' : 'en';
        const translated = await translateMessageText(btn.dataset.text, target);
        await updateDocItem('messages', btn.dataset.id, { translatedText: translated });
      } catch (err) {
        toast(err.message, 'warn');
      }
    });
  });

  root.querySelectorAll('[data-action="tts-msg"]').forEach((btn) => {
    btn.addEventListener('click', () => speakText(btn.dataset.text, getLang()));
  });

  root.querySelector('#btn-chat-feedback')?.addEventListener('click', () => {
    openModal(b('Chat & Communication Feedback', 'ಚಾಟ್ ಪ್ರತಿಕ್ರಿಯೆ'), `
      <form id="form-chat-fb">
        <div class="form-group"><label>${b('Rating (1–5)', 'ರೇಟಿಂಗ್')}</label><select id="cfb-rate"><option value="5">5 ★ Excellent</option><option value="4">4 ★ Good</option><option value="3">3 ★ Average</option><option value="2">2 ★ Poor</option></select></div>
        <div class="form-group"><label>${b('Comments', 'ಟಿಪ್ಪಣಿ')}</label><textarea id="cfb-note" rows="3" required></textarea></div>
        <button type="submit" class="btn btn-primary">${t('submit')}</button>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#form-chat-fb').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        await createDoc('feedback', {
          userId: user.uid,
          category: 'chat',
          targetId: currentChat.id,
          rating: Number(modalEl.querySelector('#cfb-rate').value),
          comment: modalEl.querySelector('#cfb-note').value,
        });
        closeModal();
        toast(b('Chat feedback submitted.', 'ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.'));
      });
    });
  });
}
