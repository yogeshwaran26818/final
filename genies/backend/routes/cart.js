import express from 'express';
import Cart from '../models/Cart.js';

const router = express.Router();

// Initialize empty cart collection
router.post('/init', async (req, res) => {
  try {
    const emptyCart = new Cart({});
    await emptyCart.save();
    res.json({ message: 'Cart collection initialized', cart: emptyCart });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;