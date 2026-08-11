// Seeds the database with an initial admin user, categories, and the item
// list transcribed from Victoria Court's paper stock ledger.
const bcrypt = require('bcryptjs');
const db = require('./database');

const ADMIN_USERNAME = process.env.SEED_ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

const categories = [
  'Beer & Malt',
  'Soft Drinks & Water',
  'Juice & Dairy',
  'Whisky',
  'Cognac & Brandy',
  'Vodka & Gin',
  'Rum, Tequila & Liqueurs',
  'Wine & Champagne',
  'Bitters'
];

// [name, category, opening_stock, rate]
const items = [
  ['Water', 'Soft Drinks & Water', 19, 0],
  ['Budweiser', 'Beer & Malt', 10, 0],
  ['Origin Beer', 'Beer & Malt', 14, 0],
  ['Big Heineken', 'Beer & Malt', 0, 0],
  ['Medium Heineken', 'Beer & Malt', 20, 0],
  ['Smirnoff Ice', 'Beer & Malt', 7, 0],
  ['Big Stout', 'Beer & Malt', 10, 0],
  ['Medium Stout', 'Beer & Malt', 24, 0],
  ['Small Stout', 'Beer & Malt', 18, 0],
  ['Trophy', 'Beer & Malt', 9, 0],
  ['Goldberg', 'Beer & Malt', 18, 0],
  ['33 Export', 'Beer & Malt', 10, 0],
  ['Gulder', 'Beer & Malt', 12, 0],
  ['Star', 'Beer & Malt', 12, 0],
  ['Legend', 'Beer & Malt', 10, 0],
  ['Smooth', 'Beer & Malt', 8, 0],
  ['Tiger', 'Beer & Malt', 16, 0],
  ['Desperado', 'Beer & Malt', 11, 0],
  ['Radler', 'Beer & Malt', 16, 0],
  ['Double Black', 'Beer & Malt', 18, 0],
  ['Fayrouz', 'Beer & Malt', 16, 0],
  ['Maltina', 'Beer & Malt', 10, 0],
  ['Amstel Malta', 'Beer & Malt', 21, 0],
  ['Coke', 'Soft Drinks & Water', 9, 0],
  ['Fanta', 'Soft Drinks & Water', 3, 0],
  ['Sprite', 'Soft Drinks & Water', 9, 0],
  ['Chivita Active', 'Juice & Dairy', 0, 0],
  ['Hollandia Yoghurt', 'Juice & Dairy', 4, 0],
  ['Chivita Exotic', 'Juice & Dairy', 1, 0],
  ['Tunik Yoghurt', 'Juice & Dairy', 11, 0],
  ['Origin Bitters', 'Bitters', 3, 0],
  ['Bolingo Bitters', 'Bitters', 23, 0],
  ['Climax', 'Beer & Malt', 8, 0],
  ['Monster', 'Soft Drinks & Water', 8, 0],
  ['Power Horse', 'Soft Drinks & Water', 0, 0],
  ['Black Bullet', 'Bitters', 13, 0],
  ['Glenfiddich 15yrs', 'Whisky', 2, 0],
  ['Glenfiddich 18yrs', 'Whisky', 3, 0],
  ['Hennessy VS', 'Cognac & Brandy', 3, 0],
  ['Hennessy VSOP', 'Cognac & Brandy', 3, 0],
  ['Martel VS', 'Cognac & Brandy', 0, 0],
  ['Martel Swift', 'Cognac & Brandy', 2, 0],
  ['Jameson Green', 'Whisky', 6, 0],
  ['Black Barrel', 'Whisky', 0, 0],
  ['Red Label', 'Whisky', 4, 0],
  ['Campari', 'Rum, Tequila & Liqueurs', 1, 0],
  ['Sky Infusion', 'Vodka & Gin', 0, 0],
  ['Tequila Sierra Big', 'Rum, Tequila & Liqueurs', 0, 0],
  ['Absolut', 'Vodka & Gin', 0, 0],
  ['Jagermeister Big', 'Rum, Tequila & Liqueurs', 3, 0],
  ['Jagermeister Small', 'Rum, Tequila & Liqueurs', 0, 0],
  ['Jack Daniel Big', 'Whisky', 0, 0],
  ['Jack Daniel Small', 'Whisky', 3, 0],
  ['Baileys', 'Rum, Tequila & Liqueurs', 5, 0],
  ['Rua Wines', 'Wine & Champagne', 0, 0],
  ['Agor Wines', 'Wine & Champagne', 4, 0],
  ['Carlo Rossi', 'Wine & Champagne', 0, 0],
  ['Four Cousins', 'Wine & Champagne', 5, 0],
  ['Norton', 'Wine & Champagne', 0, 0],
  ['Muscardo', 'Wine & Champagne', 3, 0],
  ['Andre Rose', 'Wine & Champagne', 0, 0],
  ['Eisberg', 'Wine & Champagne', 0, 0],
  ["Hardy's", 'Wine & Champagne', 4, 0],
  ['Remy Martin', 'Cognac & Brandy', 2, 0],
  ['Remy Martin 1738', 'Cognac & Brandy', 1, 0],
  ['Blue Nun', 'Wine & Champagne', 1, 0],
  ['Moet & Chandon', 'Wine & Champagne', 2, 0],
  ['Maison Castle', 'Wine & Champagne', 2, 0],
  ['Tequila Short', 'Rum, Tequila & Liqueurs', 0, 0],
  ['Absolut Vodka Short', 'Vodka & Gin', 0, 0],
  ['Orange Juice', 'Juice & Dairy', 8, 0],
  ['Tiger Nut', 'Juice & Dairy', 0, 0],
  ['Zobo', 'Juice & Dairy', 8, 0],
  ['Disaronno Vodka', 'Vodka & Gin', 20, 0],
  ['Dudu Juice', 'Juice & Dairy', 1, 0],
  ['Tequila Olmeca', 'Rum, Tequila & Liqueurs', 0, 0],
  ['Castillero Del Diablo', 'Wine & Champagne', 2, 0],
  ["Jacob's Creek Red", 'Wine & Champagne', 2, 0],
  ["Jacob's Creek Classic", 'Wine & Champagne', 2, 0],
  ['Water Melon Juice', 'Juice & Dairy', 0, 0],
  ['Pineapple Juice', 'Juice & Dairy', 0, 0],
  ['Diary Yoghurt', 'Juice & Dairy', 0, 0]
];

