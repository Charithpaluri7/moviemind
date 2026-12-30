import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Calendar,
  Star,
  MessageSquare,
} from 'lucide-react';
import api, { TMDB_IMAGE_BASE } from '../services/api';
import { useAuth } from '../context/AuthContext';
import RatingStars from '../components/RatingStars';
import MovieCard from '../components/MovieCard';

export default function MovieDetails() {
  const { tmdbId } = useParams();
  const { user } = useAuth();

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Interactive user state
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [inWatchlist, setInWatchlist] = useState(false);
  const [isWatched, setIsWatched] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadMovie = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/movies/${tmdbId}`);
      setMovie(data);
      setRating(data.userState?.userRating || 0);
      setReview(data.userState?.userReview || '');
      setInWatchlist(Boolean(data.userState?.inWatchlist));
      setIsWatched(Boolean(data.userState?.isWatched));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load movie details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovie();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tmdbId]);

  const handleWatchlistToggle = async () => {
    if (!movie) return;
    try {
      if (inWatchlist) {
        await api.delete(`/users/watchlist/${movie.tmdbId}`);
        setInWatchlist(false);
      } else {
        await api.post('/users/watchlist', {
          tmdbId: movie.tmdbId,
          title: movie.title,
          posterPath: movie.posterPath,
          releaseDate: movie.releaseDate,
          voteAverage: movie.voteAverage,
          genreIds: movie.genreIds,
        });
        setInWatchlist(true);
      }
    } catch (err) {
      setStatusMsg(err.response?.data?.message || 'Could not update watchlist.');
    }
  };

  const handleWatchedToggle = async () => {
    if (!movie) return;
    try {
      const { data } = await api.post('/users/watched', {
        tmdbId: movie.tmdbId,
        title: movie.title,
        posterPath: movie.posterPath,
        releaseDate: movie.releaseDate,
        voteAverage: movie.voteAverage,
        genreIds: movie.genreIds,
      });
      setIsWatched(data.isWatched);
    } catch (err) {
      setStatusMsg(err.response?.data?.message || 'Could not update watched status.');
    }
  };

  const handleRatingSubmit = async (e) => {
    e.preventDefault();
    if (!rating) {
      setStatusMsg('Please select 1 to 5 stars before saving.');
      return;
    }
    setSavingReview(true);
    setStatusMsg('');
    try {
      await api.post('/users/ratings', {
        tmdbId: movie.tmdbId,
        movieTitle: movie.title,
        posterPath: movie.posterPath,
        genreIds: movie.genreIds,
        rating,
        review,
      });
      setStatusMsg('Your rating and review have been saved!');
      await loadMovie();
    } catch (err) {
      setStatusMsg(err.response?.data?.message || 'Failed to save rating.');
    } finally {
      setSavingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="h-80 animate-pulse rounded-2xl bg-slate-900" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-red-300">
          {error || 'Movie not found.'}
        </div>
      </div>
    );
  }

  const backdropUrl = movie.backdropPath ? `${TMDB_IMAGE_BASE}/w1280${movie.backdropPath}` : null;
  const posterUrl = movie.posterPath ? `${TMDB_IMAGE_BASE}/w500${movie.posterPath}` : null;

  return (
    <div className="pb-16">
      {/* Backdrop Hero */}
      <div className="relative border-b border-slate-800 bg-slate-900">
        {backdropUrl && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-25"
            style={{ backgroundImage: `url(${backdropUrl})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/40" />

        <div className="relative mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row">
          {/* Poster */}
          <div className="w-48 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl sm:w-64">
            {posterUrl ? (
              <img src={posterUrl} alt={movie.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex aspect-[2/3] items-center justify-center text-sm text-slate-500">
                No Poster
              </div>
            )}
          </div>

          {/* Core Info */}
          <div className="flex flex-1 flex-col justify-center space-y-4">
            <div>
              <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{movie.title}</h1>
              {movie.tagline && (
                <p className="mt-1 text-sm italic text-amber-300/90">{movie.tagline}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
              {movie.voteAverage > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                  <Star className="h-4 w-4 fill-amber-400" />
                  {movie.voteAverage} TMDB
                </span>
              )}
              {movie.runtime > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-4 w-4 text-slate-400" />
                  {movie.runtime} min
                </span>
              )}
              {movie.releaseDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  {movie.releaseDate}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {movie.genres?.map((g) => (
                <Link
                  key={g.id}
                  to={`/explore?genre=${g.id}`}
                  className="rounded-full border border-slate-700 bg-slate-900/90 px-3 py-1 text-xs font-medium text-slate-200 hover:border-amber-500/60"
                >
                  {g.name}
                </Link>
              ))}
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {movie.overview || 'No overview available.'}
            </p>

            {/* User Action Buttons */}
            {user ? (
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={handleWatchlistToggle}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    inWatchlist
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {inWatchlist ? (
                    <>
                      <BookmarkCheck className="h-4 w-4" />
                      In Watchlist
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      Add to Watchlist
                    </>
                  )}
                </button>

                <button
                  onClick={handleWatchedToggle}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    isWatched
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isWatched ? 'Watched' : 'Mark as Watched'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                <Link to="/login" className="font-semibold text-amber-400 hover:underline">
                  Sign in
                </Link>{' '}
                to rate this movie, write a review, or add it to your watchlist.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl space-y-12 px-4 sm:px-6">
        {/* Trailer & Rating Section */}
        <div className="grid gap-8 lg:grid-cols-3">
          {/* YouTube Trailer */}
          <div className="space-y-3 lg:col-span-2">
            <h2 className="text-xl font-bold text-white">Official Trailer</h2>
            {movie.trailerKey ? (
              <div className="aspect-video overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                <iframe
                  title={`${movie.title} Trailer`}
                  src={`https://www.youtube.com/embed/${movie.trailerKey}`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-sm text-slate-500">
                No YouTube trailer available for this title.
              </div>
            )}
          </div>

          {/* Rate & Review Box */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-lg font-bold text-white">Rate &amp; Review</h2>
            {user ? (
              <form onSubmit={handleRatingSubmit} className="mt-4 space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-400">
                    Your Rating
                  </label>
                  <RatingStars value={rating} onChange={setRating} size="lg" />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                    Short Review (Optional)
                  </label>
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={review}
                    onChange={(e) => setReview(e.target.value)}
                    placeholder="What stood out about this film?"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {statusMsg && <p className="text-xs text-amber-400">{statusMsg}</p>}

                <button
                  type="submit"
                  disabled={savingReview}
                  className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {savingReview ? 'Saving...' : 'Save Rating & Review'}
                </button>
              </form>
            ) : (
              <p className="mt-4 text-sm text-slate-400">
                Please{' '}
                <Link to="/login" className="text-amber-400 hover:underline">
                  sign in
                </Link>{' '}
                to submit your rating and review.
              </p>
            )}
          </div>
        </div>

        {/* Top Cast */}
        {movie.cast?.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white">Top Cast</h2>
            <div className="flex gap-4 overflow-x-auto pb-3">
              {movie.cast.map((actor) => (
                <div
                  key={actor.id}
                  className="w-32 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70"
                >
                  <div className="aspect-[2/3] bg-slate-800">
                    {actor.profilePath ? (
                      <img
                        src={`${TMDB_IMAGE_BASE}/w185${actor.profilePath}`}
                        alt={actor.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-500">
                        No Photo
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="line-clamp-1 text-xs font-semibold text-white">{actor.name}</p>
                    <p className="line-clamp-1 text-[11px] text-slate-400">{actor.character}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Community Reviews */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-amber-400" />
            <h2 className="text-xl font-bold text-white">
              MovieMind Community Reviews ({movie.community?.totalRatings || 0})
            </h2>
          </div>

          {movie.community?.reviews?.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {movie.community.reviews.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{item.userName}</span>
                    <RatingStars value={item.rating} readonly size="sm" />
                  </div>
                  {item.review && <p className="text-sm text-slate-300">{item.review}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No community reviews yet. Be the first to rate!</p>
          )}
        </section>

        {/* Similar Movies */}
        {movie.similar?.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white">More Like This</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
              {movie.similar.slice(0, 6).map((sim) => (
                <MovieCard key={sim.tmdbId} movie={sim} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
