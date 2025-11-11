import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { ShoppingBag, ArrowRight } from 'lucide-react';

const Connect = () => {
  const [storeDomain, setStoreDomain] = useState('');
  const [loading, setLoading] = useState(false);

  const handleConnect = async () => {
    if (!storeDomain.trim()) {
      alert('Please enter your store domain');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/oauth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ shop: storeDomain }),
      });

      const data = await response.json();
      
      if (data.oauthUrl) {
        window.location.href = data.oauthUrl;
      } else {
        alert('Failed to generate OAuth URL');
      }
    } catch (error) {
      console.error('Connection error:', error);
      alert('Failed to connect to Shopify');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <div className="w-12 h-12 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <ShoppingBag className="h-6 w-6 text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Aladdyn</h1>
          <p className="text-gray-600">Connect your Shopify store</p>
        </div>

        <Card className="shadow-xl border-0">
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Connect to Shopify</CardTitle>
            <CardDescription>
              Securely connect your Shopify store to view products, pricing, and analytics
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">
                Enter Store Domain
              </label>
              <p className="text-xs text-gray-500">
                Enter your Shopify store domain to continue
              </p>
              <div className="relative">
                <Input
                  type="text"
                  placeholder="your-store"
                  value={storeDomain}
                  onChange={(e) => setStoreDomain(e.target.value)}
                  className="pr-32"
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-sm text-gray-500">
                  .myshopify.com
                </div>
              </div>
            </div>

            <Button 
              onClick={handleConnect}
              disabled={loading || !storeDomain.trim()}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
            >
              {loading ? (
                'Connecting...'
              ) : (
                <>
                  Connect to Shopify
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>

            <div className="text-center">
              <p className="text-xs text-gray-500">
                By connecting, you agree to our terms of service and privacy policy
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Connect;