function seed() {
  const insertCategory = db.prepare('INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, ?)');
  categories.forEach((name, i) => insertCategory.run(name, i));

  const getCategoryId = db.prepare('SELECT id FROM categories WHERE name = ?');

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const hash = bcrypt.hashSync(ADMIN_PASSWORD, 12);
    db.prepare(`INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, 'admin')`)
      .run(ADMIN_USERNAME, hash, 'Administrator');
    console.log(`Created admin user "${ADMIN_USERNAME}" — CHANGE THIS PASSWORD after first login.`);
  } else {
    console.log('Users already exist, skipping admin creation.');
  }

  const itemCount = db.prepare('SELECT COUNT(*) AS c FROM items').get().c;
  if (itemCount === 0) {
    const insertItem = db.prepare(`
      INSERT INTO items (sn, name, category_id, opening_stock, new_stock, rate, qty_sold)
      VALUES (?, ?, ?, ?, 0, ?, 0)
    `);
    const tx = db.transaction((rows) => {
      rows.forEach((row, idx) => {
        const [name, catName, opening, rate] = row;
        const cat = getCategoryId.get(catName);
        insertItem.run(idx + 1, name, cat ? cat.id : null, opening, rate);
      });
    });
    tx(items);
    console.log(`Seeded ${items.length} items.`);
  } else {
    console.log('Items already exist, skipping item seed.');
  }
}

module.exports = seed;
