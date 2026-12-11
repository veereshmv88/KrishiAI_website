export const MINIMAL_ILLUSTRATIONS = {
  hero: './assets/images/minimal/hero-farmer-lineart.jpg',
  harvest: './assets/images/minimal/harvest-basket-lineart.jpg',
  mandi: './assets/images/minimal/mandi-scales-lineart.jpg',
  botanical: './assets/images/minimal/leaf-botanical-lineart.jpg',
  tractor: './assets/images/minimal/tractor-farm-lineart.jpg',
  trade: './assets/images/minimal/community-trade-lineart.jpg',
};

export const AGRI_IMAGES = {
  farmer: './assets/images/hero-indian-farmer.jpg',
  paddy: './assets/images/paddy.jpg',
  ragi: './assets/images/ragi.jpg',
  wheat_millet: './assets/images/jowar.jpg',
  maize: './assets/images/maize.jpg',
  tur: './assets/images/tur.jpg',
  groundnut: './assets/images/groundnut.jpg',
  sugarcane: './assets/images/sugarcane.jpg',
  tomato: './assets/images/tomato.jpg',
  onion: './assets/images/onion.jpg',
  potato: './assets/images/potato.jpg',
  chilli: './assets/images/chilli.jpg',
  turmeric: './assets/images/turmeric.jpg',
  arecanut: './assets/images/arecanut.jpg',
  coconut: './assets/images/coconut.jpg',
  cotton: './assets/images/cotton.jpg',
  banana: './assets/images/banana.jpg',
  coffee: './assets/images/coffee.jpg',
  pepper: './assets/images/pepper.jpg',
  vegetables: './assets/images/vegetables.jpg',
  fruits: './assets/images/fruits.jpg',
  mandi: './assets/images/mandi-market.jpg',
  equipment: './assets/images/tractor-machinery.jpg',
  plant_doctor: './assets/images/leaf-inspection.jpg',
  soil: './assets/images/soil-testing.jpg',
  schemes: './assets/images/harvesting.jpg',
  land: './assets/images/warehouse.jpg',
};

const CROP_PHOTO_MAP = {
  ragi: AGRI_IMAGES.ragi,
  paddy: AGRI_IMAGES.paddy,
  maize: AGRI_IMAGES.maize,
  jowar: AGRI_IMAGES.wheat_millet,
  tur: AGRI_IMAGES.tur,
  groundnut: AGRI_IMAGES.groundnut,
  onion: AGRI_IMAGES.onion,
  tomato: AGRI_IMAGES.tomato,
  potato: AGRI_IMAGES.potato,
  chilli: AGRI_IMAGES.chilli,
  turmeric: AGRI_IMAGES.turmeric,
  arecanut: AGRI_IMAGES.arecanut,
  coconut: AGRI_IMAGES.coconut,
  sugarcane: AGRI_IMAGES.sugarcane,
  cotton: AGRI_IMAGES.cotton,
  banana: AGRI_IMAGES.banana,
  coffee: AGRI_IMAGES.coffee,
  pepper: AGRI_IMAGES.pepper,
};

export function getCropImage(cropId) {
  return CROP_PHOTO_MAP[cropId] || AGRI_IMAGES.paddy;
}

export function icon(name, cls = '') {
  return `<i data-lucide="${name}" class="${cls}" aria-hidden="true"></i>`;
}

export function refreshLucideIcons() {
  if (window.lucide?.createIcons) {
    window.lucide.createIcons();
  }
}
