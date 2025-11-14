import express from 'express';
import ChatbotScript from '../../models/ChatbotScript.js';
import StorePolicy from '../../models/StorePolicy.js';

const router = express.Router();

// Add CORS headers for chatbot requests
router.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

// Get chatbot config
router.get('/config/:apiKey', async (req, res) => {
  try {
    const { apiKey } = req.params;
    console.log('Config request for apiKey:', apiKey);
    
    const chatbot = await ChatbotScript.findOne({ script_id: apiKey });
    
    if (!chatbot) {
      console.log('Chatbot not found for apiKey:', apiKey);
      return res.status(404).json({ error: 'Chatbot not found' });
    }

    console.log('Found chatbot config');
    res.json({
      color_gradient: chatbot.color_gradient,
      is_active: chatbot.is_active
    });
  } catch (error) {
    console.error('Config error:', error);
    res.status(500).json({ error: 'Failed to get config' });
  }
});

// Debug route to check chatbot existence
router.get('/debug/:apiKey', async (req, res) => {
  try {
    const { apiKey } = req.params;
    const chatbot = await ChatbotScript.findOne({ script_id: apiKey });
    const policies = chatbot ? await StorePolicy.findOne({ shop_id: chatbot.shop_id }) : null;
    
    res.json({
      apiKey,
      chatbotExists: !!chatbot,
      chatbot: chatbot || null,
      policiesExist: !!policies,
      policies: policies || null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Handle FAQ questions
router.get('/faq/:apiKey/:question', async (req, res) => {
  try {
    const { apiKey, question } = req.params;
    
    console.log('FAQ request for apiKey:', apiKey, 'question:', question);
    
    // Find chatbot by script_id (which is the shop_id)
    const chatbot = await ChatbotScript.findOne({ script_id: apiKey });
    if (!chatbot) {
      console.log('Chatbot not found for apiKey:', apiKey);
      return res.json({ answer: 'Chatbot configuration not found.' });
    }

    console.log('Found chatbot for shop_id:', chatbot.shop_id);

    // Find store policies using the shop_id from chatbot
    const policies = await StorePolicy.findOne({ shop_id: chatbot.shop_id });
    if (!policies) {
      console.log('No policies found for shop_id:', chatbot.shop_id);
      return res.json({ answer: 'Store policy information is not available yet. Please contact our support team.' });
    }

    console.log('Found policies for shop');

    let policyContent = '';
    
    switch (question) {
      case 'return-policy':
        policyContent = policies.return_refund_policy?.content || 'Return policy not configured.';
        break;
      case 'contact':
        policyContent = policies.contact_information?.content || 'Contact information not configured.';
        break;
      case 'cancellation':
        policyContent = policies.purchase_options_cancellation_policy?.content || 'Cancellation policy not configured.';
        break;
      case 'shipping':
        policyContent = policies.shipping_policy?.content || 
          (policies.free_return_shipping ? 'We offer free return shipping.' : 'Return shipping charges may apply.');
        break;
      case 'privacy':
        policyContent = policies.privacy_policy?.content || 'Privacy policy not configured.';
        break;
      default:
        policyContent = 'Sorry, I don\'t have information about that topic.';
    }

    console.log('Policy content found:', policyContent.substring(0, 100) + '...');

    // Use OpenAI to format the answer
    if (process.env.OPENAI_API_KEY && policyContent !== 'Sorry, I don\'t have information about that topic.') {
      try {
        const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{
              role: 'system',
              content: 'You are a helpful customer service assistant. Provide comprehensive, detailed, and complete answers to customer questions. Include all relevant information from the policy. Do not ask if they need more help or suggest contacting support. Give a complete, self-contained answer.'
            }, {
              role: 'user',
              content: `Based on this policy information, provide a complete and detailed answer to the customer's question: ${policyContent}`
            }],
            max_tokens: 400,
            temperature: 0.3
          })
        });

        if (openaiResponse.ok) {
          const openaiData = await openaiResponse.json();
          const formattedAnswer = openaiData.choices?.[0]?.message?.content;
          
          if (formattedAnswer) {
            console.log('OpenAI formatted answer successfully');
            const responseWithHelp = `${formattedAnswer}\n\n---\n\n**Need further help?**\n\n• What is your shipping policy?\n• How can I contact customer support?\n• What is your privacy policy?\n• What are your cancellation terms?\n\nJust ask me any of these questions!`;
            return res.json({ answer: responseWithHelp });
          }
        } else {
          console.log('OpenAI API error:', openaiResponse.status);
        }
      } catch (openaiError) {
        console.error('OpenAI error:', openaiError);
      }
    }

    // Fallback to original content if OpenAI fails
    const responseWithHelp = `${policyContent}\n\n---\n\n**Need further help?**\n\n• What is your shipping policy?\n• How can I contact customer support?\n• What is your privacy policy?\n• What are your cancellation terms?\n\nJust ask me any of these questions!`;
    res.json({ answer: responseWithHelp });
  } catch (error) {
    console.error('FAQ error:', error);
    res.json({ answer: 'Sorry, I\'m unable to answer that question right now. Please try again later.' });
  }
});

