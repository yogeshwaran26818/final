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
  },
  {
    name: "search_products",
    description: "Search products by description, color, features, or any product details",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" }
      },
      required: ["query"]
    }
  }
];

// Tool implementations
const toolImplementations = {
  search_products: async (shopId, query) => {
    try {
      // Extract keywords from query
      const keywords = query.toLowerCase().split(/\s+/).filter(word => 
        word.length > 2 && !['the', 'and', 'you', 'have', 'any', 'are', 'there', 'do', 'does'].includes(word)
      );
      
      const searchConditions = keywords.map(keyword => ({
        $or: [
          { product_name: { $regex: keyword, $options: 'i' } },
          { product_description: { $regex: keyword, $options: 'i' } },
          { 'variants.title': { $regex: keyword, $options: 'i' } }
        ]
      }));
      
      const products = await Product.find({ 
        shop_id: shopId,
        $and: searchConditions
      });
      
      if (products.length === 0) {
        // Fallback: try partial matching with any keyword
        const fallbackProducts = await Product.find({ 
          shop_id: shopId,
          $or: keywords.map(keyword => ({
            $or: [
              { product_name: { $regex: keyword, $options: 'i' } },
              { product_description: { $regex: keyword, $options: 'i' } },
              { 'variants.title': { $regex: keyword, $options: 'i' } }
            ]
          }))
        });
        
        if (fallbackProducts.length === 0) {
          return { type: "text", message: "No products found matching your search." };
        }
        
        const productInfo = fallbackProducts.map(p => ({
          name: p.product_name,
          description: p.product_description,
          variants: p.variants.map(v => v.title).join(', '),
          images: p.product_images
        }));
        
        return {
          type: "product_search",
          products: productInfo,
          query: query
        };
      }
      
      // Get product descriptions for LLM processing
      const productInfo = products.map(p => ({
        name: p.product_name,
        description: p.product_description,
        variants: p.variants.map(v => v.title).join(', '),
        images: p.product_images
      }));
      
      return {
        type: "product_search",
        products: productInfo,
        query: query
      };
    } catch (error) {
      return { type: "error", message: "Failed to search products" };
    }
  },
  get_products: async (shopId) => {
    try {
      const products = await Product.find({ shop_id: shopId }).select('product_name variants product_images');
      const productData = [];
      
      products.forEach(product => {
        if (product.variants && product.variants.length > 0) {
          product.variants.forEach(variant => {
            productData.push({
              id: variant.variant_id,
              name: `${product.product_name}${variant.title !== 'Default Title' ? ` - ${variant.title}` : ''}`,
              price: variant.price,
              image: product.product_images?.[0] || '/placeholder-product.jpg',
              sku: variant.sku,
              inventory: variant.inventory_level,
              button: {
                text: variant.inventory_level > 0 ? "Add to Cart" : "Out of Stock",
                action: variant.inventory_level > 0 ? "add_to_cart" : null,
                product_id: variant.variant_id,
                disabled: variant.inventory_level <= 0
              }
            });
          });
        }
      });
      
      return {
        type: "products_carousel",
        data: productData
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
      
      // Create checkout URL for immediate use (use backend port)
      const checkoutUrl = `http://localhost:5000/api/mcp/checkout?shop=${shopId}&customer=${customerId}`;
      
      return {
        type: "products_carousel",
        message: `🛒 Your Cart (${totalItems} item${totalItems > 1 ? 's' : ''}) - Total: $${totalPrice.toFixed(2)}\n\n💳 Ready to checkout? [Click here to complete your purchase securely through Shopify](${checkoutUrl})`,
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
      
      // Get product by variant ID
      const product = await Product.findOne({
        'variants.variant_id': product_id
      });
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
      
      const existingProductIndex = cart.products.findIndex(p => p.product_id === product_id);
      
      switch (action) {
        case 'add':
          // Find variant
          const variant = product.variants?.find(v => v.variant_id === product_id) || product.variants?.[0];
          if (!variant) {
            return { type: "error", message: `Variant not found for ${product.product_name}` };
          }
          
          // Check inventory
          if (variant.inventory_level <= 0) {
            return { type: "error", message: `${product.product_name} is OUT OF STOCK` };
          }
          
          const currentQty = existingProductIndex >= 0 ? cart.products[existingProductIndex].quantity : 0;
          const totalRequested = currentQty + quantity;
          
          if (totalRequested > variant.inventory_level) {
            return { 
              type: "error", 
              message: `Only ${variant.inventory_level} ${product.product_name} available. You already have ${currentQty} in cart.` 
            };
          }
          
          if (existingProductIndex >= 0) {
            cart.products[existingProductIndex].quantity += quantity;
          } else {
            cart.products.push({
              product_id: variant.variant_id,
              product_name: `${product.product_name}${variant.title !== 'Default Title' ? ` - ${variant.title}` : ''}`,
              price: variant.price,
              product_image_url: product.product_images?.[0] || '',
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
              const variant = product.variants?.find(v => v.variant_id === product_id) || product.variants?.[0];
              if (quantity > variant?.inventory_level) {
                return { 
                  type: "error", 
                  message: `Only ${variant?.inventory_level} ${product.product_name} available` 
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

// Checkout redirect endpoint
router.get('/checkout', async (req, res) => {
  try {
    const { shop: shopId, customer: customerId } = req.query;
    
    if (!shopId || !customerId) {
      return res.status(400).send('Missing shop or customer ID');
    }

    // Get cart from database
    const cart = await Cart.findOne({ customer_id: customerId, shop_id: shopId });
    if (!cart || cart.products.length === 0) {
      return res.status(400).send('Cart is empty');
    }

    // Get shop info for Storefront API
    const Shop = (await import('../models/Shop.js')).default;
    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).send('Shop not found');
    }

    console.log('Shop info:', {
      domain: shop.shopDomain,
      hasStorefrontToken: !!shop.storefrontAccessToken,
      hasAccessToken: !!shop.accessToken
    });

    // Check if we have a storefront access token
    if (!shop.storefrontAccessToken) {
      console.log('No Storefront API token, using fallback checkout');
      // Fallback: redirect to shop's cart page
      const cartUrl = `https://${shop.shopDomain}/cart`;
      return res.redirect(cartUrl);
    }

    // Prepare cart lines for Shopify
    const lines = cart.products.map(product => ({
      quantity: product.quantity,
      merchandiseId: `gid://shopify/ProductVariant/${product.product_id}`
    }));

    console.log('Cart lines:', lines);

    // Create Shopify cart using Storefront API
    const storefrontResponse = await fetch(`https://${shop.shopDomain}/api/2023-10/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': shop.storefrontAccessToken
      },
      body: JSON.stringify({
        query: `
          mutation cartCreate($input: CartInput!) {
            cartCreate(input: $input) {
              cart {
                id
                checkoutUrl
                totalQuantity
                cost {
                  totalAmount {
                    amount
                    currencyCode
                  }
                }
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        variables: {
          input: {
            lines: lines
          }
        }
      })
    });

    console.log('Storefront API response status:', storefrontResponse.status);
    const storefrontData = await storefrontResponse.json();
    console.log('Storefront API response:', JSON.stringify(storefrontData, null, 2));
    
    if (storefrontData.data?.cartCreate?.cart) {
      const shopifyCart = storefrontData.data.cartCreate.cart;
      console.log('Redirecting to:', shopifyCart.checkoutUrl);
      res.redirect(shopifyCart.checkoutUrl);
    } else {
      console.error('Shopify cart creation failed:', storefrontData);
      // Fallback: redirect to shop's cart page
      const cartUrl = `https://${shop.shopDomain}/cart`;
      res.redirect(cartUrl);
    }

  } catch (error) {
    console.error('Checkout redirect error:', error);
    res.status(500).send('Failed to create checkout session');
  }
});

// Create Shopify checkout session
router.post('/create-checkout', async (req, res) => {
  try {
    const { shopId, customerId } = req.body;
    
    // Get cart from database
    const cart = await Cart.findOne({ customer_id: customerId, shop_id: shopId });
    if (!cart || cart.products.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    // Get shop info for Storefront API
    const Shop = (await import('../models/Shop.js')).default;
    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Prepare cart lines for Shopify
    const lines = cart.products.map(product => ({
      quantity: product.quantity,
      merchandiseId: `gid://shopify/ProductVariant/${product.product_id}`
    }));

    // Create Shopify cart using Storefront API
    const storefrontResponse = await fetch(`https://${shop.shopDomain}/api/2023-10/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': shop.storefrontAccessToken || shop.accessToken
      },
      body: JSON.stringify({
        query: `
          mutation cartCreate($input: CartInput!) {
            cartCreate(input: $input) {
              cart {
                id
                checkoutUrl
                totalQuantity
                cost {
                  totalAmount {
                    amount
                    currencyCode
                  }
                }
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        variables: {
          input: {
            lines: lines
          }
        }
      })
    });

    const storefrontData = await storefrontResponse.json();
    
    if (storefrontData.data?.cartCreate?.cart) {
      const shopifyCart = storefrontData.data.cartCreate.cart;
      res.json({ 
        checkout_url: shopifyCart.checkoutUrl,
        cart_id: shopifyCart.id,
        total_quantity: shopifyCart.totalQuantity,
        total_amount: shopifyCart.cost?.totalAmount?.amount
      });
    } else {
      console.error('Shopify cart creation error:', storefrontData);
      res.status(500).json({ error: 'Failed to create Shopify checkout' });
    }

  } catch (error) {
    console.error('Checkout creation error:', error);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

// Shopify webhook endpoint for order completion
router.post('/shopify-webhook/orders/paid', express.raw({type: 'application/json'}), async (req, res) => {
  try {
    const order = JSON.parse(req.body.toString());
    console.log('Shopify order paid webhook received:', order.id);
    
    // Find customer and clear their cart
    const Customer = (await import('../models/Customer.js')).default;
    const customer = await Customer.findOne({ 
      customer_id: order.customer?.id?.toString() 
    });
    
    if (customer) {
      // Clear the customer's cart after successful payment
      await Cart.findOneAndDelete({ 
        customer_id: customer._id,
        shop_id: customer.shop_id 
      });
      console.log('Cart cleared for customer:', customer._id);
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Shopify webhook error:', error);
    res.status(500).send('Error');
  }
});

// Variant selection endpoint
router.post('/select-variant', async (req, res) => {
  try {
    const { variant_id, sessionId } = req.body;
    
    if (!variant_id || !sessionId) {
      return res.status(400).json({ error: 'Missing variant_id or sessionId' });
    }

    // Get session
    const session = userSessions.get(sessionId);
    if (!session || !session.awaitingVariantSelection) {
      return res.status(400).json({ error: 'No pending variant selection' });
    }

    // Add variant to cart
    const cartParams = {
      action: session.pendingProduct.action,
      product_id: variant_id,
      quantity: session.pendingProduct.quantity
    };

    const toolResult = await toolImplementations.update_cart(
      session.pendingProduct.productId.split('_')[0], // Extract shopId if needed
      session.customerId,
      cartParams
    );

    // Clear session state
    session.awaitingVariantSelection = false;
    session.pendingProduct = null;
    userSessions.set(sessionId, session);

    res.json({
      type: toolResult.type,
      message: toolResult.message,
      data: toolResult.data || toolResult.cart || null
    });

  } catch (error) {
    console.error('Variant selection error:', error);
    res.status(500).json({ error: 'Failed to add variant to cart' });
  }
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

    // Check if user wants to see product images using LLM
    if (session.searchResults) {
      const imageRequestCheck = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `Analyze if the user is asking to see product images. Respond with only "YES" or "NO".

Examples:
- "yes" → YES
- "pls provide" → YES
- "show me" → YES
- "no thanks" → NO
- "tell me more" → NO`
          },
          {
            role: "user",
            content: message
          }
        ],
        temperature: 0.1,
        max_tokens: 5
      });
      
      if (imageRequestCheck.choices[0].message.content.trim().toUpperCase() === 'YES') {
        const images = session.searchResults.flatMap(p => p.images).filter(img => img);
        session.searchResults = null; // Clear after use
        userSessions.set(sessionId, session);
        
        if (images.length > 0) {
          return res.json({
            type: "images",
            message: "Here are the product images:",
            images: images.slice(0, 5) // Limit to 5 images
          });
        } else {
          return res.json({
            type: "text",
            message: "Sorry, no images are available for these products."
          });
        }
      }
    }

    // Get chat history for context
    const chatHistory = await getChatHistory(session.conversationId);

    // Check if user is in variant selection mode
    if (session.awaitingVariantSelection) {
      // Force update_cart tool for variant selection responses
      const aiResponse = {
        tool: "update_cart",
        reasoning: "User is selecting a variant",
        response_text: "Adding selected variant to cart..."
      };
      
      if (aiResponse.tool === "update_cart") {
        // Extract cart parameters from user message with chat history
        const cartParams = await extractCartParams(message, shopId, session, chatHistory);
        if (cartParams.needsVariantSelection) {
          return res.json(cartParams.variantSelectionData);
        }
        if (cartParams.error && !cartParams.needsVariantSelection) {
          return res.json({
            type: 'error',
            message: cartParams.error
          });
        }
        
        // Clear variant selection state if successful
        session.awaitingVariantSelection = false;
        session.pendingProduct = null;
        userSessions.set(sessionId, session);
        
        const toolResult = await toolImplementations[aiResponse.tool](shopId, session.customerId, cartParams);
        
        return res.json({
          type: toolResult.type,
          message: toolResult.message || aiResponse.response_text,
          data: toolResult.data || toolResult.cart || null,
          error: toolResult.type === 'error' ? toolResult.message : null
        });
      }
    }
    
    // Build messages array with history
    const messages = [
      {
        role: "system",
        content: `You are an AI assistant for an e-commerce store. Analyze the user's message and determine which tool to use.

Available tools:
- get_products: Use when user asks about products, inventory, what's available, store items, catalog, etc.
- get_cart: Use when user asks about their cart, what's in cart, cart contents, view cart, etc.
- update_cart: Use when user wants to add items to cart, remove from cart, or update cart quantities
- search_products: Use when user asks about specific product features, colors, materials, or searches for products by description

Respond with JSON in this format:
{
  "tool": "tool_name",
  "reasoning": "why this tool was chosen",
  "response_text": "friendly response to show while loading",
  "query": "search query for search_products tool (only if using search_products)"
}

If no tool is needed, use:
{
  "tool": "none",
  "response_text": "direct response to user"
}`
      }
    ];
    
    // Add chat history for context
    chatHistory.forEach(msg => {
      messages.push({ role: "user", content: msg.user_msg });
      messages.push({ role: "assistant", content: msg.bot_response });
    });
    
    // Add current message
    messages.push({ role: "user", content: message });

    // Use GPT-4o mini to determine which tool to use
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: messages,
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
        // Extract cart parameters from user message with chat history
        const cartParams = await extractCartParams(message, shopId, session, chatHistory);
        if (cartParams.needsVariantSelection) {
          // Update session to await variant selection
          session.awaitingVariantSelection = true;
          session.pendingProduct = {
            productId: cartParams.product._id,
            action: cartParams.pendingAction.action,
            quantity: cartParams.pendingAction.quantity
          };
          userSessions.set(sessionId, session);
          
          return res.json(cartParams.variantSelectionData);
        }
        if (cartParams.error && !cartParams.needsVariantSelection) {
          return res.json({
            type: 'error',
            message: cartParams.error
          });
        }
        
        toolResult = await toolImplementations[aiResponse.tool](shopId, session.customerId, cartParams);
      } else if (aiResponse.tool === 'get_cart') {
        toolResult = await toolImplementations[aiResponse.tool](shopId, session.customerId);
      } else if (aiResponse.tool === 'search_products') {
        toolResult = await toolImplementations[aiResponse.tool](shopId, aiResponse.query || message);
        
        if (toolResult.type === 'product_search') {
          // Process with LLM and ask about images
          const searchResponse = await processProductSearch(toolResult.products, toolResult.query, sessionId);
          return res.json(searchResponse);
        }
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
async function extractCartParams(message, shopId, session, chatHistory = []) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    // Check if user is responding to variant selection
    if (session.awaitingVariantSelection) {
      const product = await Product.findById(session.pendingProduct.productId);
      if (!product) {
        return { error: 'Product not found' };
      }

      // Clean message by removing common prefixes
      let cleanMessage = message.toLowerCase().trim();
      cleanMessage = cleanMessage.replace(/^(add|i want|give me|get me)\s+/i, '');
      cleanMessage = cleanMessage.replace(/\s+(to my cart|to cart)$/i, '');

      // Find variant by number, title, or price
      console.log('Looking for variant in:', product.variants.map(v => ({ title: v.title, price: v.price })));
      console.log('Clean message:', cleanMessage);
      
      let variant = null;
      
      // Check for numeric selection (1, 2, 3, etc.)
      const numMatch = cleanMessage.match(/^(\d+)$/);
      if (numMatch) {
        const index = parseInt(numMatch[1]) - 1;
        if (index >= 0 && index < product.variants.length) {
          variant = product.variants[index];
          console.log('Numeric selection found:', variant.title);
        }
      }
      
      // If no numeric match, try other methods
      if (!variant) {
        variant = product.variants.find(v => {
          const variantTitle = v.title.toLowerCase();
          
          // Price match first (most specific)
          if (cleanMessage.includes(v.price)) {
            console.log('Price match found:', v.title, v.price);
            return true;
          }
          
          // Full title match (more specific than partial)
          if (variantTitle === cleanMessage.replace(/\s*-\s*\$[\d.]+/g, '').trim()) {
            console.log('Full title match found:', v.title);
            return true;
          }
          
          // Partial title match (but not if it matches a shorter variant name)
          if (cleanMessage.includes(variantTitle) && variantTitle.length > 10) {
            console.log('Partial title match found:', v.title);
            return true;
          }
          
          return false;
        });
      }
      
      console.log('Selected variant:', variant ? variant.title : 'None found');

      if (!variant) {
        const variantList = product.variants.map(v => v.title).join(', ');
        return { 
          error: `Variant not found. Available variants: ${variantList}`,
          needsVariantSelection: true,
          product: product,
          variants: product.variants
        };
      }

      return {
        action: session.pendingProduct.action,
        product_id: variant.variant_id,
        quantity: session.pendingProduct.quantity,
        selectedVariant: variant
      };
    }

    // Build messages with chat history for context
    const messages = [
      {
        role: "system",
        content: `Extract cart action and product name from the user message. Use chat history to resolve references like "that", "it", "those". Return JSON with action, product_name, and quantity.

Actions: "add", "remove", "update"

Examples:
- "Add wireless headphones to cart" → {"action": "add", "product_name": "wireless headphones", "quantity": 1}
- "add that to my cart" (after discussing red shirts) → {"action": "add", "product_name": "red shirts", "quantity": 1}
- "Remove smart watch from cart" → {"action": "remove", "product_name": "smart watch", "quantity": 0}`
      }
    ];
    
    // Add chat history for context
    chatHistory.forEach(msg => {
      messages.push({ role: "user", content: msg.user_msg });
      messages.push({ role: "assistant", content: msg.bot_response });
    });
    
    // Add current message
    messages.push({ role: "user", content: message });

    // First extract product name and action
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: messages,
      temperature: 0.1,
      max_tokens: 50
    });

    const result = JSON.parse(completion.choices[0].message.content);
    
    // Find product by name in database
    let product = await Product.findOne({
      shop_id: shopId,
      product_name: { $regex: result.product_name, $options: 'i' }
    });
    
    // If not found, try to find by variant pattern (Product Name - Variant Name)
    if (!product && result.product_name.includes(' - ')) {
      const parts = result.product_name.split(' - ');
      const baseProductName = parts[0].trim();
      const variantName = parts.slice(1).join(' - ').trim();
      
      product = await Product.findOne({
        shop_id: shopId,
        product_name: { $regex: baseProductName, $options: 'i' }
      });
      
      if (product) {
        // Find the specific variant
        const variant = product.variants?.find(v => 
          v.title.toLowerCase().includes(variantName.toLowerCase()) ||
          variantName.toLowerCase().includes(v.title.toLowerCase())
        );
        
        if (variant) {
          return {
            action: result.action || 'add',
            product_id: variant.variant_id,
            quantity: result.quantity || 1
          };
        }
      }
    }
    
    if (!product) {
      console.log('Product not found:', result.product_name);
      return { action: 'add', product_id: null, quantity: 1, error: `Product "${result.product_name}" not found` };
    }
    
    // Check if product has multiple variants
    if (product.variants && product.variants.length > 1) {
      return {
        needsVariantSelection: true,
        product: product,
        variants: product.variants,
        pendingAction: {
          action: result.action || 'add',
          quantity: result.quantity || 1
        },
        variantSelectionData: {
          type: "variant_selection",
          message: `Please select which variant you want to add to your cart:\n\n${product.variants.map((v, index) => 
            `${index + 1}. ${v.title} - $${v.price} ${v.inventory_level > 0 ? '✅ In Stock' : '❌ Out of Stock'}`
          ).join('\n')}\n\nReply with the number (1, 2, 3, etc.) of your choice:`,
          product_name: product.product_name,
          variants: product.variants.map(v => ({
            variant_id: v.variant_id,
            title: v.title,
            price: v.price,
            inventory_level: v.inventory_level,
            available: v.inventory_level > 0
          }))
        }
      };
    }
    
    // Use first variant ID if available
    const variantId = product.variants?.[0]?.variant_id || product._id.toString();
    
    return {
      action: result.action || 'add',
      product_id: variantId,
      quantity: result.quantity || 1
    };
  } catch (error) {
    console.error('Error extracting cart params:', error);
    return { action: 'add', product_id: null, quantity: 1, error: 'Failed to parse request' };
  }
}

// Process product search with LLM
async function processProductSearch(products, query, sessionId) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const productInfo = products.map(p => 
      `Product: ${p.name}\nDescription: ${p.description}\nVariants: ${p.variants}`
    ).join('\n\n');

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a helpful e-commerce assistant. Based on the user's query and product information, provide a helpful response about the products. Be conversational and highlight relevant features. Always end with: "Would you like to see the product images?"`
        },
        {
          role: "user",
          content: `Query: ${query}\n\nProducts:\n${productInfo}`
        }
      ],
      temperature: 0.7
    });

    const response = completion.choices[0].message.content;
    
    // Store products in session for image display
    let session = userSessions.get(sessionId) || {};
    session.searchResults = products;
    userSessions.set(sessionId, session);

    return {
      type: "text",
      message: response
    };
  } catch (error) {
    return {
      type: "error",
      message: "Found products but couldn't process the information."
    };
  }
}

// Get last 5 chat messages for context
async function getChatHistory(conversationId) {
  if (!conversationId) return [];
  
  try {
    const conversation = await Conversation.findOne({ conversationId })
      .select('messages')
      .lean();
    
    if (!conversation || !conversation.messages) return [];
    
    // Return last 5 messages
    return conversation.messages.slice(-5);
  } catch (error) {
    console.error('Error getting chat history:', error);
    return [];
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