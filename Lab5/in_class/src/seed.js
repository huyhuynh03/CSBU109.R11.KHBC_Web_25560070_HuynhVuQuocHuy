'use strict';

const { connectDB, disconnectDB } = require('./db');
const Category = require('./models/Category');
const Product = require('./models/Product');
const User = require('./models/User');

const CATEGORIES = ['Beverage', 'Fruit', 'Food'];
const PRODUCTS = [
  ['Imported product', 'Beverage', 1, 100],
  ['Peach', 'Fruit', 40, 15],
  ['Soda', 'Beverage', 6, 15000],
  ['Egg', 'Food', 20, 3000],
  ['CocaCola', 'Beverage', 25, 15000],
  ['Lemon', 'Fruit', 150, 8000],
  ['Apple', 'Fruit', 50, 10000],
  ['Banana', 'Fruit', 30, 5000]
];

async function seed() {
  await connectDB();

  await Promise.all([
    Category.deleteMany({}),
    Product.deleteMany({}),
    User.deleteMany({})
  ]);

  const categories = await Category.insertMany(CATEGORIES.map((name) => ({ name })));
  const byName = Object.fromEntries(categories.map((c) => [c.name, c._id]));

  await Product.insertMany(
    PRODUCTS.map(([name, category, quantity, price]) => ({
      name,
      categoryId: byName[category],
      quantity,
      price,
      status: 'active'
    }))
  );

  await User.create([
    {
      fullName: 'Admin User',
      email: 'admin@example.com',
      password: 'admin123',
      type: 'admin'
    },
    {
      fullName: 'Normal User',
      email: 'user@example.com',
      password: 'user123',
      type: 'normal'
    }
  ]);

  console.log('[SEED] Done. Login: admin@example.com / admin123 (or user@example.com / user123)');
  await disconnectDB();
}

seed().catch((error) => {
  console.error('[SEED] Failed:', error);
  process.exit(1);
});
