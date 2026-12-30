import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, CheckCircle2, Star, Trash2 } from 'lucide-react';
import api, { TMDB_IMAGE_BASE } from '../services/api';
import RatingStars from '../components/RatingStars';

export default function Watchlist() {
  const [tab, setTab] = useState('watchlist');
  const [watchlist, setWatchlist] = useState([]);
  const [watched, setWatched] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [wlRes, ratingsRes] = await Promise.all([
        api.get('/users/watchlist'),
        api.get('/users/ratings'),
      ]);
      setWatchlist(wlRes.data.watchlist || []);
      setWatched(wlRes.data.watched || []);
      setRatings(ratingsRes.data.ratings || []);
    } catch (err) {
      console.error('Failed to load user lists:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRemoveWatchlist = async (tmdbId) => {
    await api.delete(`/users/watchlist/${tmdbId}`);
    setWatchlist((prev) => prev.filter((m) => m.tmdbId !== tmdbId));
  };

  const handleToggleWatched = async (movie) => {
    const { data } = await api.post('/users/watched', movie);
    setWatched(data.watched || []);
  };

  const handleDeleteRating = async (tmdbId) => {
    await api.delete(`/users/ratings/${tmdbId}`);
    setRatings((prev) => prev.filter((r) => r.tmdbId !== tmdbId));
  };

  const tabButton = (key, label, count, Icon) => (
    <button
      onClick={() => setTab(key)}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
        tab === key
          ? 'bg-amber-500 text-slate-950'
          : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
      }`}
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
      <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-xs">{count}</span>
    </button>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Your Library</h1>
        <p className="text-sm text-slate-400">
          Manage your watchlist, watched history, and personal movie ratings.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {tabButton('watchlist', 'Watchlist', watchlist.length, Bookmark)}
        {tabButton('watched', 'Watched', watched.length, CheckCircle2)}
        {tabButton('ratings', 'My Ratings', ratings.length, Star)}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] animate-pulse rounded-xl bg-slate-900" />
          ))}
        </div>
      ) : tab === 'watchlist' ? (
        watchlist.length === 0 ? (
          <EmptyState text="Your watchlist is empty. Explore movies and bookmark titles to watch later." />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {watchlist.map((m) => (
              <div
                key={m.tmdbId}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70"
              >
                <Link to={`/movie/${m.tmdbId}`} className="aspect-[2/3] bg-slate-800">
                  {m.posterPath ? (
                    <img
                      src={`${TMDB_IMAGE_BASE}/w500${m.posterPath}`}
                      alt={m.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">
                      No Poster
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col justify-between p-3 space-y-2">
                  <Link
                    to={`/movie/${m.tmdbId}`}
                    className="line-clamp-1 text-sm font-semibold text-white hover:text-amber-400"
                  >
                    {m.title}
                  </Link>
                  <button
                    onClick={() => handleRemoveWatchlist(m.tmdbId)}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 py-1 text-xs text-slate-400 hover:border-red-500/40 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'watched' ? (
        watched.length === 0 ? (
          <EmptyState text="No watched movies recorded yet." />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {watched.map((m) => (
              <div
                key={m.tmdbId}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70"
              >
                <Link to={`/movie/${m.tmdbId}`} className="aspect-[2/3] bg-slate-800">
                  {m.posterPath ? (
                    <img
                      src={`${TMDB_IMAGE_BASE}/w500${m.posterPath}`}
                      alt={m.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">
                      No Poster
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col justify-between p-3 space-y-2">
                  <Link
                    to={`/movie/${m.tmdbId}`}
                    className="line-clamp-1 text-sm font-semibold text-white hover:text-amber-400"
                  >
                    {m.title}
                  </Link>
                  <button
                    onClick={() => handleToggleWatched(m)}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950 py-1 text-xs text-slate-400 hover:border-red-500/40 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Unmark
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : ratings.length === 0 ? (
        <EmptyState text="You haven't rated any movies yet. Rate 5 movies to unlock full Hybrid ML recommendations!" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {ratings.map((r) => (
            <div
              key={r._id}
              className="flex items-start gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <Link to={`/movie/${r.tmdbId}`} className="w-16 shrink-0 overflow-hidden rounded-lg bg-slate-800">
                {r.posterPath ? (
                  <img
                    src={`${TMDB_IMAGE_BASE}/w185${r.posterPath}`}
                    alt={r.movieTitle}
                    className="aspect-[2/3] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[2/3]" />
                )}
              </Link>
              <div className="flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/movie/${r.tmdbId}`}
                    className="font-semibold text-white hover:text-amber-400"
                  >
                    {r.movieTitle}
                  </Link>
                  <button
                    onClick={() => handleDeleteRating(r.tmdbId)}
                    title="Delete rating"
                    className="text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <RatingStars value={r.rating} readonly size="sm" />
                {r.review && <p className="text-sm text-slate-300">{r.review}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center text-sm text-slate-400">
      <p>{text}</p>
      <Link
        to="/explore"
        className="mt-4 inline-block rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
      >
        Explore Movies
      </Link>
    </div>
  );
}
