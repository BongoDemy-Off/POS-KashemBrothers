import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { 
  LayoutDashboard, 
  ShoppingCart, 
  Package, 
  Users, 
  Truck, 
  UserCircle, 
  BarChart3, 
  LogOut,
  Menu,
  X,
  ArrowRightLeft,
  History,
  Bell,
  Sun,
  Moon
} from 'lucide-react';
import { useState } from 'react';
import clsx from 'clsx';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import OfflineBanner from './OfflineBanner';
import InstallPWA from './InstallPWA';

export default function Layout({ role }: { role: string | null }) {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { currentLang, toggleLang, t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const handleLogout = async () => {
    await auth.signOut();
    navigate('/');
  };

  const navItems = [
    { name: t('dashboard'), path: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'manager'] },
    { name: t('pos_sales'), path: '/pos', icon: ShoppingCart, roles: ['admin', 'manager', 'salesman'] },
    { name: t('sales_history'), path: '/sales-history', icon: History, roles: ['admin', 'manager'] },
    { name: t('products_inventory'), path: '/products', icon: Package, roles: ['admin', 'manager', 'godown'] },
    { name: t('stock_transfer'), path: '/stock-transfer', icon: ArrowRightLeft, roles: ['admin', 'manager', 'godown'] },
    { name: t('customers'), path: '/customers', icon: Users, roles: ['admin', 'manager', 'salesman'] },
    { name: t('suppliers'), path: '/suppliers', icon: Truck, roles: ['admin', 'manager'] },
    { name: t('hr_staff'), path: '/hr', icon: UserCircle, roles: ['admin', 'manager'] },
    { name: t('reports'), path: '/reports', icon: BarChart3, roles: ['admin', 'manager'] },
  ];

  const filteredNavItems = navItems.filter(item => role && item.roles.includes(role));

  return (
    <div className="flex h-screen bg-gray-100 dark:bg-slate-900 font-sans">
      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside 
        className={clsx(
          "fixed inset-y-0 left-0 z-50 w-64 bg-gradient-to-b from-slate-900 via-slate-800 to-indigo-950 text-white transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 shadow-2xl lg:shadow-none",
          "dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950",
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between h-16 px-6 bg-slate-950/50 backdrop-blur-sm border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <span className="text-lg">✂️</span>
            </div>
            <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">M/S Kashem Bros</span>
          </div>
          <button 
            className="lg:hidden text-gray-400 hover:text-white transition-colors"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <X size={24} />
          </button>
        </div>
        
        <div className="px-4 py-6">
          <div className="mb-6 px-2">
            <p className="text-xs font-semibold text-indigo-300/70 uppercase tracking-wider">Menu</p>
          </div>
          <nav className="space-y-1.5">
            {filteredNavItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={({ isActive }) => clsx(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all relative group",
                  isActive 
                    ? "bg-indigo-500/10 text-indigo-400 border-l-2 border-indigo-500" 
                    : "text-slate-300 hover:bg-slate-800/50 hover:text-white border-l-2 border-transparent"
                )}
              >
                {({ isActive }) => (
                  <>
                    <item.icon size={18} className={clsx("transition-colors", isActive ? "text-indigo-400" : "text-slate-400 group-hover:text-slate-300")} />
                    {item.name}
                    {isActive && (
                      <div className="absolute right-3 w-1.5 h-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]"></div>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
        
        <div className="absolute bottom-0 w-full p-4 border-t border-white/5 bg-slate-900/50 backdrop-blur-md">
          <div className="flex justify-center items-center gap-3 mb-4">
            <button
              onClick={toggleLang}
              className="px-4 py-1.5 rounded-full border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10 transition-colors text-sm font-medium"
            >
              {currentLang === 'en' ? 'বাং' : 'ENG'}
            </button>
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-full border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10 transition-colors"
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
          <div className="mb-4">
            <InstallPWA />
          </div>
          <div className="bg-slate-800/60 backdrop-blur rounded-xl p-3 mb-3 border border-white/5 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-sm font-bold shadow-inner">
                {auth.currentUser?.displayName?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate text-slate-200">{auth.currentUser?.displayName || 'User'}</p>
                <p className="text-xs text-indigo-300/80 truncate capitalize">{role}</p>
              </div>
            </div>
          </div>
          <button 
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors border border-transparent hover:border-red-500/20"
          >
            <LogOut size={18} />
            {t('sign_out')}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-transparent">
        <OfflineBanner />
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between h-16 px-4 bg-white/80 dark:bg-slate-800 backdrop-blur-md border-b border-gray-200/80 dark:border-slate-700 sticky top-0 z-30">
          <button 
            className="p-2 -ml-2 text-gray-600 dark:text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-xl transition-colors"
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <Menu size={24} />
          </button>
          <span className="text-lg font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">M/S Kashem Bros</span>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleLang}
              className="px-3 py-1 rounded-full border border-indigo-200 dark:border-slate-600 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors text-sm font-medium"
            >
              {currentLang === 'en' ? 'বাং' : 'ENG'}
            </button>
            <button
              onClick={toggleTheme}
              className="p-2 text-gray-400 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              {isDark ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button className="p-2 -mr-2 text-gray-400 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-xl transition-colors">
              <Bell size={20} />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
