import express from 'express';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import StorePolicy from '../models/StorePolicy.js';
import ChatbotScript from '../models/ChatbotScript.js';

const router = express.Router();

// Sync products from Shopify to database
async function syncProducts(shopId, domain, accessToken) {
  try {
    const productsResponse = await fetch(`https://${domain}/admin/api/2025-07/products.json`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    });

    const productsData = await productsResponse.json();
    const products = productsData.products || [];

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
          shop_id: shopId,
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

    return products.length;
  } catch (error) {
    console.error('Sync products error:', error);
    throw error;
  }
}

// Sync customers from Shopify to database
async function syncCustomers(shopId, domain, accessToken) {
  try {
    const customersResponse = await fetch(`https://${domain}/admin/api/2025-07/customers.json`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    });

    const customersData = await customersResponse.json();
    const customers = customersData.customers || [];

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
          shop_id: shopId,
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

    return customers.length;
  } catch (error) {
    console.error('Sync customers error:', error);
    throw error;
  }
}

// Sync orders from Shopify to database
async function syncOrders(shopId, domain, accessToken) {
  try {
    const ordersResponse = await fetch(`https://${domain}/admin/api/2025-07/orders.json`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    });

    const ordersData = await ordersResponse.json();
    const orders = ordersData.orders || [];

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
          shop_id: shopId,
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

    return orders.length;
  } catch (error) {
    console.error('Sync orders error:', error);
    throw error;
  }
}

// Get shop info from database
router.get('/info/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    res.json({
      shop: {
        name: shop.shopName,
        domain: shop.shopDomain,
        email: shop.email
      },
      connected: true
    });
  } catch (error) {
    console.error('Shop info error:', error);
    res.status(500).json({ error: 'Failed to fetch shop info' });
  }
});

// Sync products from Shopify
router.post('/sync-products/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const syncedCount = await syncProducts(shop._id, domain, shop.accessToken);

    res.json({
      success: true,
      syncedCount,
      message: `Synced ${syncedCount} products`
    });
  } catch (error) {
    console.error('Sync products error:', error);
    res.status(500).json({ error: 'Failed to sync products' });
  }
});

// Get products from database
router.get('/products/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const products = await Product.find({ shop_id: shop._id });

    res.json({
      products: products
    });
  } catch (error) {
    console.error('Products error:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Get customers from database
router.get('/customers/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const customers = await Customer.find({ shop_id: shop._id });

    res.json({
      customers: customers
    });
  } catch (error) {
    console.error('Customers error:', error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Get orders from database
router.get('/orders/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const orders = await Order.find({ shop_id: shop._id }).populate('customer_id');

    res.json({
      orders: orders
    });
  } catch (error) {
    console.error('Orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get store policies from database
router.get('/policies/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const policies = await StorePolicy.findOne({ shop_id: shop._id });

    res.json({
      policies: policies || {}
    });
  } catch (error) {
    console.error('Policies error:', error);
    res.status(500).json({ error: 'Failed to fetch policies' });
  }
});

// Generate chatbot script
router.post('/generate-script/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Create or update script (handle unique constraint)
    const scriptId = shop._id.toString();
    const scriptUrl = `http://localhost:5000/chatbot.min.js?apiKey=${scriptId}`;
    
    const chatbotScript = await ChatbotScript.findOneAndUpdate(
      { shop_id: shop._id },
      {
        shop_id: shop._id,
        script_id: scriptId,
        script_url: scriptUrl,
        color_gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        is_active: true,
        updated_at: new Date()
      },
      { upsert: true, new: true }
    );

    res.json({
      script: `<script src="${chatbotScript.script_url}" async defer></script>`,
      scriptData: chatbotScript
    });
  } catch (error) {
    console.error('Generate script error:', error);
    res.status(500).json({ error: 'Failed to generate script' });
  }
});

// Update chatbot color
router.put('/update-chatbot/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const { color_gradient } = req.body;
    const shop = await Shop.findOne({ shopDomain: domain });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    await ChatbotScript.findOneAndUpdate(
      { shop_id: shop._id },
      { color_gradient, updated_at: new Date() }
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Update chatbot error:', error);
    res.status(500).json({ error: 'Failed to update chatbot' });
  }
});

// Disconnect shop
router.delete('/disconnect/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    await Shop.findOneAndDelete({ shopDomain: domain });
    res.json({ success: true });
  } catch (error) {
    console.error('Disconnect error:', error);
    res.status(500).json({ error: 'Failed to disconnect shop' });
  }
});

export default router;