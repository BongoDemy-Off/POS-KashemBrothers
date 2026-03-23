import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, getDocs, orderBy, where } from 'firebase/firestore';
import { db } from '../firebase';
import { Search, Filter, Eye, Download, History, Calendar, DollarSign, FileText, CreditCard, ChevronLeft, ChevronRight, X, Loader2 } from 'lucide-react';
import { format, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLanguage } from '../context/LanguageContext';

export default function SalesHistory() {
  const { t, currentLang } = useLanguage();
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [dateRange, setDateRange] = useState({
    from: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    to: format(endOfMonth(new Date()), 'yyyy-MM-dd')
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  // Modal
  const [selectedSale, setSelectedSale] = useState<any>(null);

  useEffect(() => {
    fetchSales();
  }, [dateRange]);

  const fetchSales = async () => {
    setLoading(true);
    try {
      // Fetch sales within date range
      // Note: Firestore requires an index for orderBy and where on different fields.
      // We'll fetch within date range and sort client-side if needed, or just fetch all and filter.
      // Since date is stored as ISO string in 'createdAt', we can do a range query.
      const q = query(
        collection(db, 'sales'),
        where('date', '>=', dateRange.from + 'T00:00:00.000Z'),
        where('date', '<=', dateRange.to + 'T23:59:59.999Z')
      );
      const snap = await getDocs(q);
      const salesData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Sort descending by date
      salesData.sort((a: any, b: any) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
      
      setSales(salesData);
    } catch (error) {
      console.error("Error fetching sales:", error);
    } finally {
      setLoading(false);
    }
  };

  const filteredSales = useMemo(() => {
    return sales.filter(sale => {
      // Search
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch = 
        (sale.customerName && sale.customerName.toLowerCase().includes(searchLower)) ||
        sale.id.slice(-6).toLowerCase().includes(searchLower);
      
      // Payment Method
      const matchesMethod = paymentMethod === 'all' || sale.paymentMethod === paymentMethod;
      
      // Status
      const isDue = sale.due > 0;
      const matchesStatus = status === 'all' || 
        (status === 'paid' && !isDue) || 
        (status === 'due' && isDue);
        
      // Type
      const matchesType = type === 'all' || sale.type === type;

      return matchesSearch && matchesMethod && matchesStatus && matchesType;
    });
  }, [sales, searchQuery, paymentMethod, status, type]);

  // Pagination logic
  const totalPages = Math.ceil(filteredSales.length / itemsPerPage);
  const paginatedSales = filteredSales.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, paymentMethod, status, type, dateRange]);

  // Summaries
  const summary = useMemo(() => {
    return filteredSales.reduce((acc, sale) => {
      acc.totalSales += (sale.total || 0);
      acc.totalCollected += (sale.paid || 0);
      acc.totalDue += (sale.due || 0);
      acc.transactions += 1;
      return acc;
    }, { totalSales: 0, totalCollected: 0, totalDue: 0, transactions: 0 });
  }, [filteredSales]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(20);
    doc.text("M/S Kashem Brothers — Sales Report", 14, 22);
    
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Date Range: ${dateRange.from} to ${dateRange.to}`, 14, 30);
    
    // Summary
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text(`Total Sales: BDT ${summary.totalSales.toFixed(2)}`, 14, 40);
    doc.text(`Total Collected: BDT ${summary.totalCollected.toFixed(2)}`, 14, 46);
    doc.text(`Total Due: BDT ${summary.totalDue.toFixed(2)}`, 100, 40);
    doc.text(`Transactions: ${summary.transactions}`, 100, 46);

    // Table
    const tableData = filteredSales.map(sale => [
      sale.id.slice(-6).toUpperCase(),
      format(new Date(sale.date || sale.createdAt), 'dd MMM yyyy, hh:mm a'),
      sale.customerName || 'Walk-in',
      sale.items?.length || 0,
      `BDT ${sale.total?.toFixed(2) || '0.00'}`,
      `BDT ${sale.paid?.toFixed(2) || '0.00'}`,
      `BDT ${sale.due?.toFixed(2) || '0.00'}`,
      sale.paymentMethod || 'N/A',
      sale.type || 'retail'
    ]);

    autoTable(doc, {
      startY: 55,
      head: [['Invoice #', 'Date', 'Customer', 'Items', 'Total', 'Paid', 'Due', 'Method', 'Type']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [79, 70, 229] }, // Indigo 600
      styles: { fontSize: 8 },
    });

    doc.save(`Sales_Report_${dateRange.from}_to_${dateRange.to}.pdf`);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <History className="text-indigo-600 dark:text-indigo-400" /> {t('sales_history')}
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">{t('view_manage_past_transactions')}</p>
        </div>
        <button 
          onClick={handleExportPDF}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-lg hover:from-indigo-700 hover:to-violet-700 transition shadow-sm hover:shadow"
        >
          <Download size={18} />
          {t('export_pdf')}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-indigo-500">
          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center shrink-0 ring-4 ring-indigo-50/50 dark:ring-indigo-900/20">
            <DollarSign size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('total_sales')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">৳{currentLang === 'bn' ? summary.totalSales.toLocaleString('bn-BD') : summary.totalSales.toLocaleString()}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-green-500">
          <div className="w-12 h-12 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl flex items-center justify-center shrink-0 ring-4 ring-green-50/50 dark:ring-green-900/10">
            <CreditCard size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('total_collected')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">৳{currentLang === 'bn' ? summary.totalCollected.toLocaleString('bn-BD') : summary.totalCollected.toLocaleString()}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-red-500">
          <div className="w-12 h-12 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl flex items-center justify-center shrink-0 ring-4 ring-red-50/50 dark:ring-red-900/10">
            <FileText size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('total_due')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">৳{currentLang === 'bn' ? summary.totalDue.toLocaleString('bn-BD') : summary.totalDue.toLocaleString()}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-4 hover:shadow-md transition-shadow border-t-4 border-t-blue-500">
          <div className="w-12 h-12 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center shrink-0 ring-4 ring-blue-50/50 dark:ring-blue-900/10">
            <History size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{t('transactions')}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{currentLang === 'bn' ? summary.transactions.toLocaleString('bn-BD') : summary.transactions}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 space-y-4 hover:shadow-md transition-shadow">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500" size={18} />
            <input 
              type="text"
              placeholder={t('search_customer_invoice')}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          
          <div className="flex items-center gap-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2">
            <Calendar size={18} className="text-gray-400 dark:text-slate-500 shrink-0" />
            <input 
              type="date" 
              className="bg-transparent border-none outline-none text-sm w-full dark:text-white dark:scheme-dark"
              value={dateRange.from}
              onChange={(e) => setDateRange({...dateRange, from: e.target.value})}
            />
            <span className="text-gray-400 dark:text-slate-500">-</span>
            <input 
              type="date" 
              className="bg-transparent border-none outline-none text-sm w-full dark:text-white dark:scheme-dark"
              value={dateRange.to}
              onChange={(e) => setDateRange({...dateRange, to: e.target.value})}
            />
          </div>

          <select 
            className="w-full p-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="all">{t('all_methods')}</option>
            <option value="cash">{t('cash')}</option>
            <option value="bkash">{t('bkash_nagad')}</option>
            <option value="bank">{t('bank_transfer')}</option>
            <option value="check">{t('check')}</option>
          </select>

          <select 
            className="w-full p-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">{t('all_status')}</option>
            <option value="paid">{t('paid')}</option>
            <option value="due">{t('due')}</option>
          </select>

          <select 
            className="w-full p-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm dark:text-white lg:col-span-1"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="all">{t('all_types')}</option>
            <option value="retail">{t('retail')}</option>
            <option value="wholesale">{t('wholesale')}</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-xs uppercase tracking-wider">
                <th className="p-4 font-medium">{t('invoice')}</th>
                <th className="p-4 font-medium">{t('date_time')}</th>
                <th className="p-4 font-medium">{t('customer')}</th>
                <th className="p-4 font-medium text-center">{t('items')}</th>
                <th className="p-4 font-medium text-right">{t('total')}</th>
                <th className="p-4 font-medium text-right">{t('paid')}</th>
                <th className="p-4 font-medium text-right">{t('due')}</th>
                <th className="p-4 font-medium text-center">{t('payment_method')}</th>
                <th className="p-4 font-medium text-center">{t('type')}</th>
                <th className="p-4 font-medium text-center">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-gray-500 dark:text-slate-400">
                    <div className="flex flex-col justify-center items-center gap-2">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                      <span>{t('loading_sales_history')}</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedSales.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_sales_matching_filters')}</td>
                </tr>
              ) : (
                paginatedSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                    <td className="p-4 font-mono text-indigo-600 dark:text-indigo-400 font-medium">{sale.id.slice(-6).toUpperCase()}</td>
                    <td className="p-4 text-gray-600 dark:text-slate-300">
                      {currentLang === 'bn' ? new Date(sale.date || sale.createdAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' }) : format(new Date(sale.date || sale.createdAt), 'dd MMM yyyy')}
                      <div className="text-xs text-gray-400 dark:text-slate-500">{currentLang === 'bn' ? new Date(sale.date || sale.createdAt).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }) : format(new Date(sale.date || sale.createdAt), 'hh:mm a')}</div>
                    </td>
                    <td className="p-4 font-medium text-gray-900 dark:text-white">{sale.customerName || t('walkin_customer')}</td>
                    <td className="p-4 text-center text-gray-600 dark:text-slate-300">{currentLang === 'bn' ? (sale.items?.length || 0).toLocaleString('bn-BD') : (sale.items?.length || 0)} {t('items')}</td>
                    <td className="p-4 text-right font-medium text-gray-900 dark:text-white">৳{currentLang === 'bn' ? (sale.total || 0).toLocaleString('bn-BD') : (sale.total || 0).toLocaleString()}</td>
                    <td className="p-4 text-right text-green-600 dark:text-green-400 font-medium">৳{currentLang === 'bn' ? (sale.paid || 0).toLocaleString('bn-BD') : (sale.paid || 0).toLocaleString()}</td>
                    <td className={`p-4 text-right font-bold ${sale.due > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-400 dark:text-slate-500'}`}>
                      ৳{currentLang === 'bn' ? (sale.due || 0).toLocaleString('bn-BD') : (sale.due || 0).toLocaleString()}
                    </td>
                    <td className="p-4 text-center">
                      <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 capitalize">
                        {t(sale.paymentMethod) || 'N/A'}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium capitalize ${sale.type === 'wholesale' ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-400' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'}`}>
                        {t(sale.type) || t('retail')}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <button 
                        onClick={() => setSelectedSale(sale)}
                        className="p-1.5 text-gray-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors"
                        title={t('view_details')}
                      >
                        <Eye size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="p-4 border-t border-gray-100 dark:border-slate-700 flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-slate-400">
              {t('showing')} <span className="font-medium text-gray-900 dark:text-white">{currentLang === 'bn' ? ((currentPage - 1) * itemsPerPage + 1).toLocaleString('bn-BD') : ((currentPage - 1) * itemsPerPage + 1)}</span> {t('to')} <span className="font-medium text-gray-900 dark:text-white">{currentLang === 'bn' ? Math.min(currentPage * itemsPerPage, filteredSales.length).toLocaleString('bn-BD') : Math.min(currentPage * itemsPerPage, filteredSales.length)}</span> {t('of')} <span className="font-medium text-gray-900 dark:text-white">{currentLang === 'bn' ? filteredSales.length.toLocaleString('bn-BD') : filteredSales.length}</span> {t('results')}
            </p>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-600 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-medium text-gray-700 dark:text-slate-300 px-2">
                {t('page')} {currentLang === 'bn' ? currentPage.toLocaleString('bn-BD') : currentPage} {t('of')} {currentLang === 'bn' ? totalPages.toLocaleString('bn-BD') : totalPages}
              </span>
              <button 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-600 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sale Detail Modal */}
      {selectedSale && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-100 dark:border-slate-700">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('invoice')} #{selectedSale.id.slice(-6).toUpperCase()}</h2>
                <p className="text-sm text-gray-500 dark:text-slate-400">{currentLang === 'bn' ? new Date(selectedSale.date || selectedSale.createdAt).toLocaleString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : format(new Date(selectedSale.date || selectedSale.createdAt), 'dd MMM yyyy, hh:mm a')}</p>
              </div>
              <button onClick={() => setSelectedSale(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors">
                <X size={24} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-gray-50 dark:bg-slate-900/50 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                  <p className="text-gray-500 dark:text-slate-400 mb-1">{t('customer')}</p>
                  <p className="font-medium text-gray-900 dark:text-white">{selectedSale.customerName || t('walkin_customer')}</p>
                  {selectedSale.customerPhone && <p className="text-gray-600 dark:text-slate-400">{currentLang === 'bn' ? selectedSale.customerPhone.replace(/\d/g, (d: string) => '০১২৩৪৫৬৭৮৯'[parseInt(d)]) : selectedSale.customerPhone}</p>}
                </div>
                <div className="bg-gray-50 dark:bg-slate-900/50 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                  <p className="text-gray-500 dark:text-slate-400 mb-1">{t('sale_info')}</p>
                  <p className="font-medium text-gray-900 dark:text-white capitalize">{t('type')}: {t(selectedSale.type) || t('retail')}</p>
                  <p className="text-gray-600 dark:text-slate-400 capitalize">{t('payment_method')}: {t(selectedSale.paymentMethod) || 'N/A'}</p>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">{t('items')}</h3>
                <div className="border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 dark:bg-slate-900/50 text-gray-600 dark:text-slate-400 font-medium border-b border-gray-200 dark:border-slate-700">
                      <tr>
                        <th className="px-4 py-2">{t('item')}</th>
                        <th className="px-4 py-2 text-center">{t('qty')}</th>
                        <th className="px-4 py-2 text-right">{t('price')}</th>
                        <th className="px-4 py-2 text-right">{t('total')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                      {selectedSale.items?.map((item: any, idx: number) => (
                        <tr key={idx} className="bg-white dark:bg-slate-800">
                          <td className="px-4 py-2 font-medium text-gray-900 dark:text-white">{item.name}</td>
                          <td className="px-4 py-2 text-center text-gray-600 dark:text-slate-300">{currentLang === 'bn' ? item.qty.toLocaleString('bn-BD') : item.qty}</td>
                          <td className="px-4 py-2 text-right text-gray-600 dark:text-slate-300">৳{currentLang === 'bn' ? item.price.toLocaleString('bn-BD') : item.price}</td>
                          <td className="px-4 py-2 text-right text-gray-900 dark:text-white">৳{currentLang === 'bn' ? item.total.toLocaleString('bn-BD') : item.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-64 space-y-2 text-sm">
                  <div className="flex justify-between text-gray-600 dark:text-slate-400">
                    <span>{t('subtotal')}:</span>
                    <span>৳{currentLang === 'bn' ? (selectedSale.subtotal || 0).toLocaleString('bn-BD') : (selectedSale.subtotal || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-gray-600 dark:text-slate-400">
                    <span>{t('discount')}:</span>
                    <span>৳{currentLang === 'bn' ? (selectedSale.discount || 0).toLocaleString('bn-BD') : (selectedSale.discount || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between font-bold text-gray-900 dark:text-white text-base pt-2 border-t border-gray-200 dark:border-slate-700">
                    <span>{t('total')}:</span>
                    <span>৳{currentLang === 'bn' ? (selectedSale.total || 0).toLocaleString('bn-BD') : (selectedSale.total || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-green-600 dark:text-green-400 font-medium pt-2">
                    <span>{t('paid')}:</span>
                    <span>৳{currentLang === 'bn' ? (selectedSale.paid || 0).toLocaleString('bn-BD') : (selectedSale.paid || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-red-600 dark:text-red-400 font-bold">
                    <span>{t('due')}:</span>
                    <span>৳{currentLang === 'bn' ? (selectedSale.due || 0).toLocaleString('bn-BD') : (selectedSale.due || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>
              
              <div className="text-xs text-gray-400 dark:text-slate-500 pt-4 border-t border-gray-100 dark:border-slate-700 flex justify-between">
                <span>{t('created_by')}: {selectedSale.createdBy || t('unknown')}</span>
                <span>{t('sell_from')}: {t(selectedSale.sellFrom) || t('shop')}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
