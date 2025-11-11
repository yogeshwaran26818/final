import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  order_id: {
    type: String,
    required: true,
    unique: true
  },
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  customer_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  date: {
    type: Date,
    required: true
  },
  customer_name: {
    type: String,
    required: true
  },
  total: {
    type: String,
    required: true
  },
  payment_status: {
    type: String,
    required: true
  },
  items: [{
    product_name: String,
    quantity: Number,
    price: String,
    sku: String
  }],
  delivery_method: {
    type: String,
    default: ''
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

export default mongoose.model('Order', orderSchema);