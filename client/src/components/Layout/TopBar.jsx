import { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LogOut, Info, ChevronDown, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './TopBar.css';

function getInitials(user) {
  if (!user) return 'U';
  const name = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  if (!name) return 'U';
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

function getFullName(user) {
  if (!user) return 'User';
  const name = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return name || user.email || 'User';
}

function TopBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [toast, setToast] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleComingSoon = (e) => {
    e.preventDefault();
    setToast(true);
    setTimeout(() => setToast(false), 3000);
  };

  return (
    <header className="topbar">
      <div className="topbar__container">
        {/* Left: Logo */}
        <Link to="/dashboard" className="topbar__logo">
          <div className="topbar__logo-icon">B</div>
          <span className="topbar__logo-text">Bank<span>Flow</span></span>
        </Link>

        {/* Center-Left: Tabs */}
        <nav className="topbar__nav">
          <NavLink to="/dashboard" end className={({ isActive }) => `topbar__link ${isActive ? 'active' : ''}`}>
            Dashboard
          </NavLink>
          <NavLink to="/transfer" className={({ isActive }) => `topbar__link ${isActive ? 'active' : ''}`}>
            Transfers
          </NavLink>
          <NavLink to="/transactions" className={({ isActive }) => `topbar__link ${isActive ? 'active' : ''}`}>
            Transactions
          </NavLink>
          <a href="#" className="topbar__link topbar__link--disabled" onClick={handleComingSoon}>
            Loans
          </a>
        </nav>

        {/* Right: Profile Dropdown */}
        <div className="topbar__actions" ref={menuRef}>
          <button
            type="button"
            className={`topbar__user-btn ${menuOpen ? 'open' : ''}`}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <div className="topbar__avatar">{getInitials(user)}</div>
            <span className="topbar__name">{user?.first_name || 'User'}</span>
            <ChevronDown size={15} className="topbar__chevron" />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                className="topbar__dropdown"
                role="menu"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.14 }}
              >
                <div className="topbar__dropdown-header">
                  <div className="topbar__dropdown-name">{getFullName(user)}</div>
                  {user?.email && <div className="topbar__dropdown-email">{user.email}</div>}
                </div>

                <div className="topbar__dropdown-divider" />

                <Link
                  to="/accounts"
                  className="topbar__dropdown-item"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                >
                  <Wallet size={16} />
                  <span>Accounts</span>
                </Link>

                <button
                  type="button"
                  className="topbar__dropdown-item topbar__dropdown-item--danger"
                  role="menuitem"
                  onClick={handleLogout}
                >
                  <LogOut size={16} />
                  <span>Log out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Temporary Toast for Coming Soon Features */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            className="topbar__toast"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <Info size={16} />
            <span>Loans are coming soon!</span>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export default TopBar;
