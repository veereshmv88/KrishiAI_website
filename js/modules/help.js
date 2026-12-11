import { b, t, getLang } from '../i18n.js';
import { MINIMAL_ILLUSTRATIONS, icon } from '../data/media.js';
import { speakText } from '../services/ai.js';

const HELP_TOPICS = [
  {
    id: 'register',
    img: MINIMAL_ILLUSTRATIONS.hero,
    enTitle: '1. How to Register (Farmer or Buyer)',
    knTitle: '1. ಖಾತೆ ನೋಂದಣಿ ಮಾಡುವುದು ಹೇಗೆ?',
    enSteps: [
      'Tap "Farmer Sign Up" (for selling crops) or "Buyer Sign Up" (for purchasing crops).',
      'Enter your full name, select your Karnataka district & taluk, mobile number, and email.',
      'Your mobile number stays hidden until a farmer accepts an order.',
    ],
    knSteps: [
      'ಬೆಳೆ ಮಾರಾಟ ಮಾಡಲು "ರೈತ ನೋಂದಣಿ" ಅಥವಾ ಖರೀದಿಸಲು "ಖರೀದಿದಾರ ನೋಂದಣಿ" ಆಯ್ಕೆಮಾಡಿ.',
      'ನಿಮ್ಮ ಹೆಸರು, ಕರ್ನಾಟಕದ ಜಿಲ್ಲೆ ಮತ್ತು ತಾಲೂಕು, ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಮತ್ತು ಇಮೇಲ್ ನಮೂದಿಸಿ.',
      'ರೈತರು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸುವವರೆಗೆ ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಯಾರಿಗೂ ತೋರಿಸಲಾಗುವುದಿಲ್ಲ.',
    ],
  },
  {
    id: 'sell',
    img: MINIMAL_ILLUSTRATIONS.harvest,
    enTitle: '2. How to Sell Crops (7 Easy Steps)',
    knTitle: '2. ಬೆಳೆ ಮಾರಾಟ ಮಾಡುವುದು ಹೇಗೆ? (7 ಸುಲಭ ಹಂತಗಳು)',
    enSteps: [
      'Tap "Sell Your Crops" from the Home screen.',
      'Follow Steps 1 to 7: Choose crop -> Upload photo -> Enter quantity & price -> Confirm location -> Review -> Publish.',
      'Use the "Voice Help" button on any step if you want instructions read aloud.',
    ],
    knSteps: [
      'ಮುಖಪುಟದಲ್ಲಿ "ನಿಮ್ಮ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಿ" ಕಾರ್ಡ್ ಒತ್ತಿರಿ.',
      'ಹಂತ 1 ರಿಂದ 7 ರವರೆಗೆ ಅನುಸರಿಸಿ: ಬೆಳೆ ಆರಿಸಿ -> ಫೋಟೋ ಹಾಕಿ -> ಪ್ರಮಾಣ ಮತ್ತು ದರ ಬರೆಯಿರಿ -> ಸ್ಥಳ ಖಚಿತಪಡಿಸಿ -> ಪ್ರಕಟಿಸಿ.',
      'ಯಾವುದೇ ಹಂತದಲ್ಲಿ ಅರ್ಥವಾಗದಿದ್ದರೆ "ಧ್ವನಿ ಮಾರ್ಗದರ್ಶನ" ಒತ್ತಿ ಕೇಳಬಹುದು.',
    ],
  },
  {
    id: 'buy',
    img: MINIMAL_ILLUSTRATIONS.harvest,
    enTitle: '3. How to Buy Crops',
    knTitle: '3. ಬೆಳೆಗಳನ್ನು ಖರೀದಿಸುವುದು ಹೇಗೆ?',
    enSteps: [
      'Open "Explore Crops" and tap any crop category picture (e.g., Rice, Tomato, Onion).',
      'Tap "View Details & Buy" on any farmer lot to see price per quintal & per kg.',
      'Send a Purchase Request with your desired quantity and offered price.',
    ],
    knSteps: [
      '"ಬೆಳೆಗಳನ್ನು ನೋಡಿ" ತೆರೆದು ನಿಮಗೆ ಬೇಕಾದ ಬೆಳೆಯ ಚಿತ್ರವನ್ನು ಒತ್ತಿರಿ.',
      'ಯಾವುದೇ ರೈತರ ಪಟ್ಟಿಯ ಮೇಲೆ "ವಿವರ ನೋಡಿ ಮತ್ತು ಖರೀದಿಸಿ" ಒತ್ತಿ.',
      'ನಿಮಗೆ ಬೇಕಾದ ಪ್ರಮಾಣ ಮತ್ತು ದರವನ್ನು ನಮೂದಿಸಿ ಖರೀದಿ ವಿನಂತಿ ಕಳುಹಿಸಿ.',
    ],
  },
  {
    id: 'mandi',
    img: MINIMAL_ILLUSTRATIONS.mandi,
    enTitle: '4. How to Check Mandi Prices',
    knTitle: '4. ಮಂಡಿ ದರಗಳನ್ನು ನೋಡುವುದು ಹೇಗೆ?',
    enSteps: [
      'Open "Live Mandi Prices", choose your Commodity and Karnataka District (Nearest Mandi auto-matches).',
      'Tap "Fetch Prices with Gemini AI" to retrieve verified public APMC reports with source URLs.',
    ],
    knSteps: [
      '"ಲೈವ್ ಮಂಡಿ ದರಗಳು" ತೆರೆದು ನಿಮ್ಮ ಬೆಳೆ ಮತ್ತು ಕರ್ನಾಟಕದ ಜಿಲ್ಲೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
      '"Gemini AI ಮೂಲಕ ದರ ಪಡೆಯಿರಿ" ಒತ್ತಿ ದೃಢೀಕೃತ ದರಗಳು ಮತ್ತು ಮೂಲ ಲಿಂಕ್‌ಗಳನ್ನು ನೋಡಿ.',
    ],
  },
  {
    id: 'doctor',
    img: MINIMAL_ILLUSTRATIONS.botanical,
    enTitle: '5. How to Use the AI Crop Doctor',
    knTitle: '5. AI ಬೆಳೆ ವೈದ್ಯರನ್ನು ಬಳಸುವುದು ಹೇಗೆ?',
    enSteps: [
      'Select your crop and take a sharp daylight photo of a single leaf.',
      'Tap "Analyse Crop" (uses Gemini Vision AI when configured).',
      'Download the PDF report and always confirm with your local RSK officer before spraying.',
    ],
    knSteps: [
      'ನಿಮ್ಮ ಬೆಳೆಯನ್ನು ಆರಿಸಿ ಮತ್ತು ಹಗಲು ಬೆಳಕಿನಲ್ಲಿ ಒಂದು ಎಲೆಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
      '"ಬೆಳೆ ವಿಶ್ಲೇಷಿಸಿ" ಒತ್ತಿ ಸಲಹೆ ಪಡೆಯಿರಿ ಮತ್ತು PDF ವರದಿಯನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
      'ಯಾವುದೇ ಔಷಧಿ ಸಿಂಪರಣೆಗೆ ಮುನ್ನ ಸಮೀಪದ RSK ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    ],
  },
  {
    id: 'contact',
    img: MINIMAL_ILLUSTRATIONS.trade,
    enTitle: '6. How to Contact Farmers Safely',
    knTitle: '6. ರೈತರನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಸಂಪರ್ಕಿಸುವುದು ಹೇಗೆ?',
    enSteps: [
      'Use "Contact Farmer / Chat" on any listing to ask questions or send price offers in Kannada or English.',
      'Phone numbers remain private and automatically unlock once the farmer accepts your order.',
    ],
    knSteps: [
      'ಯಾವುದೇ ಬೆಳೆ ಪಟ್ಟಿಯಲ್ಲಿ "ರೈತರನ್ನು ಸಂಪರ್ಕಿಸಿ" ಒತ್ತಿ ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಸಂದೇಶ ಕಳುಹಿಸಿ.',
      'ರೈತರು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಮಾತ್ರ ಫೋನ್ ಸಂಖ್ಯೆಗಳು ಪರಸ್ಪರ ಕಾಣಿಸುತ್ತವೆ.',
    ],
  },
  {
    id: 'orders',
    img: MINIMAL_ILLUSTRATIONS.tractor,
    enTitle: '7. How to Manage & Track Orders',
    knTitle: '7. ಆರ್ಡರ್‌ಗಳನ್ನು ನಿರ್ವಹಿಸುವುದು ಮತ್ತು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ?',
    enSteps: [
      'When a farmer accepts an order, inventory updates automatically and the 8-stage tracker begins.',
      'Track every stage from "Request Submitted" through "Preparing Crop", "In Transit", and "Completed".',
    ],
    knSteps: [
      'ರೈತರು ಬೇಡಿಕೆ ಸ್ವೀಕರಿಸಿದಾಗ ದಾಸ್ತಾನು ತಾನಾಗಿಯೇ ಅಪ್‌ಡೇಟ್ ಆಗುತ್ತದೆ ಮತ್ತು 8-ಹಂತದ ಟ್ರ್ಯಾಕಿಂಗ್ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ.',
      '"ಬೆಳೆ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ" ಇಂದ "ಪೂರ್ಣಗೊಂಡಿದೆ" ವರೆಗೆ ಪ್ರತಿಯೊಂದು ಹಂತವನ್ನು ನೇರವಾಗಿ ನೋಡಿ.',
    ],
  },
  {
    id: 'payment',
    img: MINIMAL_ILLUSTRATIONS.mandi,
    enTitle: '8. How Payment Prototypes Work',
    knTitle: '8. ಪಾವತಿ ಪ್ರೋಟೋಟೈಪ್ ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ?',
    enSteps: [
      'KrishiAI includes a 10-method Payment UI Prototype (Cash, UPI, Google Pay, PhonePe, Paytm, BHIM, Cards, Net Banking, Wallets).',
      'It is strictly for testing the workflow and generates "DEMO TRANSACTION – NO REAL MONEY TRANSFERRED" receipts. No real money is moved.',
    ],
    knSteps: [
      'KrishiAI ನಲ್ಲಿ 10 ಪಾವತಿ ವಿಧಾನಗಳ ಪ್ರೋಟೋಟೈಪ್ ಪರದೆ ಇದೆ (ನಗದು, UPI, Google Pay, PhonePe, ಕಾರ್ಡ್ ಇತ್ಯಾದಿ).',
      'ಇದು ಕೇವಲ ಪರೀಕ್ಷೆಗಾಗಿ ಮಾತ್ರ — ಯಾವುದೇ ನಿಜವಾದ ಹಣ ವರ್ಗಾವಣೆಯಾಗುವುದಿಲ್ಲ.',
    ],
  },
];

export function renderHelpCentreView() {
  return `
    <section class="app-welcome-banner">
      <div>
        <h2>${b('KrishiAI Help & Support Centre', 'ಕೃಷಿAI ಸಹಾಯ ಮತ್ತು ಮಾರ್ಗದರ್ಶನ ಕೇಂದ್ರ')}</h2>
        <p>${b('Simple step-by-step picture guides designed for farmers and older adults. Tap Listen on any guide to hear it aloud.', 'ರೈತರು ಮತ್ತು ಹಿರಿಯರಿಗೆ ಸುಲಭವಾಗಿ ಅರ್ಥವಾಗುವ ಚಿತ್ರ ಸಹಿತ ಮಾರ್ಗದರ್ಶನ. ಕೇಳಲು ಧ್ವನಿ ಬಟನ್ ಒತ್ತಿರಿ.')}</p>
      </div>
    </section>
    <div class="grid-2">
      ${HELP_TOPICS.map((tp) => `
        <article class="card">
          <img src="${tp.img}" alt="${tp.enTitle}" style="width:100%;height:130px;object-fit:cover;border-radius:12px;margin-bottom:12px" />
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
            <h3 class="card-title">${b(tp.enTitle, tp.knTitle)}</h3>
            <button type="button" class="btn btn-outline btn-xs" data-listen-help="${tp.id}">${icon('volume-2')} ${t('listen_page')}</button>
          </div>
          <ol style="padding-left:20px;margin:0;display:flex;flex-direction:column;gap:6px">
            ${(getLang() === 'kn' ? tp.knSteps : tp.enSteps).map((s) => `<li>${s}</li>`).join('')}
          </ol>
        </article>
      `).join('')}
    </div>
  `;
}

export function bindHelpEvents(root) {
  root.querySelectorAll('[data-listen-help]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tp = HELP_TOPICS.find((x) => x.id === btn.dataset.listenHelp);
      if (!tp) return;
      const text = getLang() === 'kn'
        ? `${tp.knTitle}. ${tp.knSteps.join(' ')}`
        : `${tp.enTitle}. ${tp.enSteps.join(' ')}`;
      speakText(text, getLang());
    });
  });
}

