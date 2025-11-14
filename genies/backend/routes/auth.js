import express from 'express';
import crypto from 'crypto';
import Shop from '../models/Shop.js';

const router = express.Router();

// Generate OAuth URL
router.post('/oauth', (req, res) => {
  const { shop } = req.body;
  
  if (!shop) {
    return res.status(400).json({ error: 'Shop domain is required' });
  }

  const shopDomain = shop.includes('.myshopify.com') ? shop : `${shop}.myshopify.com`;
  const apiKey = process.env.VITE_SHOPIFY_API_KEY;
  const redirectUri = process.env.VITE_SHOPIFY_REDIRECT_URI;
  const scopes = 'read_customers,read_inventory,read_orders,read_products,write_script_tags,write_storefront_access_tokens';
  const state = crypto.randomBytes(16).toString('hex');

  const oauthUrl = `https://${shopDomain}/admin/oauth/authorize?client_id=${apiKey}&scope=${scopes}&redirect_uri=${redirectUri}&state=${state}`;

  res.json({ oauthUrl, state });
});

// OAuth callback
router.get('/auth', async (req, res) => {
  const { code, shop, state } = req.query;

  if (!code || !shop) {
    return res.redirect(`${process.env.APP_URL}?error=missing_parameters`);
  }

  try {
    // Exchange code for access token
    const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: process.env.VITE_SHOPIFY_API_KEY,
        client_secret: process.env.SHOPIFY_API_SECRET,
        code: code,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenData.access_token) {
      return res.redirect(`${process.env.APP_URL}?error=token_exchange_failed`);
    }

    // Get shop info
    const shopResponse = await fetch(`https://${shop}/admin/api/2025-07/shop.json`, {
      headers: {
        'X-Shopify-Access-Token': tokenData.access_token,
      },
    });

    const shopData = await shopResponse.json();

    // Create Storefront API access token
    let storefrontToken = null;
    try {
      const storefrontResponse = await fetch(`https://${shop}/admin/api/2025-07/storefront_access_tokens.json`, {
        method: 'POST',
        headers: {
          'X-Shopify-Access-Token': tokenData.access_token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          storefront_access_token: {
            title: 'Aladdyn Chatbot'
          }
        })
      });
      
      if (storefrontResponse.ok) {
        const storefrontData = await storefrontResponse.json();
        storefrontToken = storefrontData.storefront_access_token?.access_token;
        console.log('Created Storefront API token');
      }
    } catch (error) {
      console.error('Failed to create Storefront API token:', error);
    }

    // Save or update shop in database
    console.log('Saving shop:', shop, 'with name:', shopData.shop.name, 'email:', shopData.shop.email);
    
    // Check if shop already exists
    let shopRecord = await Shop.findOne({ shopDomain: shop });
    console.log('Existing shop found:', !!shopRecord);
    
    if (shopRecord) {
      // Update existing shop
      shopRecord.shopName = shopData.shop.name;
      shopRecord.accessToken = tokenData.access_token;
      shopRecord.storefrontAccessToken = storefrontToken;
      shopRecord.email = shopData.shop.email;
      await shopRecord.save();
      console.log('Updated existing shop with ID:', shopRecord._id);
    } else {
      // Create new shop
      try {
        shopRecord = new Shop({
          shopName: shopData.shop.name,
          shopDomain: shop,
          accessToken: tokenData.access_token,
          storefrontAccessToken: storefrontToken,
          email: shopData.shop.email,
        });
        await shopRecord.save();
        console.log('Created new shop with ID:', shopRecord._id);
      } catch (error) {
        console.error('Error creating shop:', error);
        // If there's a duplicate key error, try to find the existing shop
        if (error.code === 11000) {
          shopRecord = await Shop.findOne({ shopDomain: shop });
          console.log('Found existing shop after duplicate error:', shopRecord._id);
        } else {
          throw error;
        }
      }
    }
    
    // List all shops for debugging
    const allShops = await Shop.find({});
    console.log('All shops in database:', allShops.map(s => ({ id: s._id, domain: s.shopDomain, name: s.shopName })));

    // Sync products during OAuth
    try {
      const productsResponse = await fetch(`https://${shop}/admin/api/2025-07/products.json`, {
        headers: {
          'X-Shopify-Access-Token': tokenData.access_token,
        },
      });

      const productsData = await productsResponse.json();
      const products = productsData.products || [];

      const Product = (await import('../models/Product.js')).default;

      for (const product of products) {
        const variants = product.variants?.map(variant => ({
          variant_id: variant.id.toString(),
          sku: variant.sku || '',
          price: variant.price || '0.00',
          inventory_level: variant.inventory_quantity || 0,
          title: variant.title || '',
          option1: variant.option1 || null,
          option2: variant.option2 || null,
          option3: variant.option3 || null,
          weight: variant.weight || 0,
          compare_at_price: variant.compare_at_price || null
        })) || [];
        
        // Extract all product images
        const productImages = product.images?.map(img => img.src) || [];
        
        await Product.findOneAndUpdate(
          { product_id: product.id.toString() },
          {
            product_id: product.id.toString(),
            shop_id: shopRecord._id,
            product_name: product.title,
            product_description: product.body_html || '',
            variants: variants,
            product_images: productImages,
            status: product.status,
            updated_at: new Date()
          },
          { upsert: true, new: true }
        );
      }

      // Sync customers during OAuth
      const customersResponse = await fetch(`https://${shop}/admin/api/2025-07/customers.json`, {
        headers: {
          'X-Shopify-Access-Token': tokenData.access_token,
        },
      });

      const customersData = await customersResponse.json();
      const customers = customersData.customers || [];

      const Customer = (await import('../models/Customer.js')).default;

      for (const customer of customers) {
        const addresses = customer.addresses?.map(addr => ({
          address1: addr.address1 || '',
          city: addr.city || '',
          province: addr.province || '',
          country: addr.country || '',
          zip: addr.zip || '',
          phone: addr.phone || '',
          is_default: addr.default || false
        })) || [];
        
        await Customer.findOneAndUpdate(
          { customer_id: customer.id.toString() },
          {
            customer_id: customer.id.toString(),
            shop_id: shopRecord._id,
            first_name: customer.first_name || '',
            last_name: customer.last_name || '',
            email: customer.email,
            phone: customer.phone || '',
            orders_count: customer.orders_count || 0,
            total_spent: customer.total_spent || '0.00',
            state: customer.state || 'enabled',
            tags: customer.tags ? customer.tags.split(',').map(tag => tag.trim()) : [],
            addresses: addresses,
            updated_at: new Date()
          },
          { upsert: true, new: true }
        );
      }

      // Sync orders during OAuth
      const ordersResponse = await fetch(`https://${shop}/admin/api/2025-07/orders.json`, {
        headers: {
          'X-Shopify-Access-Token': tokenData.access_token,
        },
      });

      const ordersData = await ordersResponse.json();
      const orders = ordersData.orders || [];

      const Order = (await import('../models/Order.js')).default;

      for (const order of orders) {
        // Find customer in database
        const customer = await Customer.findOne({ 
          customer_id: order.customer?.id?.toString() 
        });

        const items = order.line_items?.map(item => ({
          product_name: item.title || '',
          quantity: item.quantity || 0,
          price: item.price || '0.00',
          sku: item.sku || ''
        })) || [];
        
        await Order.findOneAndUpdate(
          { order_id: order.id.toString() },
          {
            order_id: order.id.toString(),
            shop_id: shopRecord._id,
            customer_id: customer?._id || null,
            date: new Date(order.created_at),
            customer_name: order.customer ? 
              `${order.customer.first_name || ''} ${order.customer.last_name || ''}`.trim() : 
              'Guest',
            total: order.total_price || '0.00',
            payment_status: order.financial_status || 'pending',
            items: items,
            delivery_method: order.shipping_lines?.[0]?.title || '',
            updated_at: new Date()
          },
          { upsert: true, new: true }
        );
      }

      // Sync store policies during OAuth
      const StorePolicy = (await import('../models/StorePolicy.js')).default;
      
      // Fetch policies from Shopify
      const policiesResponse = await fetch(`https://${shop}/admin/api/2025-07/policies.json`, {
        headers: {
          'X-Shopify-Access-Token': tokenData.access_token,
        },
      });

      const policiesData = await policiesResponse.json();
      const policies = policiesData.policies || [];

      // Parse policies by type
      const policyMap = {};
      policies.forEach(policy => {
        policyMap[policy.handle] = {
          enabled: true,
          content: policy.body || '',
          title: policy.title || ''
        };
      });

      await StorePolicy.findOneAndUpdate(
        { shop_id: shopRecord._id },
        {
          shop_id: shopRecord._id,
          return_rules_enabled: true,
          return_days: 30,
          free_return_shipping: true,
          restocking_fee: false,
          final_sale_items: false,
          pos_locations_count: 2,
          return_refund_policy: policyMap['refund-policy'] || { enabled: false, content: '' },
          privacy_policy: { 
            ...policyMap['privacy-policy'] || { enabled: false, content: '' },
            automated: true
          },
          terms_of_service: policyMap['terms-of-service'] || { enabled: false, content: '' },
          shipping_policy: policyMap['shipping-policy'] || { enabled: false, content: '' },
          contact_information: policyMap['contact-information'] || { enabled: false, content: '' },
          purchase_options_cancellation_policy: policyMap['subscription-policy'] || { enabled: false, content: '' },
          updated_at: new Date()
        },
        { upsert: true, new: true }
      );

      // Create or update chatbot script
      const ChatbotScript = (await import('../models/ChatbotScript.js')).default;
      
      const scriptId = shopRecord._id.toString();
      const scriptUrl = `http://localhost:5000/chatbot.min.js?apiKey=${scriptId}`;
      
      await ChatbotScript.findOneAndUpdate(
        { shop_id: shopRecord._id },
        {
          shop_id: shopRecord._id,
          script_id: scriptId,
          script_url: scriptUrl,
          color_gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          is_active: true,
          updated_at: new Date()
        },
        { upsert: true, new: true }
      );
      
      console.log('Created/updated chatbot script during OAuth');

    } catch (syncError) {
      console.error('Data sync failed during OAuth:', syncError);
    }

    res.redirect(`${process.env.APP_URL}/dashboard?connected=true&shop=${shop}`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.redirect(`${process.env.APP_URL}?error=oauth_failed`);
  }
});

export default router;