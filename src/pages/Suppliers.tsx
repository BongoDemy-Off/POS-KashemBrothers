import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, addDoc, doc, updateDoc, deleteDoc, increment } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Plus, Search, Edit2, Trash2, Truck, DollarSign, CreditCard, SendHorizonal, X, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function Suppliers() {
  const { t, currentLang } = useLanguage();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<any>(null);
  
  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedSupplierForPayment, setSelectedSupplierForPayment] = useState<any>(null);
  const [paymentData, setPaymentData] = useState({ amount: '', paymentMethod: 'cash', note: '' });
  const [paymentError, setPaymentError] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  
  // Purchase Entry State
  const [purchaseData, setPurchaseData] = useState({ amount: '', paymentMethod: 'cash', note: '' });
  
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    totalDue: 0
  });

  const fetchSuppliers = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'suppliers'));
      const snap = await getDocs(q);
      setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error("Error fetching suppliers:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let finalTotalDue = formData.totalDue;
      const purchaseAmount = Number(purchaseData.amount);
      
      if (purchaseAmount > 0) {
        finalTotalDue += purchaseAmount;
      }

      let supplierId = editingSupplier?.id;

      if (editingSupplier) {
        await updateDoc(doc(db, 'suppliers', editingSupplier.id), { ...formData, totalDue: finalTotalDue });
      } else {
        const docRef = await addDoc(collection(db, 'suppliers'), {
          ...formData,
          totalDue: finalTotalDue,
          createdAt: new Date().toISOString(),
          createdBy: auth.currentUser?.uid
        });
        supplierId = docRef.id;
      }

      if (purchaseAmount > 0 && supplierId) {
        await addDoc(collection(db, 'purchases'), {
          supplierId,
          supplierName: formData.name,
          amount: purchaseAmount,
          paymentMethod: purchaseData.paymentMethod,
          note: purchaseData.note,
          date: new Date().toISOString(),
          createdBy: auth.currentUser?.uid
        });
      }

      setIsModalOpen(false);
      setEditingSupplier(null);
      setPurchaseData({ amount: '', paymentMethod: 'cash', note: '' });
      fetchSuppliers();
    } catch (error) {
      console.error("Error saving supplier:", error);
      alert("Failed to save supplier");
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm(t('delete_supplier_confirm'))) {
      try {
        await deleteDoc(doc(db, 'suppliers', id));
        fetchSuppliers();
      } catch (error) {
        console.error("Error deleting supplier:", error);
        alert("Failed to delete supplier");
      }
    }
  };

  const openPaymentModal = (supplier: any) => {
    setSelectedSupplierForPayment(supplier);
    setPaymentData({ amount: '', paymentMethod: 'cash', note: '' });
    setPaymentError('');
    setShowPaymentModal(true);
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');
    
    const amount = Number(paymentData.amount);
    if (isNaN(amount) || amount <= 0) {
      setPaymentError(t('amount_greater_than_zero'));
      return;
    }
    if (amount > selectedSupplierForPayment.totalDue) {
      setPaymentError(`${t('amount_exceeds_payable')} (৳${currentLang === 'bn' ? selectedSupplierForPayment.totalDue.toLocaleString('bn-BD') : selectedSupplierForPayment.totalDue})`);
      return;
    }

    setProcessingPayment(true);
    try {
      await addDoc(collection(db, 'payments'), {
        type: 'supplier_payment',
        supplierId: selectedSupplierForPayment.id,
        supplierName: selectedSupplierForPayment.name,
        amount,
        paymentMethod: paymentData.paymentMethod,
        note: paymentData.note,
        date: new Date().toISOString(),
        createdBy: auth.currentUser?.uid
      });

      await updateDoc(doc(db, 'suppliers', selectedSupplierForPayment.id), {
        totalDue: increment(-amount)
      });

      const successMsg = t('payment_sent_success')
        .replace('{amount}', currentLang === 'bn' ? amount.toLocaleString('bn-BD') : amount.toString())
        .replace('{name}', selectedSupplierForPayment.name);
      alert(successMsg);
      setShowPaymentModal(false);
      fetchSuppliers();
    } catch (error) {
      console.error("Error processing payment:", error);
      setPaymentError("Failed to process payment");
    } finally {
      setProcessingPayment(false);
    }
  };

  const openEditModal = (supplier: any) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name,
      phone: supplier.phone || '',
      address: supplier.address || '',
      totalDue: supplier.totalDue || 0
    });
    setIsModalOpen(true);
  };

  const filteredSuppliers = suppliers.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    s.phone?.includes(searchQuery)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('suppliers')}</h1>
        <button 
          onClick={() => {
            setEditingSupplier(null);
            setFormData({ name: '', phone: '', address: '', totalDue: 0 });
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-lg hover:from-indigo-700 hover:to-violet-700 transition shadow-sm hover:shadow"
        >
          <Plus size={20} />
          {t('add_supplier')}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow">
        <div className="p-4 border-b border-gray-100 dark:border-slate-700">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500" size={20} />
            <input 
              type="text"
              placeholder={t('search_suppliers')}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                <th className="p-4 font-medium">{t('supplier_details')}</th>
                <th className="p-4 font-medium text-right">{t('total_payable')}</th>
                <th className="p-4 font-medium text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={3} className="p-8 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <span>{t('loading_suppliers')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-8 text-center text-gray-500">{t('no_suppliers_found')}</td>
                </tr>
              ) : (
                filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                          <Truck size={20} />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 dark:text-white">{supplier.name}</p>
                          <p className="text-xs text-gray-500 dark:text-slate-400">{supplier.phone} • {supplier.address}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-right">
                      <div className={`inline-flex items-center gap-1 font-bold ${supplier.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>
                        <DollarSign size={16} />
                        {currentLang === 'bn' ? (supplier.totalDue || 0).toLocaleString('bn-BD') : (supplier.totalDue || 0)}
                      </div>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {supplier.totalDue > 0 && (
                          <button onClick={() => openPaymentModal(supplier)} title={t('make_payment')} className="p-2 text-gray-400 dark:text-slate-500 hover:text-green-600 dark:hover:text-green-400 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors">
                            <SendHorizonal size={18} />
                          </button>
                        )}
                        <button onClick={() => openEditModal(supplier)} title={t('edit')} className="p-2 text-gray-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">
                          <Edit2 size={18} />
                        </button>
                        <button onClick={() => handleDelete(supplier.id)} title={t('delete')} className="p-2 text-gray-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-gray-100 dark:border-slate-700">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">{editingSupplier ? t('edit_supplier') : t('add_new_supplier')}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 text-2xl leading-none">&times;</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('supplier_name_req')}</label>
                <input required type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('phone')}</label>
                <input type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('address')}</label>
                <input type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              </div>
              
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('initial_due')}</label>
                <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={formData.totalDue} onChange={e => setFormData({...formData, totalDue: Number(e.target.value)})} />
              </div>

              <div className="pt-4 border-t border-gray-100 dark:border-slate-700">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">{t('record_new_purchase_optional')}</h3>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('purchase_amount_req')}</label>
                    <input type="number" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={purchaseData.amount} onChange={e => setPurchaseData({...purchaseData, amount: e.target.value})} placeholder="0.00" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('payment_method')}</label>
                    <select className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={purchaseData.paymentMethod} onChange={e => setPurchaseData({...purchaseData, paymentMethod: e.target.value})}>
                      <option value="cash">{t('cash')}</option>
                      <option value="bkash">{t('bkash_nagad')}</option>
                      <option value="bank">{t('bank_transfer')}</option>
                      <option value="check">{t('check')}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('note')}</label>
                    <input type="text" className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" value={purchaseData.note} onChange={e => setPurchaseData({...purchaseData, note: e.target.value})} placeholder={t('purchase_note_placeholder')} />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors">
                  {t('cancel')}
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-colors shadow-sm">
                  {editingSupplier ? t('update') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPaymentModal && selectedSupplierForPayment && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-gray-100 dark:border-slate-700">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <SendHorizonal className="text-indigo-600 dark:text-indigo-400" /> {t('make_payment')}
              </h2>
              <button onClick={() => !processingPayment && setShowPaymentModal(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handlePaymentSubmit} className="p-6 space-y-4">
              <div className="bg-indigo-50 dark:bg-indigo-900/30 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/50 mb-4">
                <p className="text-sm text-indigo-900 dark:text-indigo-100 font-medium">{selectedSupplierForPayment.name}</p>
                <p className="text-xs text-indigo-700 dark:text-indigo-300">{selectedSupplierForPayment.phone}</p>
                <div className="mt-2 pt-2 border-t border-indigo-200 dark:border-indigo-900/50 flex justify-between items-center">
                  <span className="text-sm font-medium text-indigo-900 dark:text-indigo-100">{t('current_payable')}</span>
                  <span className="text-lg font-bold text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? selectedSupplierForPayment.totalDue.toLocaleString('bn-BD') : selectedSupplierForPayment.totalDue}</span>
                </div>
              </div>

              {paymentError && (
                <div className="p-3 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg border border-red-100 dark:border-red-900/50">
                  {paymentError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('amount_paid_req')}</label>
                <input 
                  required 
                  type="number" 
                  step="0.01"
                  max={selectedSupplierForPayment.totalDue}
                  className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" 
                  value={paymentData.amount} 
                  onChange={e => setPaymentData({...paymentData, amount: e.target.value})} 
                  placeholder={`Max: ৳${selectedSupplierForPayment.totalDue}`}
                />
              </div>
              
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('payment_method')}</label>
                <select 
                  className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" 
                  value={paymentData.paymentMethod} 
                  onChange={e => setPaymentData({...paymentData, paymentMethod: e.target.value})}
                >
                  <option value="cash">{t('cash')}</option>
                  <option value="bkash">{t('bkash_nagad')}</option>
                  <option value="bank">{t('bank_transfer')}</option>
                  <option value="check">{t('check')}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('note_optional')}</label>
                <input 
                  type="text" 
                  className="w-full p-2.5 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white" 
                  value={paymentData.note} 
                  onChange={e => setPaymentData({...paymentData, note: e.target.value})} 
                  placeholder={t('note_placeholder_supplier')}
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
                <button 
                  type="button" 
                  onClick={() => setShowPaymentModal(false)} 
                  disabled={processingPayment}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-600 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  {t('cancel')}
                </button>
                <button 
                  type="submit" 
                  disabled={processingPayment || !paymentData.amount}
                  className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-sm"
                >
                  {processingPayment ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('processing')}
                    </>
                  ) : t('confirm_payment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
