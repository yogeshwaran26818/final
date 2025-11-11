import mongoose from 'mongoose';

const storePolicySchema = new mongoose.Schema({
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true,
    unique: true
  },
  // Return Rules
  return_rules_enabled: {
    type: Boolean,
    default: false
  },
  return_days: {
    type: Number,
    default: 30
  },
  free_return_shipping: {
    type: Boolean,
    default: false
  },
  restocking_fee: {
    type: Boolean,
    default: false
  },
  final_sale_items: {
    type: Boolean,
    default: false
  },
  pos_locations_count: {
    type: Number,
    default: 0
  },
  
  // Written Policies
  return_refund_policy: {
    enabled: { type: Boolean, default: false },
    content: { type: String, default: '' }
  },
  privacy_policy: {
    enabled: { type: Boolean, default: false },
    automated: { type: Boolean, default: false },
    content: { type: String, default: '' }
  },
  terms_of_service: {
    enabled: { type: Boolean, default: false },
    content: { type: String, default: '' }
  },
  shipping_policy: {
    enabled: { type: Boolean, default: false },
    content: { type: String, default: '' }
  },
  contact_information: {
    enabled: { type: Boolean, default: false },
    content: { type: String, default: '' }
  },
  purchase_options_cancellation_policy: {
    enabled: { type: Boolean, default: false },
    content: { type: String, default: '' }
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

export default mongoose.model('StorePolicy', storePolicySchema);