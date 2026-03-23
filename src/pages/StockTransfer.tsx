import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, addDoc, doc, updateDoc, increment } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { ArrowRightLeft, Package, Loader2 } from 'lucide-react';

export default function StockTransfer() {
  const [products, setProducts] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [formData, setFormData] = useState({
    productId: '',
    fromLocation: 'shop',
    toLocation: 'godown1',
    quantity: 1
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const pSnap = await getDocs(query(collection(db, 'products')));
      setProducts(pSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      
      const tSnap = await getDocs(query(collection(db, 'stockTransfers')));
      setTransfers(tSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.fromLocation === formData.toLocation) {
      alert("Source and destination locations must be different");
      return;
    }

    const product = products.find(p => p.id === formData.productId);
    if (!product) return;

    // Check if sufficient stock exists
    const stockField = formData.fromLocation === 'shop' ? 'stockShop' : formData.fromLocation === 'godown1' ? 'stockGodown1' : 'stockGodown2';
    if ((product[stockField] || 0) < formData.quantity) {
      alert(`Insufficient stock in ${formData.fromLocation}`);
      return;
    }

    try {
      // Record transfer
      await addDoc(collection(db, 'stockTransfers'), {
        productId: product.id,
        productName: product.name,
        fromLocation: formData.fromLocation,
        toLocation: formData.toLocation,
        quantity: formData.quantity,
        date: new Date().toISOString(),
        status: 'completed',
        createdBy: auth.currentUser?.uid
      });

      // Update product stock
      const fromField = formData.fromLocation === 'shop' ? 'stockShop' : formData.fromLocation === 'godown1' ? 'stockGodown1' : 'stockGodown2';
      const toField = formData.toLocation === 'shop' ? 'stockShop' : formData.toLocation === 'godown1' ? 'stockGodown1' : 'stockGodown2';

      await updateDoc(doc(db, 'products', product.id), {
        [fromField]: increment(-formData.quantity),
        [toField]: increment(formData.quantity)
      });

      setFormData({ ...formData, quantity: 1 });
      fetchData();
      alert("Stock transferred successfully!");
    } catch (error) {
      console.error("Transfer error:", error);
      alert("Failed to transfer stock");
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Stock Transfer</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Transfer Form */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-6 hover:shadow-md transition-shadow">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
            <ArrowRightLeft className="text-indigo-600 dark:text-indigo-400" />
            New Transfer
          </h2>
          
          <form onSubmit={handleTransfer} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 dark:text-slate-300">Select Product *</label>
              <select 
                required
                className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={formData.productId}
                onChange={e => setFormData({...formData, productId: e.target.value})}
              >
                <option value="">-- Select Product --</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name} (Shop: {p.stockShop||0}, G1: {p.stockGodown1||0}, G2: {p.stockGodown2||0})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">From Location</label>
                <select 
                  className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                  value={formData.fromLocation}
                  onChange={e => setFormData({...formData, fromLocation: e.target.value})}
                >
                  <option value="shop">Shop</option>
                  <option value="godown1">Godown 1</option>
                  <option value="godown2">Godown 2</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">To Location</label>
                <select 
                  className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                  value={formData.toLocation}
                  onChange={e => setFormData({...formData, toLocation: e.target.value})}
                >
                  <option value="shop">Shop</option>
                  <option value="godown1">Godown 1</option>
                  <option value="godown2">Godown 2</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 dark:text-slate-300">Quantity *</label>
              <input 
                required
                type="number" 
                min="1"
                className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={formData.quantity}
                onChange={e => setFormData({...formData, quantity: Number(e.target.value)})}
              />
            </div>

            <button 
              type="submit"
              disabled={loading || !formData.productId}
              className="w-full py-3 mt-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 transition-colors shadow-sm hover:shadow"
            >
              Transfer Stock
            </button>
          </form>
        </div>

        {/* Transfer History */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow">
          <div className="p-6 border-b border-gray-100 dark:border-slate-700">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Transfer History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                  <th className="p-4 font-medium">Date</th>
                  <th className="p-4 font-medium">Product</th>
                  <th className="p-4 font-medium">From</th>
                  <th className="p-4 font-medium">To</th>
                  <th className="p-4 font-medium text-right">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                        <span>Loading history...</span>
                      </div>
                    </td>
                  </tr>
                ) : transfers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400">No transfers found.</td>
                  </tr>
                ) : (
                  transfers.map((t) => (
                    <tr key={t.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 text-sm text-gray-600 dark:text-slate-400">{new Date(t.date).toLocaleString()}</td>
                      <td className="p-4 font-medium text-gray-900 dark:text-white">{t.productName}</td>
                      <td className="p-4 capitalize text-gray-600 dark:text-slate-400">{t.fromLocation}</td>
                      <td className="p-4 capitalize text-gray-600 dark:text-slate-400">{t.toLocation}</td>
                      <td className="p-4 text-right font-bold text-indigo-600 dark:text-indigo-400">{t.quantity}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
