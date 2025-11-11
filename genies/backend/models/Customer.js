import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  customer_id: {
    type: String,
    required: true,
    unique: true
  },
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  first_name: {
    type: String,
    default: ''
  },
  last_name: {
    type: String,
    default: ''
  },
  email: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    default: ''
  },
  orders_count: {
    type: Number,
    default: 0
  },
  total_spent: {
    type: String,
    default: '0.00'
  },
  state: {
    type: String,
    default: 'enabled'
  },
  tags: {
    type: [String],
    default: []
  },
  addresses: [{
    address1: String,
    city: String,
    province: String,
    country: String,
    zip: String,
    phone: String,
    is_default: Boolean
  }],
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Customer', customerSchema);