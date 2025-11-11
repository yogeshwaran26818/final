import mongoose from 'mongoose';

const cartSchema = new mongoose.Schema({
  customer_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    default: null
  },
  products: {
    type: [{
      product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
      },
      product_name: {
        type: String,
        required: true
      },
      price: {
        type: String,
        required: true
      },
      product_image_url: {
        type: String,
        default: ''
      },
      quantity: {
        type: Number,
        default: 1
      }
    }],
    default: []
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

export default mongoose.model('Cart', cartSchema);