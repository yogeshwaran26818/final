import mongoose from 'mongoose';

const chatbotScriptSchema = new mongoose.Schema({
  shop_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true,
    unique: true
  },
  script_id: {
    type: String,
    required: true,
    unique: true
  },
  script_url: {
    type: String,
    required: true
  },
  color_gradient: {
    type: String,
    default: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
  },
  is_active: {
    type: Boolean,
    default: true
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

export default mongoose.model('ChatbotScript', chatbotScriptSchema);