import React, { useState, useEffect, useRef } from 'react';
import { collection, query, getDocs, addDoc, doc, updateDoc, deleteDoc, writeBatch, where, orderBy } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, auth, storage } from '../firebase';
import { Plus, Search, Edit2, Trash2, Package, AlertTriangle, CheckSquare, Square, X, History, DollarSign, XCircle, UploadCloud, Loader2 } from 'lucide-react';

import { useLanguage } from '../context/LanguageContext';

export default function Products() {
  const { t, currentLang } = useLanguage();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [isBulkStockModalOpen, setIsBulkStockModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isAdjustStockModalOpen, setIsAdjustStockModalOpen] = useState(false);
  const [adjustStockProduct, setAdjustStockProduct] = useState<any>(null);
  const [adjustStockData, setAdjustStockData] = useState({
    location: 'Shop',
    quantityChange: 0
  });
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<any>(null);
  const [bulkStockData, setBulkStockData] = useState({
    stockShop: 0,
    stockGodown1: 0,
    stockGodown2: 0
  });
  
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    subCategory: '',
    variant: '',
    imageUrl: '',
    wholesalePrice: 0,
    retailPrice: 0,
    purchasePrice: 0,
    lowStockThreshold: 5,
    stockShop: 0,
    stockGodown1: 0,
    stockGodown2: 0
  });

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'products'));
      const snap = await getDocs(q);
      setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error("Error fetching products:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Image size must be less than 2MB');
      return;
    }

    setUploadError('');
    setUploadProgress(0);
    setPreviewUrl(URL.createObjectURL(file));

    const filename = `${Date.now()}_${file.name}`;
    const storageRef = ref(storage, `products/${filename}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
      },
      (error) => {
        console.error('Upload error:', error);
        setUploadError('Failed to upload image');
        setUploadProgress(null);
      },
      async () => {
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        
        if (formData.imageUrl && formData.imageUrl.includes('firebasestorage.googleapis.com')) {
          try {
            const oldImageRef = ref(storage, formData.imageUrl);
            await deleteObject(oldImageRef);
          } catch (error) {
            console.error('Error deleting old image:', error);
          }
        }

        setFormData({ ...formData, imageUrl: downloadURL });
        setPreviewUrl('');
        setUploadProgress(null);
      }
    );
  };

  const handleRemoveImage = async () => {
    if (formData.imageUrl && formData.imageUrl.includes('firebasestorage.googleapis.com')) {
      try {
        const oldImageRef = ref(storage, formData.imageUrl);
        await deleteObject(oldImageRef);
      } catch (error) {
        console.error('Error deleting image:', error);
      }
    }
    setFormData({ ...formData, imageUrl: '' });
    setPreviewUrl('');
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), formData);
      } else {
        await addDoc(collection(db, 'products'), {
          ...formData,
          createdAt: new Date().toISOString(),
          createdBy: auth.currentUser?.uid
        });
      }
      setIsModalOpen(false);
      setEditingProduct(null);
      fetchProducts();
    } catch (error) {
      console.error("Error saving product:", error);
      alert("Failed to save product");
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this product?")) {
      try {
        await deleteDoc(doc(db, 'products', id));
        fetchProducts();
      } catch (error) {
        console.error("Error deleting product:", error);
        alert("Failed to delete product");
      }
    }
  };

  const openEditModal = (product: any) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      category: product.category || '',
      subCategory: product.subCategory || '',
      variant: product.variant || '',
      imageUrl: product.imageUrl || '',
      wholesalePrice: product.wholesalePrice || 0,
      retailPrice: product.retailPrice || 0,
      purchasePrice: product.purchasePrice || 0,
      lowStockThreshold: product.lowStockThreshold || 5,
      stockShop: product.stockShop || 0,
      stockGodown1: product.stockGodown1 || 0,
      stockGodown2: product.stockGodown2 || 0
    });
    setIsModalOpen(true);
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      p.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.variant?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const totalStock = (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0);
    const threshold = p.lowStockThreshold || 5;
    
    let matchesStock = true;
    if (stockFilter === 'in_stock') matchesStock = totalStock > threshold;
    else if (stockFilter === 'low_stock') matchesStock = totalStock > 0 && totalStock <= threshold;
    else if (stockFilter === 'out_of_stock') matchesStock = totalStock === 0;

    return matchesSearch && matchesStock;
  });

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedProducts(filteredProducts.map(p => p.id));
    } else {
      setSelectedProducts([]);
    }
  };

  const handleSelectProduct = (id: string) => {
    if (selectedProducts.includes(id)) {
      setSelectedProducts(selectedProducts.filter(pid => pid !== id));
    } else {
      setSelectedProducts([...selectedProducts, id]);
    }
  };

  const handleBulkDelete = async () => {
    if (window.confirm(`Are you sure you want to delete ${selectedProducts.length} products?`)) {
      setLoading(true);
      try {
        const batch = writeBatch(db);
        selectedProducts.forEach(id => {
          batch.delete(doc(db, 'products', id));
        });
        await batch.commit();
        setSelectedProducts([]);
        fetchProducts();
      } catch (error) {
        console.error("Error deleting products:", error);
        alert("Failed to delete products");
        setLoading(false);
      }
    }
  };

  const fetchStockHistory = async (product: any) => {
    setHistoryProduct(product);
    setIsHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const q = query(
        collection(db, 'stockMovements'),
        where('productId', '==', product.id)
      );
      const snap = await getDocs(q);
      const movements = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // Sort in memory since we might not have a composite index for productId + date
      movements.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setStockHistory(movements);
    } catch (error) {
      console.error("Error fetching stock history:", error);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustStockProduct || adjustStockData.quantityChange === 0) return;
    
    setLoading(true);
    try {
      const batch = writeBatch(db);
      const productRef = doc(db, 'products', adjustStockProduct.id);
      
      let updateData: any = {};
      if (adjustStockData.location === 'Shop') {
        updateData.stockShop = (adjustStockProduct.stockShop || 0) + adjustStockData.quantityChange;
      } else if (adjustStockData.location === 'Godown 1') {
        updateData.stockGodown1 = (adjustStockProduct.stockGodown1 || 0) + adjustStockData.quantityChange;
      } else if (adjustStockData.location === 'Godown 2') {
        updateData.stockGodown2 = (adjustStockProduct.stockGodown2 || 0) + adjustStockData.quantityChange;
      }
      
      batch.update(productRef, updateData);

      // Record movement
      batch.set(doc(collection(db, 'stockMovements')), {
        productId: adjustStockProduct.id,
        productName: adjustStockProduct.name,
        action: 'manual_adjustment',
        quantityChange: adjustStockData.quantityChange,
        location: adjustStockData.location,
        date: new Date().toISOString(),
        userId: auth.currentUser?.uid
      });

      await batch.commit();
      setIsAdjustStockModalOpen(false);
      setAdjustStockProduct(null);
      setAdjustStockData({ location: 'Shop', quantityChange: 0 });
      fetchProducts();
    } catch (error) {
      console.error("Error adjusting stock:", error);
      alert("Failed to adjust stock");
      setLoading(false);
    }
  };

  const handleBulkStockUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const batch = writeBatch(db);
      selectedProducts.forEach(id => {
        const productRef = doc(db, 'products', id);
        const product = products.find(p => p.id === id);
        if (product) {
          batch.update(productRef, {
            stockShop: (product.stockShop || 0) + bulkStockData.stockShop,
            stockGodown1: (product.stockGodown1 || 0) + bulkStockData.stockGodown1,
            stockGodown2: (product.stockGodown2 || 0) + bulkStockData.stockGodown2
          });

          // Record movements
          const date = new Date().toISOString();
          if (bulkStockData.stockShop !== 0) {
            batch.set(doc(collection(db, 'stockMovements')), {
              productId: id,
              productName: product.name,
              action: 'bulk_update',
              quantityChange: bulkStockData.stockShop,
              location: 'Shop',
              date,
              userId: auth.currentUser?.uid
            });
          }
          if (bulkStockData.stockGodown1 !== 0) {
            batch.set(doc(collection(db, 'stockMovements')), {
              productId: id,
              productName: product.name,
              action: 'bulk_update',
              quantityChange: bulkStockData.stockGodown1,
              location: 'Godown 1',
              date,
              userId: auth.currentUser?.uid
            });
          }
          if (bulkStockData.stockGodown2 !== 0) {
            batch.set(doc(collection(db, 'stockMovements')), {
              productId: id,
              productName: product.name,
              action: 'bulk_update',
              quantityChange: bulkStockData.stockGodown2,
              location: 'Godown 2',
              date,
              userId: auth.currentUser?.uid
            });
          }
        }
      });
      await batch.commit();
      setIsBulkStockModalOpen(false);
      setSelectedProducts([]);
      setBulkStockData({ stockShop: 0, stockGodown1: 0, stockGodown2: 0 });
      fetchProducts();
    } catch (error) {
      console.error("Error updating stock:", error);
      alert("Failed to update stock");
      setLoading(false);
    }
  };

  const totalProducts = products.length;
  const totalInventoryValue = products.reduce((sum, p) => {
    const totalStock = (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0);
    return sum + (totalStock * (p.purchasePrice || 0));
  }, 0);
  const lowStockCount = products.filter(p => {
    const totalStock = (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0);
    return totalStock > 0 && totalStock <= (p.lowStockThreshold || 5);
  }).length;
  const outOfStockCount = products.filter(p => {
    const totalStock = (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0);
    return totalStock === 0;
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('products_inventory')}</h1>
        <button 
          onClick={() => {
            setEditingProduct(null);
            setFormData({
              name: '', category: '', subCategory: '', variant: '', imageUrl: '',
              wholesalePrice: 0, retailPrice: 0, purchasePrice: 0,
              lowStockThreshold: 5, stockShop: 0, stockGodown1: 0, stockGodown2: 0
            });
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-lg hover:from-indigo-700 hover:to-violet-700 transition shadow-sm hover:shadow"
        >
          <Plus size={20} />
          {t('add_product')}
        </button>
      </div>

      {/* Inventory Summary Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-indigo-500">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 ring-4 ring-indigo-50/50 dark:ring-indigo-900/20">
            <Package size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('total_products')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{totalProducts}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-emerald-500">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 ring-4 ring-emerald-50/50 dark:ring-emerald-900/20">
            <DollarSign size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('inventory_value')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">৳{totalInventoryValue.toLocaleString()}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-orange-500">
          <div className="w-12 h-12 rounded-xl bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 ring-4 ring-orange-50/50 dark:ring-orange-900/20">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('low_stock_alerts')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{lowStockCount}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-red-500">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 ring-4 ring-red-50/50 dark:ring-red-900/20">
            <XCircle size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('out_of_stock')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{outOfStockCount}</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow">
        <div className="p-4 border-b border-gray-100 dark:border-slate-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto flex-1">
            <div className="relative max-w-md w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500" size={20} />
              <input 
                type="text"
                placeholder={t('search_products')}
                className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              className="w-full sm:w-48 p-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-gray-700 dark:text-slate-200"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
            >
              <option value="all">{t('all_stock_status')}</option>
              <option value="in_stock">{t('in_stock_healthy')}</option>
              <option value="low_stock">{t('low_stock')}</option>
              <option value="out_of_stock">{t('out_of_stock')}</option>
            </select>
          </div>
          
          {selectedProducts.length > 0 && (
            <div className="flex items-center gap-3 bg-indigo-50 dark:bg-indigo-900/30 px-4 py-2 rounded-lg border border-indigo-100 dark:border-indigo-900/50 w-full sm:w-auto">
              <span className="text-sm font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                {selectedProducts.length} {t('selected')}
              </span>
              <div className="h-4 w-px bg-indigo-200 dark:bg-indigo-900/50"></div>
              <button 
                onClick={() => setIsBulkStockModalOpen(true)}
                className="text-sm font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
              >
                {t('update_stock')}
              </button>
              <div className="h-4 w-px bg-indigo-200 dark:bg-indigo-900/50"></div>
              <button 
                onClick={handleBulkDelete}
                className="text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
              >
                {t('delete')}
              </button>
              <div className="h-4 w-px bg-indigo-200 dark:bg-indigo-900/50"></div>
              <button 
                onClick={() => setSelectedProducts([])}
                className="text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"
                title={t('clear_selection')}
              >
                <X size={16} />
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                <th className="p-4 w-12 text-center">
                  <input 
                    type="checkbox" 
                    className="rounded border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-indigo-600 focus:ring-indigo-500"
                    checked={filteredProducts.length > 0 && selectedProducts.length === filteredProducts.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th className="p-4 font-medium">{t('product_name')}</th>
                <th className="p-4 font-medium">{t('category')}</th>
                <th className="p-4 font-medium text-right">{t('prices_wr')}</th>
                <th className="p-4 font-medium text-center">{t('stock_locations')}</th>
                <th className="p-4 font-medium text-center">{t('total_stock')}</th>
                <th className="p-4 font-medium text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <span>{t('loading_products')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">{t('no_products_found')}</td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const totalStock = (product.stockShop || 0) + (product.stockGodown1 || 0) + (product.stockGodown2 || 0);
                  const isLowStock = totalStock <= (product.lowStockThreshold || 5);
                  const isSelected = selectedProducts.includes(product.id);

                  return (
                    <tr key={product.id} className={`hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors ${isSelected ? 'bg-indigo-50/30 dark:bg-indigo-900/20' : ''}`}>
                      <td className="p-4 text-center">
                        <input 
                          type="checkbox" 
                          className="rounded border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-indigo-600 focus:ring-indigo-500"
                          checked={isSelected}
                          onChange={() => handleSelectProduct(product.id)}
                        />
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          {product.imageUrl ? (
                            <img src={product.imageUrl} alt={product.name} className="w-10 h-10 rounded-lg object-cover border border-gray-200 dark:border-slate-600 shrink-0" referrerPolicy="no-referrer" />
                          ) : (
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${isLowStock ? 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'}`}>
                              <Package size={20} />
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-gray-900 dark:text-white">{product.name}</p>
                              {isLowStock && (
                                <span className="relative flex h-2.5 w-2.5" title="Low Stock">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-slate-400">{product.variant}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                          {product.category}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <p className="text-sm font-medium text-gray-900 dark:text-white">৳{product.wholesalePrice} / ৳{product.retailPrice}</p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">{t('cost')}: ৳{product.purchasePrice}</p>
                      </td>
                      <td className="p-4 text-center text-sm text-gray-600 dark:text-slate-400">
                        {product.stockShop || 0} / {product.stockGodown1 || 0} / {product.stockGodown2 || 0}
                      </td>
                      <td className="p-4 text-center">
                        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm font-medium ${isLowStock ? 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400' : 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400'}`}>
                          {isLowStock && <AlertTriangle size={14} />}
                          {totalStock}
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => {
                            setAdjustStockProduct(product);
                            setAdjustStockData({ location: 'Shop', quantityChange: 0 });
                            setIsAdjustStockModalOpen(true);
                          }} className="p-2 text-gray-400 dark:text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors" title={t('adjust_stock')}>
                            <Package size={18} />
                          </button>
                          <button onClick={() => fetchStockHistory(product)} className="p-2 text-gray-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors" title={t('view_history')}>
                            <History size={18} />
                          </button>
                          <button onClick={() => openEditModal(product)} className="p-2 text-gray-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors" title={t('edit')}>
                            <Edit2 size={18} />
                          </button>
                          <button onClick={() => handleDelete(product.id)} className="p-2 text-gray-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors" title={t('delete')}>
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-100 dark:border-slate-700">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center sticky top-0 bg-white dark:bg-slate-800 z-10">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">{editingProduct ? t('edit_product') : t('add_new_product')}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200">
                <Trash2 size={24} className="hidden" /> {/* Placeholder for close icon, using text for now */}
                <span className="text-2xl">&times;</span>
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('product_name')} *</label>
                  <input required type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('category')} *</label>
                  <input required type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('sub_category')}</label>
                  <input type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.subCategory} onChange={e => setFormData({...formData, subCategory: e.target.value})} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('variant')}</label>
                  <input type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.variant} onChange={e => setFormData({...formData, variant: e.target.value})} />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('product_image')}</label>
                  
                  {formData.imageUrl || previewUrl ? (
                    <div className="relative w-32 h-32 rounded-xl border border-gray-200 dark:border-slate-600 overflow-hidden group">
                      <img src={formData.imageUrl || previewUrl} alt="Product preview" className="w-full h-full object-cover" />
                      
                      {uploadProgress !== null ? (
                        <div className="absolute inset-0 bg-white/80 dark:bg-slate-800/80 flex flex-col items-center justify-center">
                          <div className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-1"></div>
                          <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{Math.round(uploadProgress)}%</span>
                        </div>
                      ) : (
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button 
                            type="button"
                            onClick={handleRemoveImage}
                            className="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-full p-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors
                        ${uploadProgress !== null ? 'border-indigo-300 bg-indigo-50 dark:bg-indigo-900/20' : 'border-gray-300 dark:border-slate-600 hover:border-indigo-500 dark:hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-900/10'}
                      `}
                    >
                      <input 
                        type="file" 
                        ref={fileInputRef}
                        onChange={handleImageUpload}
                        accept="image/*"
                        className="hidden"
                      />
                      
                      <div className="text-center">
                        <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-3">
                          <UploadCloud size={24} />
                        </div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">{t('click_upload_image')}</p>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{t('image_size_hint')}</p>
                      </div>
                    </div>
                  )}
                  {uploadError && <p className="text-sm text-red-600 dark:text-red-400 mt-1">{uploadError}</p>}
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-700 pt-6">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider mb-4">{t('pricing')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('purchase_price')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.purchasePrice} onChange={e => setFormData({...formData, purchasePrice: Number(e.target.value)})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('wholesale_price')} *</label>
                    <input required type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.wholesalePrice} onChange={e => setFormData({...formData, wholesalePrice: Number(e.target.value)})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('retail_price')} *</label>
                    <input required type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.retailPrice} onChange={e => setFormData({...formData, retailPrice: Number(e.target.value)})} />
                  </div>
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-700 pt-6">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider mb-4">{t('inventory')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('shop_stock')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.stockShop} onChange={e => setFormData({...formData, stockShop: Number(e.target.value)})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('godown1_stock')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.stockGodown1} onChange={e => setFormData({...formData, stockGodown1: Number(e.target.value)})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('godown2_stock')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.stockGodown2} onChange={e => setFormData({...formData, stockGodown2: Number(e.target.value)})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('low_stock_alert')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.lowStockThreshold} onChange={e => setFormData({...formData, lowStockThreshold: Number(e.target.value)})} />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-gray-100 dark:border-slate-700">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 text-sm font-medium text-gray-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors">
                  {t('cancel')}
                </button>
                <button type="submit" disabled={uploadProgress !== null} className="px-6 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-colors disabled:opacity-50 shadow-sm">
                  {uploadProgress !== null ? t('uploading_image') : editingProduct ? t('update_product') : t('save_product')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {isAdjustStockModalOpen && adjustStockProduct && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md border border-gray-100 dark:border-slate-700">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('adjust_stock')}</h2>
              <button onClick={() => setIsAdjustStockModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200">
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={handleAdjustStock} className="p-6 space-y-6">
              <div className="bg-gray-50 dark:bg-slate-700 p-4 rounded-lg border border-gray-200 dark:border-slate-600">
                <p className="font-medium text-gray-900 dark:text-white">{adjustStockProduct.name}</p>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  {t('current_stock')}: {t('shop')} ({adjustStockProduct.stockShop || 0}) • {t('godown1')} ({adjustStockProduct.stockGodown1 || 0}) • {t('godown2')} ({adjustStockProduct.stockGodown2 || 0})
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('location')}</label>
                  <select 
                    className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                    value={adjustStockData.location}
                    onChange={e => setAdjustStockData({...adjustStockData, location: e.target.value})}
                  >
                    <option value="Shop">{t('shop')}</option>
                    <option value="Godown 1">{t('godown1')}</option>
                    <option value="Godown 2">{t('godown2')}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('quantity_change')}</label>
                  <input 
                    type="number" 
                    required
                    placeholder={t('quantity_hint')}
                    className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                    value={adjustStockData.quantityChange || ''}
                    onChange={e => setAdjustStockData({...adjustStockData, quantityChange: Number(e.target.value)})}
                  />
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{t('quantity_help')}</p>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-gray-100 dark:border-slate-700">
                <button type="button" onClick={() => setIsAdjustStockModalOpen(false)} className="px-6 py-2.5 text-sm font-medium text-gray-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors">
                  {t('cancel')}
                </button>
                <button type="submit" disabled={loading} className="px-6 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-colors disabled:opacity-50 shadow-sm">
                  {loading ? t('saving') : t('save_changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Stock Update Modal */}
      {isBulkStockModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900">{t('bulk_update_stock')}</h2>
              <button onClick={() => setIsBulkStockModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                &times;
              </button>
            </div>
            
            <form onSubmit={handleBulkStockUpdate} className="p-6 space-y-6">
              <p className="text-sm text-gray-600">
                {t('bulk_update_hint').replace('{count}', selectedProducts.length.toString())}
              </p>
              
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700">{t('shop_stock_adjustment')}</label>
                  <input type="number" className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={bulkStockData.stockShop} onChange={e => setBulkStockData({...bulkStockData, stockShop: Number(e.target.value)})} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700">{t('godown1_stock_adjustment')}</label>
                  <input type="number" className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={bulkStockData.stockGodown1} onChange={e => setBulkStockData({...bulkStockData, stockGodown1: Number(e.target.value)})} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-700">{t('godown2_stock_adjustment')}</label>
                  <input type="number" className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={bulkStockData.stockGodown2} onChange={e => setBulkStockData({...bulkStockData, stockGodown2: Number(e.target.value)})} />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
                <button type="button" onClick={() => setIsBulkStockModalOpen(false)} className="px-6 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                  {t('cancel')}
                </button>
                <button type="submit" disabled={loading} className="px-6 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-colors disabled:opacity-50 shadow-sm">
                  {loading ? t('updating') : t('bulk_update')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock History Modal */}
      {isHistoryModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{t('stock_history')}</h2>
                <p className="text-sm text-gray-500 mt-1">{historyProduct?.name} {historyProduct?.variant ? `(${historyProduct.variant})` : ''}</p>
              </div>
              <button onClick={() => setIsHistoryModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                &times;
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {historyLoading ? (
                <div className="flex flex-col items-center justify-center py-8 space-y-2 text-gray-500">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                  <span>{t('loading_history')}</span>
                </div>
              ) : stockHistory.length === 0 ? (
                <div className="text-center py-8 text-gray-500">{t('no_stock_history')}</div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-gray-500 text-sm uppercase tracking-wider">
                      <th className="p-3 font-medium">{t('date')}</th>
                      <th className="p-3 font-medium">{t('action')}</th>
                      <th className="p-3 font-medium">{t('location')}</th>
                      <th className="p-3 font-medium text-right">{t('quantity')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {stockHistory.map((movement) => (
                      <tr key={movement.id} className="hover:bg-gray-50">
                        <td className="p-3 text-sm text-gray-900">
                          {currentLang === 'bn' 
                            ? new Date(movement.date).toLocaleString('bn-BD') 
                            : new Date(movement.date).toLocaleString()}
                        </td>
                        <td className="p-3 text-sm">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize
                            ${movement.action === 'sale' ? 'bg-red-100 text-red-800' : 
                              movement.action === 'purchase' ? 'bg-green-100 text-green-800' : 
                              'bg-blue-100 text-blue-800'}`}>
                            {t(movement.action)}
                          </span>
                        </td>
                        <td className="p-3 text-sm text-gray-600">
                          {movement.location === 'shop' ? t('shop') : 
                           movement.location === 'godown1' ? t('godown1') : 
                           movement.location === 'godown2' ? t('godown2') : movement.location}
                        </td>
                        <td className="p-3 text-sm font-medium text-right">
                          <span className={movement.quantityChange > 0 ? 'text-green-600' : movement.quantityChange < 0 ? 'text-red-600' : 'text-gray-600'}>
                            {movement.quantityChange > 0 ? '+' : ''}
                            {currentLang === 'bn' ? movement.quantityChange.toLocaleString('bn-BD') : movement.quantityChange}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
