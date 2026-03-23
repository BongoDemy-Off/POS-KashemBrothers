import { useState, useEffect } from 'react';
import { collection, query, getDocs, where } from 'firebase/firestore';
import { db } from '../firebase';
import { startOfDay, endOfDay, startOfMonth, endOfMonth, format } from 'date-fns';
import { FileText, Download, Calendar, Loader2 } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLanguage } from '../context/LanguageContext';

export default function Reports() {
  const { t, currentLang } = useLanguage();
  const [reportType, setReportType] = useState('daily_sales');
  const [dateRange, setDateRange] = useState('today');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchReport = async () => {
    setLoading(true);
    setData([]);
    try {
      const today = new Date();
      let start = startOfDay(today).toISOString();
      let end = endOfDay(today).toISOString();

      if (dateRange === 'month') {
        start = startOfMonth(today).toISOString();
        end = endOfMonth(today).toISOString();
      }

      if (reportType === 'daily_sales' || reportType === 'monthly_sales') {
        const q = query(collection(db, 'sales'), where('date', '>=', start), where('date', '<=', end));
        const snap = await getDocs(q);
        setData(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      } else if (reportType === 'payment_methods') {
        const q = query(collection(db, 'sales'), where('date', '>=', start), where('date', '<=', end));
        const snap = await getDocs(q);
        const sales = snap.docs.map(d => d.data());
        
        const aggregated = sales.reduce((acc: any, sale: any) => {
          const method = sale.paymentMethod || 'Unknown';
          if (!acc[method]) {
            acc[method] = { method, count: 0, total: 0, paid: 0, due: 0 };
          }
          acc[method].count += 1;
          acc[method].total += (sale.total || 0);
          acc[method].paid += (sale.paid || 0);
          acc[method].due += (sale.due || 0);
          return acc;
        }, {});
        
        setData(Object.values(aggregated));
      } else if (reportType === 'payments') {
        const q = query(collection(db, 'payments'), where('date', '>=', start), where('date', '<=', end));
        const snap = await getDocs(q);
        setData(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      } else if (reportType === 'stock') {
        const q = query(collection(db, 'products'));
        const snap = await getDocs(q);
        setData(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } else if (reportType === 'due') {
        const cSnap = await getDocs(query(collection(db, 'customers')));
        const sSnap = await getDocs(query(collection(db, 'suppliers')));
        
        const custDues = cSnap.docs.map(d => ({ id: d.id, type: 'Customer Receivable', name: d.data().name, amount: d.data().totalDue || 0 })).filter(d => d.amount > 0);
        const suppDues = sSnap.docs.map(d => ({ id: d.id, type: 'Supplier Payable', name: d.data().name, amount: d.data().totalDue || 0 })).filter(d => d.amount > 0);
        
        setData([...custDues, ...suppDues]);
      } else if (reportType === 'transfers') {
        const q = query(collection(db, 'stockTransfers'), where('date', '>=', start), where('date', '<=', end));
        const snap = await getDocs(q);
        setData(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      }
    } catch (error) {
      console.error("Error fetching report:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType, dateRange]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    
    // Add title
    doc.setFontSize(18);
    doc.text('M/S Kashem Brothers', 14, 22);
    doc.setFontSize(12);
    doc.text(`${reportType.replace('_', ' ').toUpperCase()} REPORT`, 14, 30);
    doc.setFontSize(10);
    doc.text(`Generated on: ${format(new Date(), 'PPpp')}`, 14, 36);

    let head: string[][] = [];
    let body: any[][] = [];

    if (reportType === 'daily_sales' || reportType === 'monthly_sales') {
      head = [['Date', 'Customer', 'Type', 'Method', 'Total', 'Paid', 'Due']];
      body = data.map(sale => [
        new Date(sale.date).toLocaleString(),
        sale.customerName,
        sale.type,
        sale.paymentMethod || 'N/A',
        `Tk ${sale.total}`,
        `Tk ${sale.paid}`,
        `Tk ${sale.due}`
      ]);
      body.push([
        'TOTAL', '', '', '', 
        `Tk ${data.reduce((sum, s) => sum + s.total, 0)}`,
        `Tk ${data.reduce((sum, s) => sum + s.paid, 0)}`,
        `Tk ${data.reduce((sum, s) => sum + s.due, 0)}`
      ]);
    } else if (reportType === 'payment_methods') {
      head = [['Payment Method', 'Transactions', 'Total Sales', 'Total Paid', 'Total Due']];
      body = data.map(d => [
        d.method.toUpperCase(),
        d.count,
        `Tk ${d.total}`,
        `Tk ${d.paid}`,
        `Tk ${d.due}`
      ]);
      body.push([
        'TOTAL',
        data.reduce((sum, d) => sum + d.count, 0),
        `Tk ${data.reduce((sum, d) => sum + d.total, 0)}`,
        `Tk ${data.reduce((sum, d) => sum + d.paid, 0)}`,
        `Tk ${data.reduce((sum, d) => sum + d.due, 0)}`
      ]);
    } else if (reportType === 'payments') {
      head = [['Date', 'Type', 'Entity Name', 'Amount', 'Method']];
      body = data.map(p => [
        new Date(p.date).toLocaleString(),
        p.type === 'customer_received' ? 'Customer Received' : 'Supplier Paid',
        p.entityName,
        `Tk ${p.amount}`,
        p.method.toUpperCase()
      ]);
      body.push([
        'TOTAL', '', '', 
        `Tk ${data.reduce((sum, p) => sum + p.amount, 0)}`, ''
      ]);
    } else if (reportType === 'stock') {
      head = [['Product', 'Category', 'Shop', 'Godown 1', 'Godown 2', 'Total Stock']];
      body = data.map(p => [
        p.name,
        p.category,
        p.stockShop || 0,
        p.stockGodown1 || 0,
        p.stockGodown2 || 0,
        (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0)
      ]);
      body.push([
        'TOTAL', '',
        data.reduce((sum, p) => sum + (p.stockShop || 0), 0),
        data.reduce((sum, p) => sum + (p.stockGodown1 || 0), 0),
        data.reduce((sum, p) => sum + (p.stockGodown2 || 0), 0),
        data.reduce((sum, p) => sum + (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0), 0)
      ]);
    } else if (reportType === 'due') {
      head = [['Type', 'Name', 'Amount Due']];
      body = data.map(d => [
        d.type,
        d.name,
        `Tk ${d.amount}`
      ]);
      body.push([
        'Total Receivable', '', 
        `Tk ${data.filter(d => d.type.includes('Receivable')).reduce((sum, d) => sum + d.amount, 0)}`
      ]);
      body.push([
        'Total Payable', '', 
        `Tk ${data.filter(d => d.type.includes('Payable')).reduce((sum, d) => sum + d.amount, 0)}`
      ]);
    } else if (reportType === 'transfers') {
      head = [['Date', 'Product', 'From', 'To', 'Qty']];
      body = data.map(t => [
        new Date(t.date).toLocaleString(),
        t.productName,
        t.fromLocation,
        t.toLocation,
        t.quantity
      ]);
    }

    autoTable(doc, {
      startY: 40,
      head: head,
      body: body,
      theme: 'grid',
      headStyles: { fillColor: [79, 70, 229] } // Indigo 600
    });

    doc.save(`${reportType}_report.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('reports')}</h1>
        <div className="flex gap-2">
          <button 
            onClick={handleExportPDF}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition"
          >
            <Download size={20} />
            {t('export_pdf')}
          </button>
          <button 
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-lg hover:from-indigo-700 hover:to-violet-700 transition shadow-sm hover:shadow"
          >
            <FileText size={20} />
            {t('print')}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-6 print:hidden hover:shadow-md transition-shadow">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('report_type')}</label>
            <select 
              className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
              value={reportType}
              onChange={e => setReportType(e.target.value)}
            >
              <option value="daily_sales">{t('sales_report')}</option>
              <option value="payment_methods">{t('sales_by_payment_method')}</option>
              <option value="payments">{t('all_recorded_payments')}</option>
              <option value="stock">{t('stock_report')}</option>
              <option value="due">{t('due_report')}</option>
              <option value="transfers">{t('godown_transfers')}</option>
            </select>
          </div>
          
          {(reportType === 'daily_sales' || reportType === 'transfers' || reportType === 'payment_methods' || reportType === 'payments') && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('date_range')}</label>
              <select 
                className="w-full p-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
                value={dateRange}
                onChange={e => setDateRange(e.target.value)}
              >
                <option value="today">{t('today')}</option>
                <option value="month">{t('this_month')}</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Report Content */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden print:shadow-none print:border-none hover:shadow-md transition-shadow">
        <div className="p-6 border-b border-gray-100 dark:border-slate-700 text-center hidden print:block">
          <h2 className="text-2xl font-bold dark:text-white">M/S Kashem Brothers</h2>
          <p className="text-gray-500 dark:text-slate-400 capitalize">{t(reportType)}</p>
          <p className="text-sm text-gray-400 dark:text-slate-500">{currentLang === 'bn' ? new Date().toLocaleDateString('bn-BD', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: 'numeric' }) : format(new Date(), 'PPpp')}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            {reportType === 'daily_sales' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('date')}</th>
                    <th className="p-4 font-medium">{t('customer')}</th>
                    <th className="p-4 font-medium">{t('type')}</th>
                    <th className="p-4 font-medium">{t('payment_method')}</th>
                    <th className="p-4 font-medium text-right">{t('total')}</th>
                    <th className="p-4 font-medium text-right">{t('paid')}</th>
                    <th className="p-4 font-medium text-right">{t('due')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={7} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_sales')}</td></tr> :
                   data.map(sale => (
                    <tr key={sale.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 text-sm text-gray-900 dark:text-white">{currentLang === 'bn' ? new Date(sale.date).toLocaleString('bn-BD') : new Date(sale.date).toLocaleString()}</td>
                      <td className="p-4 text-gray-900 dark:text-white">{sale.customerName}</td>
                      <td className="p-4 text-gray-900 dark:text-white capitalize">{t(sale.type)}</td>
                      <td className="p-4 text-gray-900 dark:text-white capitalize">{t(sale.paymentMethod) || 'N/A'}</td>
                      <td className="p-4 text-right font-medium text-gray-900 dark:text-white">৳{currentLang === 'bn' ? sale.total.toLocaleString('bn-BD') : sale.total}</td>
                      <td className="p-4 text-right text-green-600 dark:text-green-400">৳{currentLang === 'bn' ? sale.paid.toLocaleString('bn-BD') : sale.paid}</td>
                      <td className="p-4 text-right text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? sale.due.toLocaleString('bn-BD') : sale.due}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                    <td colSpan={4} className="p-4 text-right font-bold">{t('total')}:</td>
                    <td className="p-4 text-right">৳{currentLang === 'bn' ? data.reduce((sum, s) => sum + s.total, 0).toLocaleString('bn-BD') : data.reduce((sum, s) => sum + s.total, 0)}</td>
                    <td className="p-4 text-right text-green-600 dark:text-green-400">৳{currentLang === 'bn' ? data.reduce((sum, s) => sum + s.paid, 0).toLocaleString('bn-BD') : data.reduce((sum, s) => sum + s.paid, 0)}</td>
                    <td className="p-4 text-right text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? data.reduce((sum, s) => sum + s.due, 0).toLocaleString('bn-BD') : data.reduce((sum, s) => sum + s.due, 0)}</td>
                  </tr>
                </tbody>
              </>
            )}

            {reportType === 'payment_methods' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('payment_method')}</th>
                    <th className="p-4 font-medium text-right">{t('transactions')}</th>
                    <th className="p-4 font-medium text-right">{t('total_sales')}</th>
                    <th className="p-4 font-medium text-right">{t('total_paid')}</th>
                    <th className="p-4 font-medium text-right">{t('total_due')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_data_found')}</td></tr> :
                   data.map((d, i) => (
                    <tr key={i} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 font-medium text-gray-900 dark:text-white capitalize">{t(d.method)}</td>
                      <td className="p-4 text-right text-gray-900 dark:text-white">{currentLang === 'bn' ? d.count.toLocaleString('bn-BD') : d.count}</td>
                      <td className="p-4 text-right font-medium text-gray-900 dark:text-white">৳{currentLang === 'bn' ? d.total.toLocaleString('bn-BD') : d.total}</td>
                      <td className="p-4 text-right text-green-600 dark:text-green-400">৳{currentLang === 'bn' ? d.paid.toLocaleString('bn-BD') : d.paid}</td>
                      <td className="p-4 text-right text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? d.due.toLocaleString('bn-BD') : d.due}</td>
                    </tr>
                  ))}
                  {data.length > 0 && (
                    <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                      <td className="p-4 text-right font-bold">{t('total')}:</td>
                      <td className="p-4 text-right">{currentLang === 'bn' ? data.reduce((sum, d) => sum + d.count, 0).toLocaleString('bn-BD') : data.reduce((sum, d) => sum + d.count, 0)}</td>
                      <td className="p-4 text-right">৳{currentLang === 'bn' ? data.reduce((sum, d) => sum + d.total, 0).toLocaleString('bn-BD') : data.reduce((sum, d) => sum + d.total, 0)}</td>
                      <td className="p-4 text-right text-green-600 dark:text-green-400">৳{currentLang === 'bn' ? data.reduce((sum, d) => sum + d.paid, 0).toLocaleString('bn-BD') : data.reduce((sum, d) => sum + d.paid, 0)}</td>
                      <td className="p-4 text-right text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? data.reduce((sum, d) => sum + d.due, 0).toLocaleString('bn-BD') : data.reduce((sum, d) => sum + d.due, 0)}</td>
                    </tr>
                  )}
                </tbody>
              </>
            )}

            {reportType === 'payments' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('date')}</th>
                    <th className="p-4 font-medium">{t('type')}</th>
                    <th className="p-4 font-medium">{t('entity_name')}</th>
                    <th className="p-4 font-medium text-right">{t('amount')}</th>
                    <th className="p-4 font-medium text-right">{t('payment_method')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_payments_found')}</td></tr> :
                   data.map(p => (
                    <tr key={p.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 text-sm text-gray-900 dark:text-white">{currentLang === 'bn' ? new Date(p.date).toLocaleString('bn-BD') : new Date(p.date).toLocaleString()}</td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.type === 'customer_received' ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'}`}>
                          {p.type === 'customer_received' ? t('customer_received') : t('supplier_paid')}
                        </span>
                      </td>
                      <td className="p-4 font-medium text-gray-900 dark:text-white">{p.entityName}</td>
                      <td className="p-4 text-right font-bold text-indigo-600 dark:text-indigo-400">৳{currentLang === 'bn' ? p.amount.toLocaleString('bn-BD') : p.amount}</td>
                      <td className="p-4 text-right text-gray-900 dark:text-white capitalize">{t(p.method)}</td>
                    </tr>
                  ))}
                  {data.length > 0 && (
                    <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                      <td colSpan={3} className="p-4 text-right font-bold">{t('total')}:</td>
                      <td className="p-4 text-right text-indigo-600 dark:text-indigo-400">৳{currentLang === 'bn' ? data.reduce((sum, p) => sum + p.amount, 0).toLocaleString('bn-BD') : data.reduce((sum, p) => sum + p.amount, 0)}</td>
                      <td className="p-4"></td>
                    </tr>
                  )}
                </tbody>
              </>
            )}

            {reportType === 'stock' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('product')}</th>
                    <th className="p-4 font-medium">{t('category')}</th>
                    <th className="p-4 font-medium text-right">{t('shop')}</th>
                    <th className="p-4 font-medium text-right">{t('godown_1')}</th>
                    <th className="p-4 font-medium text-right">{t('godown_2')}</th>
                    <th className="p-4 font-medium text-right">{t('total_stock')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={6} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_products_found')}</td></tr> :
                   data.map(p => (
                    <tr key={p.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 font-medium text-gray-900 dark:text-white">{p.name}</td>
                      <td className="p-4 text-gray-900 dark:text-white">{t(p.category)}</td>
                      <td className="p-4 text-right text-gray-900 dark:text-white">{currentLang === 'bn' ? (p.stockShop || 0).toLocaleString('bn-BD') : (p.stockShop || 0)}</td>
                      <td className="p-4 text-right text-gray-900 dark:text-white">{currentLang === 'bn' ? (p.stockGodown1 || 0).toLocaleString('bn-BD') : (p.stockGodown1 || 0)}</td>
                      <td className="p-4 text-right text-gray-900 dark:text-white">{currentLang === 'bn' ? (p.stockGodown2 || 0).toLocaleString('bn-BD') : (p.stockGodown2 || 0)}</td>
                      <td className="p-4 text-right font-bold text-indigo-600 dark:text-indigo-400">{currentLang === 'bn' ? ((p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0)).toLocaleString('bn-BD') : ((p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0))}</td>
                    </tr>
                  ))}
                  {data.length > 0 && (
                    <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                      <td colSpan={2} className="p-4 text-right font-bold">{t('total')}:</td>
                      <td className="p-4 text-right">{currentLang === 'bn' ? data.reduce((sum, p) => sum + (p.stockShop || 0), 0).toLocaleString('bn-BD') : data.reduce((sum, p) => sum + (p.stockShop || 0), 0)}</td>
                      <td className="p-4 text-right">{currentLang === 'bn' ? data.reduce((sum, p) => sum + (p.stockGodown1 || 0), 0).toLocaleString('bn-BD') : data.reduce((sum, p) => sum + (p.stockGodown1 || 0), 0)}</td>
                      <td className="p-4 text-right">{currentLang === 'bn' ? data.reduce((sum, p) => sum + (p.stockGodown2 || 0), 0).toLocaleString('bn-BD') : data.reduce((sum, p) => sum + (p.stockGodown2 || 0), 0)}</td>
                      <td className="p-4 text-right text-indigo-600 dark:text-indigo-400">{currentLang === 'bn' ? data.reduce((sum, p) => sum + (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0), 0).toLocaleString('bn-BD') : data.reduce((sum, p) => sum + (p.stockShop || 0) + (p.stockGodown1 || 0) + (p.stockGodown2 || 0), 0)}</td>
                    </tr>
                  )}
                </tbody>
              </>
            )}

            {reportType === 'due' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('type')}</th>
                    <th className="p-4 font-medium">{t('name')}</th>
                    <th className="p-4 font-medium text-right">{t('amount_due')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={3} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={3} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_dues_found')}</td></tr> :
                   data.map((d, i) => (
                    <tr key={i} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 font-medium text-gray-900 dark:text-white">{t(d.type.toLowerCase().replace(' ', '_')) || d.type}</td>
                      <td className="p-4 text-gray-900 dark:text-white">{d.name}</td>
                      <td className={`p-4 text-right font-bold ${d.type.includes('Receivable') ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>৳{currentLang === 'bn' ? d.amount.toLocaleString('bn-BD') : d.amount}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                    <td colSpan={2} className="p-4 text-right font-bold">{t('total_receivable')}:</td>
                    <td className="p-4 text-right text-green-600 dark:text-green-400">৳{currentLang === 'bn' ? data.filter(d => d.type.includes('Receivable')).reduce((sum, d) => sum + d.amount, 0).toLocaleString('bn-BD') : data.filter(d => d.type.includes('Receivable')).reduce((sum, d) => sum + d.amount, 0)}</td>
                  </tr>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 font-bold text-gray-900 dark:text-white">
                    <td colSpan={2} className="p-4 text-right font-bold">{t('total_payable')}:</td>
                    <td className="p-4 text-right text-red-600 dark:text-red-400">৳{currentLang === 'bn' ? data.filter(d => d.type.includes('Payable')).reduce((sum, d) => sum + d.amount, 0).toLocaleString('bn-BD') : data.filter(d => d.type.includes('Payable')).reduce((sum, d) => sum + d.amount, 0)}</td>
                  </tr>
                </tbody>
              </>
            )}

            {reportType === 'transfers' && (
              <>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                    <th className="p-4 font-medium">{t('date')}</th>
                    <th className="p-4 font-medium">{t('product')}</th>
                    <th className="p-4 font-medium">{t('from')}</th>
                    <th className="p-4 font-medium">{t('to')}</th>
                    <th className="p-4 font-medium text-right">{t('qty')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {loading ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400"><div className="flex justify-center items-center gap-2"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" /> {t('loading')}</div></td></tr> : 
                   data.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-gray-500 dark:text-slate-400">{t('no_transfers_found')}</td></tr> :
                   data.map(t => (
                    <tr key={t.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="p-4 text-sm text-gray-900 dark:text-white">{currentLang === 'bn' ? new Date(t.date).toLocaleString('bn-BD') : new Date(t.date).toLocaleString()}</td>
                      <td className="p-4 font-medium text-gray-900 dark:text-white">{t.productName}</td>
                      <td className="p-4 text-gray-900 dark:text-white capitalize">{t.fromLocation}</td>
                      <td className="p-4 text-gray-900 dark:text-white capitalize">{t.toLocation}</td>
                      <td className="p-4 text-right font-bold text-indigo-600 dark:text-indigo-400">{currentLang === 'bn' ? t.quantity.toLocaleString('bn-BD') : t.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
