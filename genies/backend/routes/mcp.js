import express from 'express';
import OpenAI from 'openai';
import Product from '../models/Product.js';
import Customer from '../models/Customer.js';
import Conversation from '../models/Conversation.js';
import Cart from '../models/Cart.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Available MCP tools
const tools = [
  {
    name: "get_products",
    description: "Fetch all products from the store with their names, prices, and images",
    parameters: {
      type: "object",
      properties: {},
      required: []
    }
  },
  {
    name: "get_cart",
    description: "Get all items currently in the user's cart",
    parameters: {
      type: "object",
      properties: {},
      required: []
    }
  },
  {
    name: "update_cart",
    description: "Add, remove, or update items in the cart with inventory validation",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["add", "remove", "update"] },
        product_id: { type: "string" },
        quantity: { type: "number" }
      },
      required: ["action", "product_id"]
    }
  }
];

// Tool implementations
const toolImplementations = {
  get_products: async (shopId) => {
    try {
      const products = await Product.find({ shop_id: shopId }).select('product_name price product_image_url inventory_level');
      return {
        type: "products_carousel",
        data: products.map(product => ({
          id: product._id,
          name: product.product_name,
          price: product.price,
          image: product.product_image_url || '/placeholder-product.jpg',
          button: {
            text: product.inventory_level > 0 ? "Add to Cart" : "Out of Stock",
            action: product.inventory_level > 0 ? "add_to_cart" : null,
            product_id: product._id.toString(),
            disabled: product.inventory_level <= 0
          }
        }))
      };
    } catch (error) {
      return { type: "error", message: "Failed to fetch products" };
    }
  },
  
  get_cart: async (shopId, customerId) => {
    try {
      const cart = await Cart.findOne({ customer_id: customerId, shop_id: shopId });
      if (!cart || cart.products.length === 0) {
        return {
          type: "text",
          message: "Your cart is empty! 🛒 Browse our products to add items."
        };
      }
      
      const totalPrice = cart.products.reduce((sum, p) => sum + (parseFloat(p.price) * p.quantity), 0);
      const totalItems = cart.products.reduce((sum, p) => sum + p.quantity, 0);
      
      // Create checkout URL with cart data
      const checkoutUrl = `http://localhost:3000/checkout?total=${totalPrice.toFixed(2)}&items=${totalItems}`;
      
      return {
        type: "products_carousel",
        message: `🛒 Your Cart (${totalItems} item${totalItems > 1 ? 's' : ''}) - Total: $${totalPrice.toFixed(2)}\n\n💳 Ready to checkout? [Click here to complete your purchase](${checkoutUrl})`,
        data: cart.products.map(product => ({
          id: product.product_id,
          name: `${product.product_name}\nQty: ${product.quantity} | Subtotal: $${(parseFloat(product.price) * product.quantity).toFixed(2)}`,
          price: parseFloat(product.price),
          image: product.product_image_url || '/placeholder-product.jpg',
          checkout_url: checkoutUrl
        }))
      };
    } catch (error) {
      return { type: "error", message: "Failed to fetch cart" };
    }
  },
  
  update_cart: async (shopId, customerId, params) => {
    try {
      const { action, product_id, quantity = 1 } = params;
      
      // Get product and check inventory
      const product = await Product.findById(product_id);
      if (!product) {
        return { type: "error", message: "Product not found" };
      }
      
      // Find or create cart
      let cart = await Cart.findOne({ customer_id: customerId, shop_id: shopId });
      if (!cart) {
        cart = new Cart({
          customer_id: customerId,
          shop_id: shopId,
          products: []
        });
      }
      
      const existingProductIndex = cart.products.findIndex(p => p.product_id.toString() === product_id);
      
      switch (action) {
        case 'add':
          // Check inventory
          if (product.inventory_level <= 0) {
            return { type: "error", message: `${product.product_name} is OUT OF STOCK` };
          }
          
          const currentQty = existingProductIndex >= 0 ? cart.products[existingProductIndex].quantity : 0;
          const totalRequested = currentQty + quantity;
          
          if (totalRequested > product.inventory_level) {
            return { 
              type: "error", 
              message: `Only ${product.inventory_level} ${product.product_name} available. You already have ${currentQty} in cart.` 
            };
          }
          
          if (existingProductIndex >= 0) {
            cart.products[existingProductIndex].quantity += quantity;
          } else {
            cart.products.push({
              product_id: product._id,
              product_name: product.product_name,
              price: product.price,
              product_image_url: product.product_image_url || '',
              quantity: quantity
            });
          }
          break;
          
        case 'remove':
          if (existingProductIndex >= 0) {
            cart.products.splice(existingProductIndex, 1);
          }
          break;
          
        case 'update':
          if (existingProductIndex >= 0) {
            if (quantity <= 0) {
              cart.products.splice(existingProductIndex, 1);
            } else {
              if (quantity > product.inventory_level) {
                return { 
                  type: "error", 
                  message: `Only ${product.inventory_level} ${product.product_name} available` 
                };
              }
              cart.products[existingProductIndex].quantity = quantity;
            }
          }
          break;
      }
      
      cart.updated_at = new Date();
      await cart.save();
      
      return {
        type: "success",
        message: `Cart updated successfully! ${product.product_name} ${action === 'remove' ? 'removed from' : action === 'add' ? 'added to' : 'updated in'} cart.`,
        cart: {
          total_items: cart.products.reduce((sum, p) => sum + p.quantity, 0),
          products: cart.products
        }
      };
      
    } catch (error) {
      console.error('Cart update error:', error);
      return { type: "error", message: "Failed to update cart" };
    }
  }
};

