import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../services/api';
import MovieCard from '../components/MovieCard';

export default function Explore() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const initialGenre = searchParams.get('genre') || '';

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [selectedGenre, setSelectedGenre] = useState(initialGenre);
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [page, setPage] = useState(1);

  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Sync URL ?q= changes (e.g. from Navbar search)
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    setQuery(urlQ);
    setDebouncedQuery(urlQ);
    setPage(1);
  }, [searchParams]);

  // Debounce live search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  // Fetch TMDB genres once
  useEffect(() => {
    api
      .get('/movies/genres')
      .then(({ data }) => setGenres(data.genres || []))
      .catch(() => {});
  }, []);

  // Fetch movies on search, genre, sort, or page change
  useEffect(() => {
    const fetchMovies = async () => {
      setLoading(true);
      setError('');
      try {
        let endpoint = '/movies/discover';
        const params = { page };

        if (debouncedQuery) {
          endpoint = '/movies/search';
          params.q = debouncedQuery;
        } else {
          params.sort_by = sortBy;
          if (selectedGenre) {
            params.genre = selectedGenre;
          }
        }

        const { data } = await api.get(endpoint, { params });
        setMovies(data.results || []);
        setTotalPages(data.totalPages || 1);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load movies.');
      } finally {
        setLoading(false);
      }
    };

    fetchMovies();
  }, [debouncedQuery, selectedGenre, sortBy, page]);

  const handleGenreSelect = (genreId) => {
    const next = selectedGenre === String(genreId) ? '' : String(genreId);
    setSelectedGenre(next);
    setQuery('');
    setDebouncedQuery('');
    setPage(1);
    setSearchParams(next ? { genre: next } : {});
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Explore Movies</h1>
          <p className="text-sm text-slate-400">
            Search the TMDB catalog or filter by genre and popularity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Live search by title..."
              className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {!debouncedQuery && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm">
              <SlidersHorizontal className="h-4 w-4 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-slate-200 focus:outline-none"
              >
                <option value="popularity.desc" className="bg-slate-900">Most Popular</option>
                <option value="vote_average.desc" className="bg-slate-900">Highest Rated</option>
                <option value="primary_release_date.desc" className="bg-slate-900">Newest Releases</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Genre Pills */}
      {genres.length > 0 && !debouncedQuery && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleGenreSelect('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              !selectedGenre
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            All Genres
          </button>
          {genres.map((g) => (
            <button
              key={g.id}
              onClick={() => handleGenreSelect(g.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                selectedGenre === String(g.id)
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="aspect-[2/3] animate-pulse rounded-xl bg-slate-900" />
          ))}
        </div>
      ) : movies.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center text-sm text-slate-400">
          No movies matched your search. Try another title or clear the genre filter.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {movies.map((movie) => (
              <MovieCard key={movie.tmdbId} movie={movie} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-4 pt-4">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-slate-200 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <span className="text-sm text-slate-400">
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-slate-200 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
