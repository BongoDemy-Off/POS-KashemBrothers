import React, { useState, useEffect, useRef } from 'react';
import { collection, query, getDocs, addDoc, doc, updateDoc, increment } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { useLanguage } from '../context/LanguageContext';
import { Search, Plus, Minus, Trash2, UserPlus, CreditCard, FileText, ShoppingCart, Keyboard, X, PackageOpen, PauseCircle, PlayCircle, Camera, Upload, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const getInitialsColor = (name: string) => {
  const colors = ['bg-red-100 text-red-600', 'bg-blue-100 text-blue-600', 'bg-green-100 text-green-600', 'bg-yellow-100 text-yellow-600', 'bg-purple-100 text-purple-600', 'bg-pink-100 text-pink-600', 'bg-indigo-100 text-indigo-600'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

export default function POS() {
  const { t, currentLang } = useLanguage();
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [saleType, setSaleType] = useState<'retail' | 'wholesale'>('retail');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paidAmount, setPaidAmount] = useState<number | ''>('');
  const [discount, setDiscount] = useState<number | ''>(0);
  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [taxRate, setTaxRate] = useState<number | ''>(0);
  const [sellFrom, setSellFrom] = useState<'stockShop' | 'stockGodown1' | 'stockGodown2'>('stockShop');
  
  const [loading, setLoading] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [lastSale, setLastSale] = useState<any>(null);

  // Held Sales State
  const [heldSales, setHeldSales] = useState<any[]>([]);
  const [showHeldSalesModal, setShowHeldSalesModal] = useState(false);

  // New Customer Modal State
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', address: '' });
  const [addingCustomer, setAddingCustomer] = useState(false);

  // Scanner Modal State
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerLoading, setScannerLoading] = useState(false);
  const [scannedItems, setScannedItems] = useState<any[]>([]);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchData = async () => {
      const pSnap = await getDocs(collection(db, 'products'));
      setProducts(pSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      
      const cSnap = await getDocs(collection(db, 'customers'));
      setCustomers(cSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    };
    fetchData();
  }, []);

  const categories = ['All', ...Array.from(new Set(products.map(p => p.category || 'Uncategorized')))];

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.category?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || (p.category || 'Uncategorized') === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredProducts.length === 1) {
        addToCart(filteredProducts[0]);
        setSearchQuery('');
      } else if (filteredProducts.length > 1) {
        const exactMatch = filteredProducts.find(p => p.name.toLowerCase() === searchQuery.toLowerCase());
        if (exactMatch) {
          addToCart(exactMatch);
          setSearchQuery('');
        }
      }
    }
  };

  const addToCart = (product: any) => {
    const existing = cart.find(item => item.id === product.id);
    const price = saleType === 'wholesale' ? product.wholesalePrice : product.retailPrice;
    
    if (existing) {
      setCart(cart.map(item => 
        item.id === product.id 
          ? { ...item, qty: item.qty + 1, total: (item.qty + 1) * price }
          : item
      ));
    } else {
      setCart([...cart, { ...product, qty: 1, price, total: price }]);
    }
  };

  const updateQty = (id: string, delta: number) => {
    setCart(cart.map(item => {
      if (item.id === id) {
        const newQty = Math.max(1, item.qty + delta);
        return { ...item, qty: newQty, total: newQty * item.price };
      }
      return item;
    }));
  };

  const removeFromCart = (id: string) => {
    setCart(cart.filter(item => item.id !== id));
  };

  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const discountValue = Number(discount) || 0;
  const discountAmount = discountType === 'percentage' ? subtotal * (discountValue / 100) : discountValue;
  const subtotalAfterDiscount = subtotal - discountAmount;
  const taxAmount = subtotalAfterDiscount * ((Number(taxRate) || 0) / 100);
  const total = subtotalAfterDiscount + taxAmount;
  const due = total - (Number(paidAmount) || 0);

  const handleHoldSale = () => {
    if (cart.length === 0) return;
    const newHeldSale = {
      id: Date.now().toString(),
      cart: [...cart],
      customerId: selectedCustomer?.id || null,
      customerName: selectedCustomer?.name || t('walkin_customer'),
      saleType,
      timestamp: new Date().toISOString()
    };
    setHeldSales([...heldSales, newHeldSale]);
    
    // Reset current cart
    setCart([]);
    setSelectedCustomer(null);
    setPaidAmount('');
    setDiscount(0);
    setTaxRate(0);
  };

  const handleResumeSale = (heldSale: any) => {
    setCart(heldSale.cart);
    setSaleType(heldSale.saleType);
    if (heldSale.customerId) {
      setSelectedCustomer(customers.find(c => c.id === heldSale.customerId) || null);
    } else {
      setSelectedCustomer(null);
    }
    setHeldSales(heldSales.filter(s => s.id !== heldSale.id));
    setShowHeldSalesModal(false);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (due > 0 && !selectedCustomer) {
      alert("Please select a registered customer for due sales.");
      return;
    }

    setLoading(true);
    try {
      const saleData = {
        customerId: selectedCustomer?.id || 'walk-in',
        customerName: selectedCustomer?.name || t('walkin_customer'),
        type: saleType,
        sellFrom,
        items: cart.map(item => ({
          productId: item.id,
          name: item.name,
          qty: item.qty,
          price: item.price,
          total: item.total
        })),
        subtotal,
        discount: discountAmount,
        taxRate: Number(taxRate) || 0,
        taxAmount,
        total,
        paid: Number(paidAmount) || 0,
        due,
        paymentMethod,
        date: new Date().toISOString(),
        status: 'completed',
        createdBy: auth.currentUser?.uid
      };

      const docRef = await addDoc(collection(db, 'sales'), saleData);

      // Update inventory (deduct from selected stock)
      for (const item of cart) {
        await updateDoc(doc(db, 'products', item.id), {
          [sellFrom]: increment(-item.qty)
        });
      }

      // Update customer due if applicable
      if (due > 0 && selectedCustomer) {
        await updateDoc(doc(db, 'customers', selectedCustomer.id), {
          totalDue: increment(due)
        });
      }

      setLastSale({ id: docRef.id, ...saleData });
      setShowInvoice(true);
      
      // Reset
      setCart([]);
      setSelectedCustomer(null);
      setPaidAmount('');
      setDiscount(0);
      setTaxRate(0);
      
    } catch (error) {
      console.error("Checkout error:", error);
      alert("Error processing sale");
    } finally {
      setLoading(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomer.name || !newCustomer.phone) return;
    setAddingCustomer(true);
    try {
      const docRef = await addDoc(collection(db, 'customers'), {
        ...newCustomer,
        totalDue: 0,
        createdAt: new Date().toISOString()
      });
      const newCustObj = { id: docRef.id, ...newCustomer, totalDue: 0 };
      setCustomers([...customers, newCustObj]);
      setSelectedCustomer(newCustObj);
      setShowNewCustomerModal(false);
      setNewCustomer({ name: '', phone: '', address: '' });
    } catch (error) {
      console.error("Error adding customer:", error);
      alert("Failed to add customer");
    } finally {
      setAddingCustomer(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScannerLoading(true);
    setScannerError(null);
    setScannedItems([]);

    try {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: (import.meta as any).env.VITE_GEMINI_API_KEY });

      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = async () => {
        const base64Data = (reader.result as string).split(',')[1];
        
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: {
              parts: [
                {
                  inlineData: {
                    data: base64Data,
                    mimeType: file.type,
                  }
                },
                {
                  text: 'You are a receipt/bill analyzer for a tailoring supplies shop in Bangladesh called M/S Kashem Brothers. Analyze this receipt or handwritten bill image and extract the items. Return ONLY a valid JSON array with no markdown, no explanation. Format: [{"name": "product name", "qty": 1, "price": 0}]. If you cannot read an item clearly, make your best guess. Prices should be numbers only.'
                }
              ]
            }
          });

          const jsonStr = response.text?.trim().replace(/```json/g, '').replace(/```/g, '') || '[]';
          const items = JSON.parse(jsonStr);
          
          if (Array.isArray(items) && items.length > 0) {
            setScannedItems(items);
          } else {
            setScannerError("Could not read the receipt. Please try again or add items manually.");
          }
        } catch (err) {
          console.error("Gemini API Error:", err);
          setScannerError("Could not read the receipt. Please try again or add items manually.");
        } finally {
          setScannerLoading(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
          if (cameraInputRef.current) cameraInputRef.current.value = '';
        }
      };
    } catch (err) {
      console.error("Error setting up Gemini:", err);
      setScannerError("Could not read the receipt. Please try again or add items manually.");
      setScannerLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const confirmScannedItems = () => {
    const newCartItems = scannedItems.map(item => ({
      id: `scanned-${Date.now()}-${Math.random()}`,
      name: item.name || 'Unknown Item',
      qty: Number(item.qty) || 1,
      price: Number(item.price) || 0,
      total: (Number(item.qty) || 1) * (Number(item.price) || 0),
      isScanned: true
    }));
    
    setCart([...cart, ...newCartItems]);
    setShowScannerModal(false);
    setScannedItems([]);
  };

  const handleCheckoutRef = useRef(handleCheckout);
  useEffect(() => {
    handleCheckoutRef.current = handleCheckout;
  }, [handleCheckout]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleCheckoutRef.current();
      } else if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (showInvoice) {
          setShowInvoice(false);
        } else {
          setCart([]);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showInvoice]);

  const handleDownloadPDF = () => {
    if (!lastSale) return;
    const doc = new jsPDF({
      unit: 'mm',
      format: [80, 200] // Thermal receipt format
    });

    // Header
    doc.setFontSize(12);
    doc.text("M/S Kashem Brothers", 40, 10, { align: 'center' });
    doc.setFontSize(8);
    doc.text("Fancy Market, Jessore", 40, 14, { align: 'center' });
    doc.text("Tel: +880 1920-556106", 40, 18, { align: 'center' });
    
    doc.line(5, 20, 75, 20);
    doc.text(`INVOICE: #${lastSale.id.slice(-6).toUpperCase()}`, 40, 24, { align: 'center' });
    doc.text(new Date(lastSale.date).toLocaleString(), 40, 28, { align: 'center' });
    doc.line(5, 30, 75, 30);

    doc.text(`${t('customer')}: ${lastSale.customerName}`, 5, 36);
    doc.text(`${t('type')}: ${lastSale.type === 'retail' ? t('retail') : t('wholesale')}`, 5, 40);

    // Table
    const tableData = lastSale.items.map((item: any) => [
      item.name,
      item.qty,
      item.total
    ]);

    autoTable(doc, {
      startY: 45,
      head: [[t('item'), t('qty'), t('total')]],
      body: tableData,
      theme: 'plain',
      styles: { fontSize: 7, cellPadding: 1 },
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 10, halign: 'center' },
        2: { cellWidth: 15, halign: 'right' }
      },
      headStyles: { fontStyle: 'bold' }
    });

    let finalY = (doc as any).lastAutoTable.finalY + 5;

    doc.text(`${t('subtotal')}: ${lastSale.subtotal}`, 45, finalY);
    finalY += 4;
    if (lastSale.discount > 0) {
      doc.text(`${t('discount')}: -${lastSale.discount}`, 45, finalY);
      finalY += 4;
    }
    if (lastSale.taxAmount > 0) {
      doc.text(`${t('tax')} (${lastSale.taxRate}%): ${lastSale.taxAmount.toFixed(2)}`, 45, finalY);
      finalY += 4;
    }
    doc.setFont(undefined, 'bold');
    doc.text(`${t('total').toUpperCase()}: ${lastSale.total.toFixed(2)}`, 45, finalY);
    doc.setFont(undefined, 'normal');
    finalY += 6;
    doc.text(`${t('paid')}: ${lastSale.paid}`, 45, finalY);
    finalY += 4;
    if (lastSale.due > 0) {
      doc.setFont(undefined, 'bold');
      doc.text(`${t('due').toUpperCase()}: ${lastSale.due.toFixed(2)}`, 45, finalY);
      doc.setFont(undefined, 'normal');
      finalY += 4;
    }

    finalY += 10;
    doc.text(t('thank_you'), 40, finalY, { align: 'center' });
    finalY += 4;
    doc.setFontSize(6);
    doc.text(t('powered_by'), 40, finalY, { align: 'center' });

    doc.save(`Invoice_${lastSale.id.slice(-6).toUpperCase()}.pdf`);
  };

  if (showInvoice && lastSale) {
    return (
      <div className="flex flex-col items-center justify-center py-8">
        {/* Thermal Receipt Preview */}
        <div className="w-[80mm] bg-white p-4 shadow-lg border border-gray-200 print:shadow-none print:border-none print:p-0 font-mono text-sm text-black">
          <div className="text-center mb-4">
            <h2 className="text-xl font-bold uppercase">M/S Kashem Brothers</h2>
            <p className="text-xs">Fancy Market, Jessore</p>
            <p className="text-xs mt-1">Tel: +880 1920-556106</p>
            <div className="border-b border-dashed border-gray-400 my-2"></div>
            <p className="text-xs font-bold">{t('invoice').toUpperCase()}</p>
            <p className="text-xs">#{lastSale.id.slice(-6).toUpperCase()}</p>
            <p className="text-xs">{new Date(lastSale.date).toLocaleString(currentLang === 'bn' ? 'bn-BD' : 'en-US')}</p>
          </div>
          
          <div className="mb-2 text-xs">
            <p>{t('customer')}: {lastSale.customerName}</p>
            <p>{t('type')}: {lastSale.type === 'retail' ? t('retail') : t('wholesale')}</p>
          </div>

          <div className="border-b border-dashed border-gray-400 mb-2"></div>

          <table className="w-full text-xs mb-2">
            <thead>
              <tr className="text-left">
                <th className="pb-1 font-normal">{t('item')}</th>
                <th className="pb-1 font-normal text-center">{t('qty')}</th>
                <th className="pb-1 font-normal text-right">{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {lastSale.items.map((item: any, idx: number) => (
                <tr key={idx}>
                  <td className="py-1 pr-2">
                    <div className="truncate w-32">{item.name}</div>
                    <div className="text-[10px] text-gray-500">@{item.price}</div>
                  </td>
                  <td className="py-1 text-center align-top">{item.qty}</td>
                  <td className="py-1 text-right align-top">{item.total}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-b border-dashed border-gray-400 mb-2"></div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>{t('subtotal')}:</span>
              <span>{lastSale.subtotal}</span>
            </div>
            {lastSale.discount > 0 && (
              <div className="flex justify-between">
                <span>{t('discount')}:</span>
                <span>-{lastSale.discount}</span>
              </div>
            )}
            {lastSale.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>{t('tax')} ({lastSale.taxRate}%):</span>
                <span>{lastSale.taxAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="border-b border-dashed border-gray-400 my-1"></div>
            <div className="flex justify-between font-bold text-sm">
              <span>{t('total').toUpperCase()}:</span>
              <span>{lastSale.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between mt-2">
              <span>{t('paid')} ({lastSale.paymentMethod === 'cash' ? t('cash') : lastSale.paymentMethod === 'bkash' ? t('bkash_nagad') : lastSale.paymentMethod === 'bank' ? t('bank_transfer') : t('check')}):</span>
              <span>{lastSale.paid}</span>
            </div>
            {lastSale.due > 0 && (
              <div className="flex justify-between font-bold">
                <span>{t('due').toUpperCase()}:</span>
                <span>{lastSale.due.toFixed(2)}</span>
              </div>
            )}
          </div>

          <div className="border-b border-dashed border-gray-400 my-4"></div>
          <div className="text-center text-xs">
            <p>{t('thank_you')}</p>
            <p className="mt-1 text-[10px]">{t('powered_by')}</p>
          </div>
        </div>

        <div className="mt-8 text-center space-x-4 print:hidden">
          <button 
            onClick={() => window.print()}
            className="px-6 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800"
          >
            {t('print_receipt')}
          </button>
          <button 
            onClick={handleDownloadPDF}
            className="px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
          >
            {t('export_pdf')}
          </button>
          <button 
            onClick={() => setShowInvoice(false)}
            className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            {t('new_sale_esc')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col lg:flex-row gap-6">
      {/* Products Section */}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">
        <div className="p-4 border-b border-gray-100 dark:border-slate-700 space-y-3">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t('products')}</h2>
            <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-slate-400 font-medium">
              <span className="flex items-center gap-1"><kbd className="bg-gray-100 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded px-1.5 py-0.5 font-sans">F2</kbd> {t('search')}</span>
              <span className="flex items-center gap-1"><kbd className="bg-gray-100 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded px-1.5 py-0.5 font-sans">F9</kbd> {t('complete_sale')}</span>
              <span className="flex items-center gap-1"><kbd className="bg-gray-100 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded px-1.5 py-0.5 font-sans">Esc</kbd> {t('cancel')}</span>
              
              <button 
                onClick={() => setShowHeldSalesModal(true)}
                className="ml-2 flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 px-2 py-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
              >
                <FileText size={14} />
                {t('held_sales')} ({heldSales.length})
              </button>
            </div>
          </div>
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500" size={20} />
              <input 
                ref={searchInputRef}
                type="text"
                placeholder={t('search_scan')}
                className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-slate-700 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 dark:text-white dark:placeholder-slate-400"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                autoFocus
              />
            </div>
            <button
              onClick={() => setShowScannerModal(true)}
              className="p-3 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors shrink-0"
              title={t('scan_receipt')}
            >
              <Camera size={24} />
            </button>
          </div>
          {/* Category Pills */}
          <div className="flex overflow-x-auto pb-1 gap-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {categories.map(category => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  selectedCategory === category 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600'
                }`}
              >
                {category === 'All' ? t('all') : (category === 'Uncategorized' ? t('uncategorized') : category)}
              </button>
            ))}
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredProducts.map(product => (
              <div 
                key={product.id}
                onClick={() => addToCart(product)}
                className="bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-2xl p-3 cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-lg hover:shadow-indigo-100 dark:hover:shadow-indigo-900/20 hover:scale-[1.02] transition-all duration-200 group flex flex-col"
              >
                <div className="flex items-start gap-3 mb-3">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="w-12 h-12 rounded-lg object-cover border border-gray-200 dark:border-slate-600 shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center font-bold text-lg shrink-0 ${getInitialsColor(product.name)}`}>
                      {product.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-gray-500 dark:text-slate-400 mb-0.5 truncate">{product.category === 'Uncategorized' ? t('uncategorized') : (product.category || t('uncategorized'))}</div>
                    <div className="font-semibold text-gray-900 dark:text-white text-sm group-hover:text-indigo-600 dark:group-hover:text-indigo-400 line-clamp-2 leading-tight">
                      {product.name}
                    </div>
                  </div>
                </div>
                <div className="flex justify-between items-end mt-auto pt-2 border-t border-gray-50 dark:border-slate-600">
                  <span className="text-xs text-gray-500 dark:text-slate-400">{t('stock')}: <span className="font-medium text-gray-700 dark:text-slate-200">{product.stockShop || 0}</span></span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    ৳{saleType === 'wholesale' ? product.wholesalePrice : product.retailPrice}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cart Section */}
      <div className="w-full lg:w-96 flex flex-col bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden shrink-0">
        {/* Cart Header */}
        <div className="p-4 border-b border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <ShoppingCart size={20} className="text-indigo-600 dark:text-indigo-400" />
            {t('current_sale')}
          </h2>
          {cart.length > 0 && (
            <span className="bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-xs font-bold px-2.5 py-1 rounded-full">
              {cart.reduce((sum, item) => sum + item.qty, 0)} {t('items')}
            </span>
          )}
        </div>

        {/* Customer & Type Selection */}
        <div className="p-4 border-b border-gray-100 dark:border-slate-700 space-y-4 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex gap-2 p-1 bg-gray-200 dark:bg-slate-700 rounded-lg">
            <button 
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${saleType === 'retail' ? 'bg-white dark:bg-slate-600 shadow-sm text-gray-900 dark:text-white' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'}`}
              onClick={() => {
                setSaleType('retail');
                setCart(cart.map(item => ({ ...item, price: item.retailPrice, total: item.qty * item.retailPrice })));
              }}
            >
              {t('retail')}
            </button>
            <button 
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${saleType === 'wholesale' ? 'bg-white dark:bg-slate-600 shadow-sm text-gray-900 dark:text-white' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'}`}
              onClick={() => {
                setSaleType('wholesale');
                setCart(cart.map(item => ({ ...item, price: item.wholesalePrice, total: item.qty * item.wholesalePrice })));
              }}
            >
              {t('wholesale')}
            </button>
          </div>

          <div className="flex gap-2">
            <select 
              className="flex-1 p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
              value={selectedCustomer?.id || ''}
              onChange={(e) => setSelectedCustomer(customers.find(c => c.id === e.target.value) || null)}
            >
              <option value="">{t('walkin_customer')}</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
              ))}
            </select>
            <button
              onClick={() => setShowNewCustomerModal(true)}
              className="p-2.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-xl transition-colors flex items-center justify-center"
              title={t('add_new_customer')}
            >
              <UserPlus size={20} />
            </button>
          </div>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/20">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-slate-600 space-y-4">
              <div className="w-24 h-24 bg-indigo-50 dark:bg-indigo-900/20 rounded-full flex items-center justify-center">
                <ShoppingCart size={40} className="text-indigo-300 dark:text-indigo-800" />
              </div>
              <div className="text-center">
                <p className="font-medium text-gray-600 dark:text-slate-400 text-lg">{t('cart_empty')}</p>
                <p className="text-sm mt-1 text-gray-400 dark:text-slate-500">{t('scan_to_add')}</p>
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {cart.map(item => (
                <motion.div 
                  key={item.id} 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
                  className="flex items-center gap-3 p-3 bg-white dark:bg-slate-700 rounded-xl border border-gray-200 dark:border-slate-600 shadow-sm border-l-4 border-l-indigo-400"
                >
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.name} className="w-10 h-10 rounded-lg object-cover border border-gray-200 dark:border-slate-600 shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold shrink-0 ${getInitialsColor(item.name)}`}>
                      {item.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white truncate text-sm">{item.name}</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">৳{item.price}</p>
                  </div>
                  <div className="flex items-center gap-1 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg p-0.5">
                    <button onClick={() => updateQty(item.id, -1)} className="p-1 hover:bg-white dark:hover:bg-slate-600 hover:shadow-sm rounded text-gray-600 dark:text-slate-300 transition-all"><Minus size={14} /></button>
                    <span className="w-6 text-center text-sm font-medium dark:text-white">{item.qty}</span>
                    <button onClick={() => updateQty(item.id, 1)} className="p-1 hover:bg-white dark:hover:bg-slate-600 hover:shadow-sm rounded text-gray-600 dark:text-slate-300 transition-all"><Plus size={14} /></button>
                  </div>
                  <div className="text-right font-semibold w-16 text-sm dark:text-white">৳{item.total}</div>
                  <button onClick={() => removeFromCart(item.id)} className="text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 p-1.5 rounded-lg transition-colors">
                    <Trash2 size={16} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {/* Checkout Panel */}
        <div className="p-4 border-t border-gray-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 space-y-3">
          <div className="flex justify-between text-sm text-gray-600 dark:text-slate-400">
            <span>{t('subtotal')}</span>
            <span className="dark:text-white">৳{subtotal}</span>
          </div>
          
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600 dark:text-slate-400">{t('discount')}</span>
            <div className="flex items-center gap-1 w-32">
              <button 
                onClick={() => setDiscountType(discountType === 'fixed' ? 'percentage' : 'fixed')}
                className="px-2 py-1 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 rounded text-xs font-medium text-gray-600 dark:text-slate-300 transition-colors"
              >
                {discountType === 'fixed' ? '৳' : '%'}
              </button>
              <div className="relative flex-1">
                <input 
                  type="number" 
                  className="w-full pl-2 pr-2 py-1 text-right bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600 dark:text-slate-400">{t('tax_rate')}</span>
            <div className="relative w-24">
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 dark:text-slate-400">%</span>
              <input 
                type="number" 
                className="w-full pl-2 pr-6 py-1 text-right bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex justify-between text-lg font-bold text-gray-900 dark:text-white pt-2 border-t border-gray-200 dark:border-slate-700">
            <span>{t('total')}</span>
            <span>৳{total.toFixed(2)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <div className="space-y-1">
              <label className="text-xs text-gray-500 dark:text-slate-400 font-medium">{t('payment_method')}</label>
              <select 
                className="w-full p-2 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="cash">{t('cash')}</option>
                <option value="bkash">{t('bkash_nagad')}</option>
                <option value="bank">{t('bank_transfer')}</option>
                <option value="check">{t('check')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-500 dark:text-slate-400 font-medium">{t('sell_from')}</label>
              <select 
                className="w-full p-2 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={sellFrom}
                onChange={(e) => setSellFrom(e.target.value as any)}
              >
                <option value="stockShop">{t('shop')}</option>
                <option value="stockGodown1">{t('godown1')}</option>
                <option value="stockGodown2">{t('godown2')}</option>
              </select>
            </div>
            <div className="space-y-1 col-span-2">
              <label className="text-xs text-gray-500 dark:text-slate-400 font-medium">{t('paid_amount')}</label>
              <input 
                type="number" 
                className="w-full p-2 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder={`৳${total.toFixed(2)}`}
              />
              <div className="flex flex-wrap gap-1 mt-1">
                <button onClick={() => setPaidAmount(total)} className="px-2 py-1 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-400 text-xs rounded font-medium transition-colors">{t('exact')}</button>
                <button onClick={() => setPaidAmount(500)} className="px-2 py-1 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 text-xs rounded font-medium transition-colors">500</button>
                <button onClick={() => setPaidAmount(1000)} className="px-2 py-1 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 text-xs rounded font-medium transition-colors">1K</button>
                <button onClick={() => setPaidAmount(2000)} className="px-2 py-1 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 text-xs rounded font-medium transition-colors">2K</button>
                <button onClick={() => setPaidAmount(5000)} className="px-2 py-1 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 text-xs rounded font-medium transition-colors">5K</button>
              </div>
            </div>
          </div>

          {due > 0 && (
            <div className="flex justify-between text-sm font-semibold text-red-600 bg-red-50 p-2 rounded-lg">
              <span>{t('due_amount')}</span>
              <span>৳{due.toFixed(2)}</span>
            </div>
          )}

          <div className="flex gap-2 mt-2">
            <button 
              onClick={handleHoldSale}
              disabled={cart.length === 0}
              className="px-4 py-3 bg-orange-100 text-orange-700 rounded-xl font-bold hover:bg-orange-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              title={t('hold_sale')}
            >
              <PauseCircle size={20} />
            </button>
            <button 
              onClick={handleCheckout}
              disabled={cart.length === 0 || loading || (due > 0 && !selectedCustomer)}
              className="flex-1 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-700 hover:to-violet-700 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  {t('processing')}
                </>
              ) : (
                <>
                  <CreditCard size={20} />
                  {t('complete_sale')} (F9)
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Add Customer Modal */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-gray-900">{t('add_new_customer')}</h3>
              <button onClick={() => setShowNewCustomerModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('name')} *</label>
                <input 
                  required 
                  type="text" 
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" 
                  value={newCustomer.name} 
                  onChange={e => setNewCustomer({...newCustomer, name: e.target.value})} 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('phone')} *</label>
                <input 
                  required 
                  type="tel" 
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" 
                  value={newCustomer.phone} 
                  onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})} 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('address')}</label>
                <textarea 
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" 
                  rows={2} 
                  value={newCustomer.address} 
                  onChange={e => setNewCustomer({...newCustomer, address: e.target.value})}
                ></textarea>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowNewCustomerModal(false)} className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200">{t('cancel')}</button>
                <button type="submit" disabled={addingCustomer} className="flex-1 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50">
                  {addingCustomer ? t('saving') : t('save_customer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Held Sales Modal */}
      {showHeldSalesModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <PauseCircle className="text-orange-500" />
                {t('held_sales')}
              </h3>
              <button onClick={() => setShowHeldSalesModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {heldSales.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  {t('no_held_sales')}
                </div>
              ) : (
                <div className="space-y-3">
                  {heldSales.map(sale => (
                    <div key={sale.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-xl hover:border-indigo-300 transition-colors">
                      <div>
                        <p className="font-bold text-gray-900">{sale.customerName}</p>
                        <p className="text-sm text-gray-500">
                          {new Date(sale.timestamp).toLocaleTimeString(currentLang === 'bn' ? 'bn-BD' : 'en-US')} • {sale.cart.length} {t('items')} • {sale.saleType === 'retail' ? t('retail') : t('wholesale')}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-indigo-600">
                          ৳{sale.cart.reduce((sum: number, item: any) => sum + item.total, 0)}
                        </span>
                        <button 
                          onClick={() => handleResumeSale(sale)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 font-medium transition-colors"
                        >
                          <PlayCircle size={16} />
                          {t('resume')}
                        </button>
                        <button 
                          onClick={() => setHeldSales(heldSales.filter(s => s.id !== sale.id))}
                          className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Scanner Modal */}
      <AnimatePresence>
        {showScannerModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-0">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => !scannerLoading && setShowScannerModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-4 sm:p-6 border-b border-gray-100 flex justify-between items-center bg-slate-50">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <Camera className="text-indigo-600" /> {t('ai_receipt_scanner')}
                </h2>
                <button onClick={() => !scannerLoading && setShowScannerModal(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                {scannerLoading ? (
                  <div className="flex flex-col items-center justify-center py-12 space-y-4">
                    <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
                    <p className="text-gray-600 font-medium">{t('reading_receipt')}</p>
                    <p className="text-sm text-gray-400 text-center max-w-xs">{t('ai_analyzing')}</p>
                  </div>
                ) : scannedItems.length > 0 ? (
                  <div className="space-y-4">
                    <p className="text-sm font-medium text-gray-700">{t('extracted_items')} ({scannedItems.length}):</p>
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50 text-gray-600 font-medium border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-2">{t('item_name')}</th>
                            <th className="px-4 py-2 text-center">{t('qty')}</th>
                            <th className="px-4 py-2 text-right">{t('price')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {scannedItems.map((item, idx) => (
                            <tr key={idx} className="bg-white">
                              <td className="px-4 py-2 font-medium text-gray-900">{item.name}</td>
                              <td className="px-4 py-2 text-center">{item.qty}</td>
                              <td className="px-4 py-2 text-right">৳{item.price}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex gap-3 pt-4">
                      <button 
                        onClick={() => setScannedItems([])}
                        className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-xl font-medium hover:bg-gray-200 transition-colors"
                      >
                        {t('discard')}
                      </button>
                      <button 
                        onClick={confirmScannedItems}
                        className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors"
                      >
                        {t('add_to_cart')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {scannerError && (
                      <div className="p-4 bg-red-50 text-red-700 rounded-xl text-sm border border-red-100">
                        {scannerError}
                      </div>
                    )}
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button 
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex flex-col items-center justify-center gap-3 p-6 border-2 border-dashed border-indigo-200 rounded-2xl hover:border-indigo-500 hover:bg-indigo-50 transition-all group"
                      >
                        <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Camera size={24} />
                        </div>
                        <span className="font-medium text-indigo-900">{t('take_photo')}</span>
                        <span className="text-xs text-indigo-500 text-center">{t('use_camera')}</span>
                      </button>
                      
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="flex flex-col items-center justify-center gap-3 p-6 border-2 border-dashed border-gray-200 rounded-2xl hover:border-gray-400 hover:bg-gray-50 transition-all group"
                      >
                        <div className="w-12 h-12 bg-gray-100 text-gray-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Upload size={24} />
                        </div>
                        <span className="font-medium text-gray-900">{t('upload_image')}</span>
                        <span className="text-xs text-gray-500 text-center">{t('choose_gallery')}</span>
                      </button>
                    </div>
                    
                    <input 
                      type="file" 
                      accept="image/*" 
                      capture="environment" 
                      className="hidden" 
                      ref={cameraInputRef}
                      onChange={handleImageUpload}
                    />
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
