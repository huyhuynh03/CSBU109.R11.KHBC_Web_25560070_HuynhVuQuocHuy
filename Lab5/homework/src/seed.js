'use strict';

const { connectDB, disconnectDB } = require('./db');
const Category = require('./models/Category');
const Product = require('./models/Product');
const User = require('./models/User');
const Order = require('./models/Order');

const CATEGORIES = ['Beverage', 'Fruit', 'Food'];
const PRODUCTS = [
  ['Banana', 'Fruit', 30, 5000],
  ['Apple', 'Fruit', 50, 10000],
  ['Soda', 'Beverage', 6, 15000],
  ['Egg', 'Food', 20, 3000],
  ['CocaCola', 'Beverage', 25, 15000],
  ['Lemon', 'Fruit', 150, 8000],
  ['Peach', 'Fruit', 40, 15],
  ['Imported product', 'Beverage', 1, 100]
];

async function seed() {
  await connectDB();
  await Promise.all([Category.deleteMany({}), Product.deleteMany({}), User.deleteMany({}), Order.deleteMany({})]);

  const categories = await Category.insertMany(CATEGORIES.map((name) => ({ name })));
  const byName = Object.fromEntries(categories.map((c) => [c.name, c._id]));
  const products = await Product.insertMany(PRODUCTS.map(([name, category, quantity, price]) => ({
    name, categoryId: byName[category], quantity, price, status: 'active'
  })));

  const [admin, normal] = await User.create([
    { fullName: 'Admin User', email: 'admin@example.com', password: 'admin123', type: 'admin' },
    { fullName: 'Normal User', email: 'user@example.com', password: 'user123', type: 'normal' }
  ]);

  const apple = products.find((p) => p.name === 'Apple');
  const banana = products.find((p) => p.name === 'Banana');
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(10, 0, 0, 0);

  const order = await Order.create({
    userId: normal._id,
    items: [{ productId: apple._id, name: apple.name, price: apple.price, quantity: 2 }],
    totalAmount: apple.price * 2,
    status: 'completed'
  });
  // Backdate it so the daily report (which reads yesterday) picks it up.
  await Order.updateOne({ _id: order._id }, { $set: { createdAt: yesterday } }, { timestamps: false });

  console.log('[SEED] Done. Admin: admin@example.com / admin123 | User: user@example.com / user123');
  console.log(`[SEED] Sample completed order: 2 x ${apple.name} placed yesterday (revenue demo).`);
  await disconnectDB();
}

seed().catch((error) => { console.error('[SEED] Failed:', error); process.exit(1); });
