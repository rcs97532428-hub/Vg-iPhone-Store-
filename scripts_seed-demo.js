'use strict';
// OPCIONAL: preenche a loja com produtos de EXEMPLO para você ver como o site fica.
// Uso:  npm run demo       (apaga os produtos atuais e cadastra os de exemplo)
// Depois é só excluir os exemplos no painel e cadastrar os seus. Os dados vão para o mesmo banco do site.

const path = require('node:path');
const { Store } = require('../lib/db');
const { cleanProduct } = require('../lib/validate');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const store = new Store(dataDir);
const none = () => true;

store.db.exec('DELETE FROM products');
store.setSettings({
  storeName: 'VG iPhone Store',
  tagline: 'Loja de demonstração. Edite tudo pelo painel.',
  whatsapp: '5585999990000',
  phone: '(85) 3000-0000',
  instagram: '',
  street: 'Av. Beira Mar',
  number: '1000',
  neighborhood: 'Meireles',
  city: 'Fortaleza',
  state: 'CE',
  zip: '60165-121',
  highlights: ['Aparelhos testados', 'Garantia na loja', 'Aceitamos seu aparelho'],
  announcementEnabled: true,
  announcementText: 'Loja de demonstração: estes produtos são apenas exemplos.',
});

const phones = [
  ['iPhone 16 Pro Max', '256GB', 'Titânio Deserto', 'novo', null, 9499, 9999, 2, true, true, true],
  ['iPhone 16 Pro', '128GB', 'Titânio Natural', 'novo', null, 7999, null, 1, true, false, false],
  ['iPhone 16', '128GB', 'Azul', 'novo', null, 5799, 5999, 3, false, true, true],
  ['iPhone 15 Pro Max', '256GB', 'Titânio Azul', 'seminovo', 94, 6890, 7490, 1, false, false, true],
  ['iPhone 15 Pro', '256GB', 'Titânio Preto', 'seminovo', 91, 5990, null, 2, false, false, false],
  ['iPhone 15', '128GB', 'Rosa', 'seminovo', 96, 3990, null, 4, false, false, false],
  ['iPhone 14 Pro Max', '256GB', 'Roxo', 'seminovo', 89, 4890, null, 1, false, false, false],
  ['iPhone 14', '128GB', 'Meia-noite', 'seminovo', 92, 2990, null, 0, false, false, false],
  ['iPhone 13', '128GB', 'Estelar', 'seminovo', 87, 2390, null, 3, false, false, false],
  ['iPhone 13', '256GB', 'Verde', 'seminovo', 85, 2690, null, 2, false, false, false],
  ['iPhone 12', '64GB', 'Branco', 'seminovo', 83, 1790, null, 2, false, false, false],
];
for (const [name, capacity, color, condition, battery, price, oldPrice, quantity, featured, isNew, bestseller] of phones) {
  const f = cleanProduct({ name, capacity, color, condition, battery, price, oldPrice, quantity, featured, isNew, bestseller }, 'iphone', none);
  store.createProduct('iphone', f);
}

const acc = [
  ['Capinha Transparente MagSafe', 'Capinhas', 'Transparente', 89, null, 12, false],
  ['Capinha Silicone', 'Capinhas', 'Preto', 69, null, 8, true],
  ['Película 3D Vidro', 'Películas', '', 39, null, 25, true],
  ['Carregador Turbo 20W', 'Carregadores', 'Branco', 129, 149, 10, false],
  ['Cabo USB-C para Lightning 1m', 'Cabos', 'Branco', 59, null, 15, false],
  ['Cabo USB-C 2m', 'Cabos', 'Preto', 69, null, 0, false],
  ['Fone Bluetooth', 'Fones de ouvido', 'Branco', 249, null, 5, false],
];
for (const [name, category, color, price, oldPrice, quantity, bestseller] of acc) {
  store.createProduct('accessory', cleanProduct({ name, category, color, price, oldPrice, quantity, bestseller, installments: 1 }, 'accessory', none));
}

console.log(`Demonstração carregada em ${store.file}: ${phones.length} iPhones e ${acc.length} acessórios de exemplo.`);
store.close();
