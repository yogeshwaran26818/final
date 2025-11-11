import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Copy, Palette } from 'lucide-react';

const Script = () => {
  const [searchParams] = useSearchParams();
  const [script, setScript] = useState('');
  const [selectedGradient, setSelectedGradient] = useState('#667eea');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [currentHue, setCurrentHue] = useState(240);
  const [currentSaturation, setCurrentSaturation] = useState(60);
  const [currentValue, setCurrentValue] = useState(92);
  const [isDragging, setIsDragging] = useState({ color: false, hue: false });
  
  const colorAreaRef = useRef(null);
  const hueSliderRef = useRef(null);
  const shopDomain = searchParams.get('shop');

  // Color conversion utilities
  const hsvToHex = (h, s, v) => {
    s /= 100;
    v /= 100;
    
    const c = v * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = v - c;
    
    let r, g, b;
    
    if (h >= 0 && h < 60) {
      r = c; g = x; b = 0;
    } else if (h >= 60 && h < 120) {
      r = x; g = c; b = 0;
    } else if (h >= 120 && h < 180) {
      r = 0; g = c; b = x;
    } else if (h >= 180 && h < 240) {
      r = 0; g = x; b = c;
    } else if (h >= 240 && h < 300) {
      r = x; g = 0; b = c;
    } else {
      r = c; g = 0; b = x;
    }
    
    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);
    
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  };

  const hexToHsv = (hex) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    
    let h = 0;
    if (diff !== 0) {
      if (max === r) {
        h = ((g - b) / diff) % 6;
      } else if (max === g) {
        h = (b - r) / diff + 2;
      } else {
        h = (r - g) / diff + 4;
      }
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
    
    const s = max === 0 ? 0 : Math.round((diff / max) * 100);
    const v = Math.round(max * 100);
    
    return { h, s, v };
  };

  const isValidHex = (hex) => /^#[0-9A-F]{6}$/i.test(hex);

  // Handle color area interactions
  const handleColorMove = (e) => {
    if (!colorAreaRef.current) return;
    
    const rect = colorAreaRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    
    setCurrentSaturation((x / rect.width) * 100);
    setCurrentValue(((rect.height - y) / rect.height) * 100);
  };

  // Handle hue slider interactions
  const handleHueMove = (e) => {
    if (!hueSliderRef.current) return;
    
    const rect = hueSliderRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    
    setCurrentHue((x / rect.width) * 360);
  };

  // Mouse event handlers
  const handleMouseMove = (e) => {
    if (isDragging.color) handleColorMove(e);
    if (isDragging.hue) handleHueMove(e);
  };

  const handleMouseUp = () => {
    setIsDragging({ color: false, hue: false });
  };

  useEffect(() => {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // Update color when HSV values change
  useEffect(() => {
    const newHex = hsvToHex(currentHue, currentSaturation, currentValue);
    setSelectedGradient(newHex);
  }, [currentHue, currentSaturation, currentValue]);

  // Handle hex input change
  const handleHexChange = (e) => {
    const hex = e.target.value;
    setSelectedGradient(hex);
    
    if (isValidHex(hex)) {
      const hsv = hexToHsv(hex);
      setCurrentHue(hsv.h);
      setCurrentSaturation(hsv.s);
      setCurrentValue(hsv.v);
    }
  };

  useEffect(() => {
    if (shopDomain) {
      generateScript();
    }
  }, [shopDomain]);

  const generateScript = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/shop/generate-script/${shopDomain}`, {
        method: 'POST'
      });
      const data = await response.json();
      
      if (data.script) {
        setScript(data.script);
        if (data.scriptData?.color_gradient) {
          setSelectedGradient(data.scriptData.color_gradient);
        }
      }
    } catch (error) {
      console.error('Error generating script:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateChatbotColor = async () => {
    try {
      await fetch(`${import.meta.env.VITE_API_URL}/api/shop/update-chatbot/${shopDomain}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ color_gradient: selectedGradient })
      });
      alert('Chatbot color updated successfully!');
    } catch (error) {
      console.error('Error updating color:', error);
      alert('Failed to update chatbot color');
    }
  };

  const copyScript = () => {
    navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p>Generating your Genie script...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex items-center justify-between mb-8">
          <div className="text-center flex-1">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Your Genie Script</h1>
            <p className="text-gray-600">Customize your chatbot and get the installation script</p>
          </div>
          <Button 
            onClick={() => window.location.href = `/dashboard?connected=true&shop=${shopDomain}`}
            variant="outline"
            className="ml-4"
          >
            Back to Dashboard
          </Button>
        </div>

        {/* Customize Genie */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Palette className="h-5 w-5 mr-2" />
              Customize Your Genie
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-4">
                    Choose Chatbot Color
                  </label>
                  
                  {/* Color Picker Area */}
                  <div className="flex flex-col items-center space-y-4 mb-6">
                    {/* Main Color Area */}
                    <div
                      ref={colorAreaRef}
                      className="relative w-48 h-48 rounded-lg cursor-crosshair shadow-lg"
                      style={{
                        background: `
                          linear-gradient(to right, #fff, transparent),
                          linear-gradient(to top, #000, transparent),
                          ${hsvToHex(currentHue, 100, 100)}
                        `
                      }}
                      onMouseDown={(e) => {
                        setIsDragging({ ...isDragging, color: true });
                        handleColorMove(e);
                      }}
                      onClick={handleColorMove}
                    >
                      <div
                        className="absolute w-3 h-3 border-2 border-white rounded-full shadow-md pointer-events-none transform -translate-x-1/2 -translate-y-1/2"
                        style={{
                          left: `${currentSaturation}%`,
                          top: `${100 - currentValue}%`,
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.3)'
                        }}
                      />
                    </div>
                    
                    {/* Hue Slider */}
                    <div
                      ref={hueSliderRef}
                      className="relative w-48 h-5 rounded-full cursor-pointer shadow-md"
                      style={{
                        background: 'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)'
                      }}
                      onMouseDown={(e) => {
                        setIsDragging({ ...isDragging, hue: true });
                        handleHueMove(e);
                      }}
                      onClick={handleHueMove}
                    >
                      <div
                        className="absolute w-4 h-4 border-2 border-white rounded-full shadow-md pointer-events-none transform -translate-x-1/2 -translate-y-1/2 top-1/2"
                        style={{
                          left: `${(currentHue / 360) * 100}%`,
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.3)'
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    HEX Color Code
                  </label>
                  <Input
                    value={selectedGradient}
                    onChange={handleHexChange}
                    placeholder="#667eea"
                    className="font-mono text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-4">
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: selectedGradient }}
                >
                  <svg width="24" height="24" fill="white" viewBox="0 0 24 24">
                    <path d="M20 2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4l4 4 4-4h4c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
                  </svg>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Preview of your chatbot button</p>
                </div>
              </div>

              <Button 
                onClick={updateChatbotColor}
                className="w-full"
                style={{ background: selectedGradient }}
              >
                Use This Color
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Script Display */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Installation Script</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <pre className="bg-gray-900 text-green-400 p-4 rounded-lg overflow-x-auto text-sm">
                <code>{script}</code>
              </pre>
              <Button
                onClick={copyScript}
                className="absolute top-2 right-2"
                size="sm"
                variant="outline"
              >
                <Copy className="h-4 w-4 mr-2" />
                {copied ? 'Copied!' : 'Copy'}
              </Button>
            </div>
            <p className="text-sm text-gray-600 mt-4">
              Add this script to your website's HTML, preferably before the closing &lt;/body&gt; tag.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Script;