// Session storage for verification flow
const userSessions = new Map();

// Create Stripe checkout session
router.post('/create-checkout', async (req, res) => {
  try {
    const { cartItems, totalAmount } = req.body;
    
    // For demo purposes, create a simple checkout URL
    const checkoutUrl = `http://localhost:3000/checkout?amount=${totalAmount}&items=${cartItems.length}`;
    
    res.json({ checkout_url: checkoutUrl });
  } catch (error) {
    console.error('Checkout creation error:', error);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

// Stripe webhook endpoint
router.post('/stripe-webhook', express.raw({type: 'application/json'}), (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  
  let event;
  
  try {
    event = JSON.parse(req.body.toString());
    console.log('Stripe webhook received:', event.type);
  } catch (err) {
    console.log('Webhook signature verification failed.', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  
  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      console.log('Payment succeeded:', event.data.object.id);
      break;
    case 'checkout.session.completed':
      console.log('Checkout completed:', event.data.object.id);
      break;
    default:
      console.log(`Unhandled event type ${event.type}`);
  }
  
  res.json({received: true});
});

// MCP Chat endpoint
router.post('/chat', async (req, res) => {
  console.log('MCP Chat request received:', req.body);
  try {
    const { message, shopId, sessionId = 'default' } = req.body;
    
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Get or create user session
    let session = userSessions.get(sessionId) || { step: 'ask_name' };
    
    // Handle verification flow
    const verificationResult = await handleVerificationFlow(message, session, shopId);
    if (verificationResult) {
      userSessions.set(sessionId, verificationResult.session);
      return res.json(verificationResult.response);
    }

    // Initialize OpenAI client
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    // Use GPT-4o mini to determine which tool to use
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are an AI assistant for an e-commerce store. Analyze the user's message and determine which tool to use.

Available tools:
- get_products: Use when user asks about products, inventory, what's available, store items, catalog, etc.
- get_cart: Use when user asks about their cart, what's in cart, cart contents, view cart, etc.
- update_cart: Use when user wants to add items to cart, remove from cart, or update cart quantities

Respond with JSON in this format:
{
  "tool": "tool_name",
  "reasoning": "why this tool was chosen",
  "response_text": "friendly response to show while loading"
}

If no tool is needed, use:
{
  "tool": "none",
  "response_text": "direct response to user"
}`
        },
        {
          role: "user",
          content: message
        }
      ],
      temperature: 0.3
    });

    const aiResponse = JSON.parse(completion.choices[0].message.content);

    if (aiResponse.tool === "none") {
      return res.json({
        type: "text",
        message: aiResponse.response_text
      });
    }

    // Execute the determined tool
    if (toolImplementations[aiResponse.tool]) {
      let toolResult;
      
      if (aiResponse.tool === 'update_cart') {
        // Extract cart parameters from user message
        const cartParams = await extractCartParams(message, shopId);
        if (cartParams.error) {
          return res.json({
            type: 'error',
            message: cartParams.error
          });
        }
        toolResult = await toolImplementations[aiResponse.tool](shopId, session.customerId, cartParams);
      } else if (aiResponse.tool === 'get_cart') {
        toolResult = await toolImplementations[aiResponse.tool](shopId, session.customerId);
      } else {
        toolResult = await toolImplementations[aiResponse.tool](shopId);
      }
      
      // Store conversation for tool usage
      if (session.conversationId) {
        const responseMsg = toolResult.type === 'error' ? toolResult.message : aiResponse.response_text;
        await storeConversation(session.conversationId, message, responseMsg);
      }
      
      return res.json({
        type: toolResult.type,
        message: toolResult.message || aiResponse.response_text,
        data: toolResult.data || toolResult.cart || null,
        error: toolResult.type === 'error' ? toolResult.message : null
      });
    }

    // Store conversation and proceed with normal chat
    if (session.conversationId) {
      await storeConversation(session.conversationId, message, aiResponse.response_text);
    }
    
    res.json({
      type: "text",
      message: aiResponse.response_text
    });

  } catch (error) {
    console.error('MCP Chat Error:', error);
    res.status(500).json({
      type: "error",
      message: "Sorry, I'm having trouble processing your request right now."
    });
  }
});

// Verification flow handler
async function handleVerificationFlow(message, session, shopId) {
  switch (session.step) {
    case 'ask_name':
      const extractedName = await extractName(message);
      return {
        session: { ...session, step: 'ask_email', name: extractedName },
        response: {
          type: 'text',
          message: `Awesome, ${extractedName}! Great to meet you. 😊 Could you please share your email address? I'll use it to verify your account and provide you with personalized assistance. 📧`
        }
      };

    case 'ask_email':
      const extractedEmail = await extractEmail(message);
      const emailResult = await verifyCustomerByEmail(extractedEmail, shopId);
      if (emailResult.found) {
        const conversationId = uuidv4();
        const conversation = new Conversation({
          conversationId,
          customer_id: emailResult.customer._id,
          shop_id: emailResult.customer.shop_id,
          messages: []
        });
        await conversation.save();
        
        return {
          session: { ...session, step: 'verified', customerId: emailResult.customer._id, conversationId },
          response: {
            type: 'text',
            message: `Welcome back, ${session.name}! 🎉 How can I help you today?`
          }
        };
      } else {
        return {
          session: { ...session, step: 'new_user' },
          response: {
            type: 'text',
            message: `Thanks for your interest! 🌟 Please login to your Shopify store to continue shopping with us. We'd love to have you as a customer!`
          }
        };
      }

    case 'verified':
      return null; // Continue to normal chat flow
      
    default:
      return {
        session: { step: 'ask_name' },
        response: {
          type: 'text',
          message: 'Hello there! 👋 Before we dive into helping you find the best deal, may I get your name? (Don\'t worry — no long forms, just this one 😄)'
        }
      };
  }
}



// Verify customer by email
async function verifyCustomerByEmail(email, apiKey) {
  try {
    console.log('Email verification - Email:', email, 'API Key:', apiKey);
    
    // The API key is the script_id, find the chatbot script
    const ChatbotScript = (await import('../models/ChatbotScript.js')).default;
    const script = await ChatbotScript.findOne({ script_id: apiKey });
    
    if (!script) {
      console.log('No script found for script_id:', apiKey);
      return { found: false, customer: null };
    }
    
    console.log('Found script with shop_id:', script.shop_id);
    
    // Now find the actual shop to get the correct shop ObjectId
    const Shop = (await import('../models/Shop.js')).default;
    const shop = await Shop.findOne({ _id: script.shop_id });
    
    if (!shop) {
      console.log('No shop found for shop_id:', script.shop_id);
      return { found: false, customer: null };
    }
    
    console.log('Found shop:', shop._id);
    
    // Find customer using the shop's _id
    const customer = await Customer.findOne({
      shop_id: shop._id,
      email: email
    });
    
    console.log('Email verification result:', !!customer);
    if (customer) {
      console.log('Found customer ID:', customer._id);
    }
    return { found: !!customer, customer };
  } catch (error) {
    console.error('Email verification error:', error);
    return { found: false, customer: null };
  }
}

// Extract email using LLM
async function extractEmail(message) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Extract only the email address from the message. Return just the email address, nothing else.

Examples:
- "My email is john@example.com" → "john@example.com"
- "Contact me at sarah.smith@gmail.com" → "sarah.smith@gmail.com"
- "It's mike123@yahoo.com" → "mike123@yahoo.com"
- "Email: user@domain.org" → "user@domain.org"
-  "mailto:yogeshwark200@gmail.com" -> "yogeshwark200@gmail.com"`
        },
        {
          role: "user",
          content: message
        }
      ],
      temperature: 0.1,
      max_tokens: 20
    });

    return completion.choices[0].message.content.trim();
  } catch (error) {
    console.error('Error extracting email:', error);
    // Fallback: simple email regex
    const emailMatch = message.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    return emailMatch ? emailMatch[0] : message.trim();
  }
}

// Extract name using LLM
async function extractName(message) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Extract only the person's name from the message. Return just the name, nothing else. If multiple names, return the first one. If no clear name, return the most likely name mentioned.

Examples:
- "My name is John" → "John"
- "I'm Sarah" → "Sarah"
- "Call me Mike" → "Mike"
- "It's Kumar here" → "Kumar"
- "John Smith" → "John"`
        },
        {
          role: "user",
          content: message
        }
      ],
      temperature: 0.1,
      max_tokens: 10
    });

    return completion.choices[0].message.content.trim();
  } catch (error) {
    console.error('Error extracting name:', error);
    // Fallback: simple extraction
    const words = message.toLowerCase().split(' ');
    const nameIndex = words.findIndex(word => ['name', 'is', 'am', 'call', 'im'].includes(word));
    return nameIndex !== -1 && words[nameIndex + 1] ? words[nameIndex + 1] : words[words.length - 1];
  }
}



