import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  product_id: {
    type: String,
    required: true,
    unique: true
  },
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  product_name: {
    type: String,
    required: true
  },
  product_description: {
    type: String,
    default: ''
  },
  variants: [{
    variant_id: { type: String, required: true },
    sku: { type: String, default: '' },
    price: { type: String, required: true },
    inventory_level: { type: Number, default: 0 },
    title: { type: String, default: '' },
    option1: { type: String, default: null },
    option2: { type: String, default: null },
    option3: { type: String, default: null },
    weight: { type: Number, default: 0 },
    compare_at_price: { type: String, default: null }
  }],
  product_images: {
    type: [String],
    default: []
  },
  status: {
    type: String,
    enum: ['active', 'draft', 'archived'],
    default: 'active'
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Product', productSchema);