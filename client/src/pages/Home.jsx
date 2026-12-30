import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, TrendingUp, ArrowRight, Info } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import MovieCard from '../components/MovieCard';

export default function Home() {
  const { user } = useAuth();
  const [trending, setTrending] = useState([]);
  const [recs, setRecs] = useState([]);
  const [recMeta, setRecMeta] = useState({ strategy: '', ratedCount: 0, fallback: false });
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const { data } = await api.get('/movies/trending?page=1');
        setTrending((data.results || []).slice(0, 12));
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load trending movies.');
      } finally {
        setLoadingTrending(false);
      }
    };
    fetchTrending();
  }, []);

  useEffect(() => {
    if (!user) {
      setRecs([]);
      return;
    }
    const fetchRecs = async () => {
      setLoadingRecs(true);
      try {
        const { data } = await api.get('/movies/recommendations');
        setRecs(data.recommendations || []);
        setRecMeta({
          strategy: data.strategy,
          ratedCount: data.ratedCount || 0,
          fallback: Boolean(data.fallback),
        });
      } catch (err) {
        console.error('Recommendations error:', err.message);
      } finally {
        setLoadingRecs(false);
      }
    };
    fetchRecs();
  }, [user]);

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 p-8 sm:p-12">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            Hybrid ML Recommendations
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Discover movies tuned to your exact taste.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Rate films you love, curate your watchlist, and let MovieMind blend collaborative
            filtering and content similarity to surface your next favorite watch.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              Explore Catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
            {!user && (
              <Link
                to="/register"
                className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:text-white"
              >
                Create Free Account
              </Link>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Personalized Recommendations (Authenticated Users) */}
      {user && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-amber-400" />
              <h2 className="text-xl font-bold text-white">Recommended For You</h2>
              {recMeta.strategy && (
                <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-xs text-slate-300">
                  {recMeta.strategy === 'hybrid'
                    ? '60/40 Hybrid SVD + TF-IDF'
                    : recMeta.strategy === 'cold_start'
                    ? 'Cold-Start Picks'
                    : 'Popular Fallback'}
                </span>
              )}
            </div>

            {recMeta.ratedCount < 5 && (
              <p className="flex items-center gap-1.5 text-xs text-slate-400">
                <Info className="h-3.5 w-3.5 text-amber-400" />
                Rate {5 - recMeta.ratedCount} more movie{5 - recMeta.ratedCount === 1 ? '' : 's'} to unlock full Hybrid ML recommendations
              </p>
            )}
          </div>

          {loadingRecs ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="aspect-[2/3] animate-pulse rounded-xl bg-slate-900" />
              ))}
            </div>
          ) : recs.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {recs.map((movie) => (
                <MovieCard key={movie.tmdbId} movie={movie} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
              Start rating movies or adding titles to your watchlist to generate personalized picks.
            </div>
          )}
        </section>
      )}

      {/* Trending This Week */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5 text-amber-400" />
            <h2 className="text-xl font-bold text-white">Trending This Week</h2>
          </div>
          <Link to="/explore" className="text-sm font-medium text-amber-400 hover:text-amber-300">
            View all →
          </Link>
        </div>

        {loadingTrending ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div key={idx} className="aspect-[2/3] animate-pulse rounded-xl bg-slate-900" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {trending.map((movie) => (
              <MovieCard key={movie.tmdbId} movie={movie} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
