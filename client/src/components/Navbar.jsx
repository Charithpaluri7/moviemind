import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Film, Search, Bookmark, Compass, LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (trimmed) {
      navigate(`/explore?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/explore');
    }
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-1.5 text-sm font-medium transition-colors ${
      isActive ? 'text-amber-400' : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
            <Film className="h-5 w-5" />
          </span>
          <span>
            Movie<span className="text-amber-400">Mind</span>
          </span>
        </Link>

        <form onSubmit={handleSearchSubmit} className="order-3 w-full sm:order-2 sm:max-w-xs md:max-w-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search movies..."
              className="w-full rounded-full border border-slate-800 bg-slate-900 py-1.5 pl-9 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </form>

        <nav className="order-2 flex items-center gap-5 sm:order-3">
          <NavLink to="/explore" className={linkClass}>
            <Compass className="h-4 w-4" />
            <span>Explore</span>
          </NavLink>

          {user ? (
            <>
              <NavLink to="/watchlist" className={linkClass}>
                <Bookmark className="h-4 w-4" />
                <span>Watchlist</span>
              </NavLink>
              <div className="flex items-center gap-3 border-l border-slate-800 pl-4">
                <span className="hidden items-center gap-1.5 text-sm text-slate-300 md:flex">
                  <User className="h-4 w-4 text-amber-400" />
                  {user.name}
                </span>
                <button
                  onClick={logout}
                  title="Logout"
                  className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 transition hover:text-white"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                Get Started
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
