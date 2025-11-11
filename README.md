# Aladdyn - AI-Powered E-commerce Chatbot

An intelligent chatbot system for Shopify stores with MCP (Model Context Protocol) integration, cart management, and Stripe payment processing.

## Features

- 🤖 AI-powered customer support chatbot
- 🛒 Smart cart management with inventory validation
- 💳 Stripe payment integration with webhook support
- 🏪 Multi-store support for Shopify integration
- 📊 Real-time product catalog and order management
- 🎨 Customizable chatbot appearance
- 🔐 Customer verification and session management

## Tech Stack

- **Backend**: Node.js, Express.js, MongoDB
- **Frontend**: React.js, Vite
- **AI**: OpenAI GPT-4o Mini
- **Payment**: Stripe
- **Database**: MongoDB with Mongoose
- **Authentication**: Shopify OAuth

## Quick Start

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up environment variables
4. Run the development server: `npm start`
5. Configure Shopify app and Stripe webhooks

## Project Structure

- `/genies/backend` - Express.js API server
- `/genies/frontend` - React.js frontend
- `/shopify-frontend-main` - Shopify app interface

## API Endpoints

- `/api/mcp/chat` - Main chatbot interaction
- `/api/mcp/stripe-webhook` - Stripe payment webhooks
- `/api/auth` - Shopify OAuth authentication
- `/api/shop` - Store management

Built with ❤️ for modern e-commerce experiences.