// Extract cart parameters from user message
async function extractCartParams(message, shopId) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    // First extract product name and action
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Extract cart action and product name from the user message. Return JSON with action, product_name, and quantity.

Actions: "add", "remove", "update"

Examples:
- "Add wireless headphones to cart" → {"action": "add", "product_name": "wireless headphones", "quantity": 1}
- "can you add the collection snowboard: liquid to my cart" → {"action": "add", "product_name": "snowboard: liquid", "quantity": 1}
- "Remove smart watch from cart" → {"action": "remove", "product_name": "smart watch", "quantity": 0}
- "Add 2 phone cases" → {"action": "add", "product_name": "phone cases", "quantity": 2}`
        },
        {
          role: "user",
          content: message
        }
      ],
      temperature: 0.1,
      max_tokens: 50
    });

    const result = JSON.parse(completion.choices[0].message.content);
    
    // Find product by name in database
    const product = await Product.findOne({
      shop_id: shopId,
      product_name: { $regex: result.product_name, $options: 'i' }
    });
    
    if (!product) {
      console.log('Product not found:', result.product_name);
      return { action: 'add', product_id: null, quantity: 1, error: `Product "${result.product_name}" not found` };
    }
    
    return {
      action: result.action || 'add',
      product_id: product._id.toString(),
      quantity: result.quantity || 1
    };
  } catch (error) {
    console.error('Error extracting cart params:', error);
    return { action: 'add', product_id: null, quantity: 1, error: 'Failed to parse request' };
  }
}

// Store conversation message
async function storeConversation(conversationId, userMsg, botResponse) {
  try {
    await Conversation.findOneAndUpdate(
      { conversationId },
      {
        $push: {
          messages: {
            user_msg: userMsg,
            bot_response: botResponse
          }
        }
      }
    );
  } catch (error) {
    console.error('Error storing conversation:', error);
  }
}

export default router;