export function getContextualHelpText(key) {
  const map = {
    profit: b('Enter your farm acres, expected quintals per acre, expected selling price per quintal, and total farming cost per acre to estimate net profit.', 'ನಿಮ್ಮ ಜಮೀನಿನ ಎಕರೆ, ಎಕರೆಗೆ ಇಳುವರಿ (ಕ್ವಿಂಟಾಲ್), ದರ ಮತ್ತು ಖರ್ಚನ್ನು ನಮೂದಿಸಿ ನಿವ್ವಳ ಲಾಭವನ್ನು ನೋಡಿ.'),
    price: b('In Karnataka markets, grain and vegetable wholesale rates are commonly quoted per Quintal (100 kg). Divide by 100 to see the per-kg price.', 'ಕರ್ನಾಟಕದ ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಬೆಲೆಗಳನ್ನು ಸಾಮಾನ್ಯವಾಗಿ ಕ್ವಿಂಟಾಲ್ (100 ಕೆ.ಜಿ) ಲೆಕ್ಕದಲ್ಲಿ ಹೇಳಲಾಗುತ್ತದೆ. 100 ರಿಂದ ಭಾಗಿಸಿದರೆ ಕೆ.ಜಿ ದರ ಸಿಗುತ್ತದೆ.'),
  };
  return map[key] || '';
}
