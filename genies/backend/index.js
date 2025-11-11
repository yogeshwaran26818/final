import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import shopRoutes from './routes/shop.js';
import chatbotRoutes from './routes/chatbot/index.js';
import cartRoutes from './routes/cart.js';
import mcpRoutes from './routes/mcp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/api', authRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/mcp', mcpRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'Aladdyn Backend Server Running' });
});

app.listen(port, () => {
  console.log(`🚀 Aladdyn server running on http://localhost:${port}`);
});