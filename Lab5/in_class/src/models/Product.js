'use strict';

const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    price: { type: Number, required: true, min: 0, default: 0 },
    // Extended requirement of Exercise 3. Legacy documents have no status,
    // so queries must use { $ne: 'archived' } rather than { status: 'active' }.
    status: { type: String, enum: ['active', 'archived'], default: 'active' }
  },
  { timestamps: true }
);

productSchema.index({ status: 1, quantity: 1, updatedAt: 1 });
productSchema.index({ categoryId: 1 });

productSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    // When the category is populated keep its name so the UI can show it directly,
    // but still expose a plain id for clients that only want the reference.
    if (ret.categoryId && typeof ret.categoryId === 'object' && ret.categoryId._id) {
      ret.categoryId = {
        id: ret.categoryId._id.toString(),
        _id: ret.categoryId._id.toString(),
        name: ret.categoryId.name
      };
    }
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Product', productSchema);
