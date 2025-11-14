import express from 'express';
import OpenAI from 'openai';
import Product from '../models/Product.js';
import Customer from '../models/Customer.js';

const router = express.Router();

// WhatsApp webhook verification
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// WhatsApp webhook for incoming messages
router.post('/webhook', async (req, res) => {
  try {
    const body = req.body;

    if (body.object === 'whatsapp_business_account') {
      body.entry?.forEach(async (entry) => {
        const changes = entry.changes?.[0];
        if (changes?.field === 'messages') {
          const message = changes.value?.messages?.[0];
          if (message) {
            await handleWhatsAppMessage(message, changes.value);
          }
        }
      });
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('WhatsApp webhook error:', error);
    res.status(500).send('Error');
  }
});

// Handle incoming WhatsApp messages
async function handleWhatsAppMessage(message, value) {
  const from = message.from;
  const messageText = message.text?.body;
  const phoneNumberId = value.metadata?.phone_number_id;

  if (!messageText) return;

  try {
    // Use existing MCP chat logic
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    
    // Determine tool to use
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a WhatsApp business assistant. Analyze the message and respond appropriately.
          
Available tools:
- search_products: Use when user asks about products
- get_products: Use when user wants to see catalog
- general_chat: Use for greetings and general questions

Respond with JSON: {"tool": "tool_name", "response": "response_text"}`
        },
        {
          role: "user",
          content: messageText
        }
      ],
      temperature: 0.3
    });

    const aiResponse = JSON.parse(completion.choices[0].message.content);
    let responseText = aiResponse.response;

    // Execute tools if needed
    if (aiResponse.tool === 'search_products') {
      const products = await Product.find({
        $or: [
          { product_name: { $regex: messageText, $options: 'i' } },
          { product_description: { $regex: messageText, $options: 'i' } }
        ]
      }).limit(3);

      if (products.length > 0) {
        responseText = `Found ${products.length} products:\n\n`;
        products.forEach((p, i) => {
          responseText += `${i + 1}. ${p.product_name}\nPrice: $${p.variants?.[0]?.price || 'N/A'}\n\n`;
        });
      }
    }

    // Send response back to WhatsApp
    await sendWhatsAppMessage(phoneNumberId, from, responseText);

  } catch (error) {
    console.error('Error processing WhatsApp message:', error);
    await sendWhatsAppMessage(phoneNumberId, from, 'Sorry, I encountered an error. Please try again.');
  }
}

// Send message to WhatsApp
async function sendWhatsAppMessage(phoneNumberId, to, message) {
  try {
    const response = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: to,
        text: { body: message }
      })
    });

    if (!response.ok) {
      throw new Error(`WhatsApp API error: ${response.status}`);
    }
  } catch (error) {
    console.error('Error sending WhatsApp message:', error);
  }
}

export default router;