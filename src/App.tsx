import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

// Layouts
import Layout from './components/Layout';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import POS from './pages/POS';
import Products from './pages/Products';
import Customers from './pages/Customers';
import Suppliers from './pages/Suppliers';
import HR from './pages/HR';
import Reports from './pages/Reports';
import StockTransfer from './pages/StockTransfer';
import SalesHistory from './pages/SalesHistory';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        // Fetch user role
        try {
          const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
          if (userDoc.exists()) {
            setRole(userDoc.data().role);
          } else {
            // Default to admin if it's the owner email
            if (currentUser.email === 'riazjes@gmail.com') {
              setRole('admin');
            } else {
              setRole('pending'); // Needs admin approval
            }
          }
        } catch (error) {
          console.error("Error fetching role:", error);
        }
      } else {
        setUser(null);
        setRole(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center h-screen bg-slate-50 dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 font-medium">Loading...</div>;
  }

  if (!user) {
    return <Login />;
  }

  if (role === 'pending') {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-gray-50 dark:bg-slate-950">
        <div className="p-8 bg-white dark:bg-slate-800 rounded-2xl shadow-xl dark:shadow-2xl dark:shadow-slate-950/50 text-center max-w-md border border-gray-100 dark:border-slate-700">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-4">Account Pending</h2>
          <p className="text-gray-600 dark:text-slate-400 mb-6">Your account is waiting for administrator approval. Please contact the owner.</p>
          <button 
            onClick={() => auth.signOut()}
            className="w-full px-6 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-700 hover:to-violet-700 transition-all shadow-sm hover:shadow-md"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout role={role} />}>
          <Route index element={<Navigate to={role === 'godown' ? '/stock-transfer' : '/dashboard'} replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="pos" element={<POS />} />
          <Route path="products" element={<Products />} />
          <Route path="stock-transfer" element={<StockTransfer />} />
          <Route path="customers" element={<Customers />} />
          <Route path="suppliers" element={<Suppliers />} />
          <Route path="sales-history" element={<SalesHistory />} />
          <Route path="hr" element={<HR />} />
          <Route path="reports" element={<Reports />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
