import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { ShoppingBag, Package, ShoppingCart, Mail, ExternalLink, LogOut } from 'lucide-react';

const Dashboard = () => {
  const [searchParams] = useSearchParams();
  const [shopInfo, setShopInfo] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const shopDomain = searchParams.get('shop');

  useEffect(() => {
    if (shopDomain) {
      fetchShopData();
    }
  }, [shopDomain]);

  const fetchShopData = async () => {
    try {
      setLoading(true);
      
      // Fetch shop info
      const shopResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/info/${shopDomain}`);
      const shopData = await shopResponse.json();
      setShopInfo(shopData.shop);

      // Fetch products
      const productsResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/products/${shopDomain}`);
      const productsData = await productsResponse.json();
      setProducts(productsData.products);

      // Fetch orders
      const ordersResponse = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/orders/${shopDomain}`);
      const ordersData = await ordersResponse.json();
      setOrders(ordersData.orders);

    } catch (error) {
      console.error('Error fetching shop data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    window.location.href = '/';
  };



  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!shopInfo) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">Failed to load shop information</p>
          <Button onClick={() => window.location.href = '/'}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center">
                <ShoppingBag className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Aladdyn</h1>
                <p className="text-sm text-gray-600">Connected to: {shopInfo.name}</p>
              </div>
            </div>
            <Button 
              variant="outline" 
              onClick={handleDisconnect}
              className="text-red-600 border-red-200 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Disconnect
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Store Information */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Store Information</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-6">
              <div>
                <label className="text-sm font-medium text-gray-500">Store Name</label>
                <p className="text-lg font-semibold">{shopInfo.name}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Domain</label>
                <p className="text-lg font-semibold">{shopInfo.domain}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Email</label>
                <div className="flex items-center space-x-2">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <a 
                    href={`mailto:${shopInfo.email}`}
                    className="text-lg font-semibold text-blue-600 hover:underline"
                  >
                    {shopInfo.email}
                  </a>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Products */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center">
              <Package className="h-5 w-5 mr-2" />
              Products ({products.reduce((total, product) => total + (product.variants?.length || 0), 0)} variants)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No products found</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Inventory</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Vendor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.slice(0, 10).map((product) => (
                    product.variants?.map((variant, index) => (
                      <TableRow key={`${product._id}-${variant.variant_id}`}>
                        <TableCell>
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 bg-gray-200 rounded-lg flex items-center justify-center overflow-hidden">
                              {product.product_images?.[0] ? (
                                <img 
                                  src={product.product_images[0]} 
                                  alt={product.product_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Package className="h-5 w-5 text-gray-400" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium">
                                {product.product_name}
                                {variant.title !== 'Default Title' && (
                                  <span className="text-sm text-gray-500 ml-1">- {variant.title}</span>
                                )}
                              </p>
                              <p className="text-sm text-gray-500">{variant.sku}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            product.status === 'active' 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {product.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          {variant.inventory_level || 0}
                        </TableCell>
                        <TableCell>
                          ${variant.price || '0.00'}
                        </TableCell>
                        <TableCell>{variant.sku || '-'}</TableCell>
                      </TableRow>
                    )) || (
                      <TableRow key={product._id}>
                        <TableCell colSpan={5} className="text-center text-gray-500">
                          No variants available
                        </TableCell>
                      </TableRow>
                    )
                  )).flat()}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Orders */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center">
              <ShoppingCart className="h-5 w-5 mr-2" />
              Orders ({orders.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No orders found</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.slice(0, 10).map((order) => (
                    <TableRow key={order.order_id}>
                      <TableCell className="font-medium">#{order.order_id}</TableCell>
                      <TableCell>
                        {order.customer_name || 'Guest'}
                      </TableCell>
                      <TableCell>
                        {new Date(order.date).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          order.payment_status === 'paid' 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {order.payment_status}
                        </span>
                      </TableCell>
                      <TableCell>${order.total}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Create Genie Button */}
        <Card>
          <CardContent className="p-6 text-center">
            <h3 className="text-lg font-semibold mb-2">Ready to add AI chat to your store?</h3>
            <p className="text-gray-600 mb-4">Create your personalized Genie chatbot to help customers instantly</p>
            <Button 
              onClick={() => window.location.href = `/script?shop=${shopDomain}`}
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            >
              Create Your Genie
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;