// Handle chat messages
router.post('/chat/:apiKey', async (req, res) => {
  try {
    const { apiKey } = req.params;
    const { message } = req.body;
    
    console.log('Chat request for apiKey:', apiKey, 'message:', message);
    
    // Find chatbot and policies
    const chatbot = await ChatbotScript.findOne({ script_id: apiKey });
    if (!chatbot) {
      return res.json({ answer: 'Sorry, I\'m not available right now.' });
    }

    const policies = await StorePolicy.findOne({ shop_id: chatbot.shop_id });
    if (!policies) {
      return res.json({ answer: 'I don\'t have access to store policy information right now. Please contact our support team for assistance.' });
    }
    
    // Keyword matching to determine relevant policy
    const messageLower = message.toLowerCase();
    let relevantPolicy = '';
    let policyType = '';
    
    if (messageLower.includes('return') || messageLower.includes('refund') || messageLower.includes('exchange')) {
      relevantPolicy = policies.return_refund_policy?.content || '';
      policyType = 'return policy';
    } else if (messageLower.includes('shipping') || messageLower.includes('delivery') || messageLower.includes('ship')) {
      relevantPolicy = policies.shipping_policy?.content || '';
      policyType = 'shipping policy';
    } else if (messageLower.includes('privacy') || messageLower.includes('personal') || messageLower.includes('data') || messageLower.includes('information')) {
      relevantPolicy = policies.privacy_policy?.content || '';
      policyType = 'privacy policy';
    } else if (messageLower.includes('contact') || messageLower.includes('support') || messageLower.includes('help') || messageLower.includes('reach')) {
      relevantPolicy = policies.contact_information?.content || '';
      policyType = 'contact information';
    } else if (messageLower.includes('cancel') || messageLower.includes('subscription') || messageLower.includes('purchase')) {
      relevantPolicy = policies.purchase_options_cancellation_policy?.content || '';
      policyType = 'cancellation policy';
    } else {
      // General query - use all policies as context
      relevantPolicy = `Return Policy: ${policies.return_refund_policy?.content || 'Not available'}\n\nShipping Policy: ${policies.shipping_policy?.content || 'Not available'}\n\nPrivacy Policy: ${policies.privacy_policy?.content || 'Not available'}\n\nContact Info: ${policies.contact_information?.content || 'Not available'}`;
      policyType = 'store policies';
    }

    // Use OpenAI to answer the question
    if (process.env.OPENAI_API_KEY && relevantPolicy) {
      try {
        const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{
              role: 'system',
              content: `You are a helpful customer service chatbot. Answer the customer's question based on the ${policyType} provided. Keep responses short (under 80 words), friendly, and directly answer their question. If the policy doesn't contain the specific information they're asking for, let them know politely.`
            }, {
              role: 'user',
              content: `Customer question: "${message}"\n\nRelevant ${policyType}: ${relevantPolicy}`
            }],
            max_tokens: 150,
            temperature: 0.5
          })
        });

        if (openaiResponse.ok) {
          const openaiData = await openaiResponse.json();
          const answer = openaiData.choices?.[0]?.message?.content;
          
          if (answer) {
            console.log('OpenAI chat response successful');
            return res.json({ answer });
          }
        } else {
          console.log('OpenAI API error:', openaiResponse.status, await openaiResponse.text());
        }
      } catch (openaiError) {
        console.error('OpenAI chat error:', openaiError);
      }
    }

    // Fallback response
    res.json({ answer: 'Thanks for your question! For detailed information, please contact our support team or check our store policies.' });
  } catch (error) {
    console.error('Chat error:', error);
    res.json({ answer: 'Sorry, I\'m having trouble right now. Please try again later.' });
  }
});

export default router;