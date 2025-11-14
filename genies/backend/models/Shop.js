import mongoose from 'mongoose';

const shopSchema = new mongoose.Schema({
  shopName: {
    type: String,
    required: true
  },
  shopDomain: {
    type: String,
    required: true
  },
  accessToken: {
    type: String,
    required: true
  },
  storefrontAccessToken: {
    type: String,
    default: null
  },
  email: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Ensure only shopDomain is unique, not email
shopSchema.index({ shopDomain: 1 }, { unique: true });

export default mongoose.model('Shop', shopSchema);