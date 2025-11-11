# Aladdyn - Shopify Integration App

A complete Shopify integration application with OAuth authentication, store management, and product/order display.

## Project Structure

```
genies/
├── backend/          # Node.js Express backend
└── frontend/         # React frontend with Vite
```

## Features

- **Shopify OAuth Integration**: Secure store connection
- **Store Management**: View store information and disconnect
- **Product Display**: List all products with images, status, inventory, and pricing
- **Order Management**: Display orders with customer information and status
- **Responsive UI**: Modern design with Tailwind CSS

## Setup Instructions

### Backend Setup

1. Navigate to backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Environment variables are already configured in `.env`

4. Start the backend server:
   ```bash
   npm run dev
   ```

Backend will run on `http://localhost:5000`

### Frontend Setup

1. Navigate to frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

Frontend will run on `http://localhost:3000`

## Usage

1. Open `http://localhost:3000` in your browser
2. Enter your Shopify store domain (without .myshopify.com)
3. Click "Connect to Shopify"
4. Complete OAuth authorization in Shopify
5. View your connected store dashboard with products and orders

## Shopify App Configuration

The app is configured with these settings:
- **App Name**: aladdyn
- **Redirect URLs**: `http://localhost:5000/api/auth`
- **Scopes**: `read_customers,read_inventory,read_orders,read_products,write_script_tags`
- **App URL**: `http://localhost:3000`

## Database

Uses MongoDB to store shop information including:
- Shop name and domain
- Access tokens
- Store email
- Connection timestamps