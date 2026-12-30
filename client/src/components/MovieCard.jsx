import { Link } from 'react-router-dom';
import { Star, Sparkles } from 'lucide-react';
import { TMDB_IMAGE_BASE } from '../services/api';

export default function MovieCard({ movie }) {
  const posterUrl = movie.posterPath
    ? `${TMDB_IMAGE_BASE}/w500${movie.posterPath}`
    : null;
  const year = movie.releaseDate ? movie.releaseDate.slice(0, 4) : '—';

  return (
    <Link
      to={`/movie/${movie.tmdbId}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-slate-900/70 transition duration-200 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-lg hover:shadow-amber-500/10"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-800">
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={movie.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm text-slate-500">
            No Poster Available
          </div>
        )}

        {movie.voteAverage > 0 && (
          <div className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-slate-950/85 px-2 py-0.5 text-xs font-semibold text-amber-400 backdrop-blur-sm">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{movie.voteAverage}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <h3 className="line-clamp-1 text-sm font-semibold text-slate-100 group-hover:text-amber-400">
            {movie.title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">{year}</p>
        </div>

        {movie.reason && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] leading-tight text-amber-300">
            <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
            <span className="line-clamp-2">{movie.reason}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
