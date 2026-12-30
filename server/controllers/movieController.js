const axios = require('axios');
const Rating = require('../models/Rating');

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute in-memory cache to protect TMDB rate limits
const cache = new Map();

/**
 * Simple in-memory cache wrapper for TMDB GET calls.
 */
const fetchTmdb = async (endpoint, params = {}) => {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || apiKey === 'your_tmdb_v3_api_key_here') {
    const err = new Error('TMDB_API_KEY is not configured in server/.env');
    err.statusCode = 503;
    throw err;
  }

  const cacheKey = `${endpoint}?${JSON.stringify(params)}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const response = await axios.get(`${TMDB_BASE_URL}${endpoint}`, {
    params: { api_key: apiKey, language: 'en-US', ...params },
    timeout: 8000,
  });

  cache.set(cacheKey, { data: response.data, timestamp: Date.now() });
  return response.data;
};

/**
 * Normalizes TMDB movie objects for consistent frontend consumption.
 */
const formatMovieSummary = (m, extra = {}) => ({
  tmdbId: m.id,
  title: m.title || m.original_title || 'Untitled',
  overview: m.overview || '',
  posterPath: m.poster_path || '',
  backdropPath: m.backdrop_path || '',
  releaseDate: m.release_date || '',
  voteAverage: typeof m.vote_average === 'number' ? Number(m.vote_average.toFixed(1)) : 0,
  voteCount: m.vote_count || 0,
  genreIds: m.genre_ids || (Array.isArray(m.genres) ? m.genres.map((g) => g.id) : []),
  ...extra,
});

/**
 * GET /api/movies/trending
 */
const getTrending = async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const data = await fetchTmdb('/trending/movie/week', { page });
    res.json({
      page: data.page,
      totalPages: Math.min(data.total_pages || 1, 500),
      results: (data.results || []).map((m) => formatMovieSummary(m)),
    });
  } catch (error) {
    handleTmdbError(res, error, 'trending movies');
  }
};

/**
 * GET /api/movies/genres
 */
const getGenres = async (req, res) => {
  try {
    const data = await fetchTmdb('/genre/movie/list');
    res.json({ genres: data.genres || [] });
  } catch (error) {
    handleTmdbError(res, error, 'genres');
  }
};

/**
 * GET /api/movies/discover?genre=28&sort_by=popularity.desc&page=1
 */
const discoverMovies = async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const sortBy = req.query.sort_by || 'popularity.desc';
    const params = {
      page,
      sort_by: sortBy,
      'vote_count.gte': 50,
    };
    if (req.query.genre) {
      params.with_genres = req.query.genre;
    }

    const data = await fetchTmdb('/discover/movie', params);
    res.json({
      page: data.page,
      totalPages: Math.min(data.total_pages || 1, 500),
      results: (data.results || []).map((m) => formatMovieSummary(m)),
    });
  } catch (error) {
    handleTmdbError(res, error, 'discover movies');
  }
};

/**
 * GET /api/movies/search?q=inception&page=1
 */
const searchMovies = async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) {
      return res.json({ page: 1, totalPages: 1, results: [] });
    }
    const page = Number(req.query.page) || 1;
    const data = await fetchTmdb('/search/movie', {
      query,
      page,
      include_adult: false,
    });
    res.json({
      page: data.page,
      totalPages: Math.min(data.total_pages || 1, 500),
      results: (data.results || []).map((m) => formatMovieSummary(m)),
    });
  } catch (error) {
    handleTmdbError(res, error, 'movie search');
  }
};

/**
 * GET /api/movies/:tmdbId
 * Fetches full TMDB metadata (videos, credits, similar) + MongoDB community reviews.
 */
const getMovieDetails = async (req, res) => {
  try {
    const tmdbId = Number(req.params.tmdbId);
    if (!tmdbId || Number.isNaN(tmdbId)) {
      return res.status(400).json({ message: 'Invalid movie ID' });
    }

    const [tmdbData, communityRatings] = await Promise.all([
      fetchTmdb(`/movie/${tmdbId}`, { append_to_response: 'videos,credits,similar' }),
      Rating.find({ tmdbId })
        .populate('user', 'name')
        .sort({ updatedAt: -1 })
        .limit(20),
    ]);

    const videos = tmdbData.videos?.results || [];
    const trailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube') ||
      null;

    const cast = (tmdbData.credits?.cast || []).slice(0, 12).map((actor) => ({
      id: actor.id,
      name: actor.name,
      character: actor.character,
      profilePath: actor.profile_path || '',
    }));

    const similar = (tmdbData.similar?.results || []).slice(0, 8).map((m) => formatMovieSummary(m));

    let userState = {
      userRating: null,
      userReview: '',
      inWatchlist: false,
      isWatched: false,
    };

    if (req.user) {
      const existingRating = await Rating.findOne({ user: req.user._id, tmdbId });
      userState = {
        userRating: existingRating ? existingRating.rating : null,
        userReview: existingRating ? existingRating.review : '',
        inWatchlist: req.user.watchlist.some((m) => m.tmdbId === tmdbId),
        isWatched: req.user.watched.some((m) => m.tmdbId === tmdbId),
      };
    }

    const avgCommunityRating =
      communityRatings.length > 0
        ? Number(
            (
              communityRatings.reduce((acc, item) => acc + item.rating, 0) /
              communityRatings.length
            ).toFixed(1)
          )
        : null;

    res.json({
      tmdbId: tmdbData.id,
      title: tmdbData.title,
      tagline: tmdbData.tagline || '',
      overview: tmdbData.overview || '',
      posterPath: tmdbData.poster_path || '',
      backdropPath: tmdbData.backdrop_path || '',
      releaseDate: tmdbData.release_date || '',
      runtime: tmdbData.runtime || 0,
      voteAverage: typeof tmdbData.vote_average === 'number' ? Number(tmdbData.vote_average.toFixed(1)) : 0,
      voteCount: tmdbData.vote_count || 0,
      genres: tmdbData.genres || [],
      genreIds: (tmdbData.genres || []).map((g) => g.id),
      trailerKey: trailer ? trailer.key : null,
      cast,
      similar,
      community: {
        averageRating: avgCommunityRating,
        totalRatings: communityRatings.length,
        reviews: communityRatings.map((r) => ({
          id: r._id,
          userName: r.user?.name || 'MovieMind User',
          rating: r.rating,
          review: r.review,
          updatedAt: r.updatedAt,
        })),
      },
      userState,
    });
  } catch (error) {
    handleTmdbError(res, error, 'movie details');
  }
};

/**
 * GET /api/movies/recommendations
 * Protected route: Fetches user's MongoDB ratings & watchlist, queries Python FastAPI ML service,
 * enriches returned tmdbIds with TMDB metadata, and gracefully falls back if ML service is offline.
 */
const getRecommendations = async (req, res) => {
  try {
    const userRatings = await Rating.find({ user: req.user._id }).sort({ rating: -1 });
    const watchlistIds = req.user.watchlist.map((m) => m.tmdbId);
    const watchedIds = req.user.watched.map((m) => m.tmdbId);
    const ratedIds = userRatings.map((r) => r.tmdbId);

    const mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';
    let mlItems = [];
    let strategy = 'hybrid';
    let fallback = false;

    try {
      const mlResponse = await axios.post(
        `${mlServiceUrl}/recommend`,
        {
          ratings: userRatings.map((r) => ({
            tmdb_id: r.tmdbId,
            rating: r.rating,
            title: r.movieTitle,
          })),
          watchlist_tmdb_ids: watchlistIds,
          watched_tmdb_ids: watchedIds,
          favorite_genres: req.user.favoriteGenres || [],
          top_k: 12,
        },
        { timeout: 6000 }
      );

      mlItems = mlResponse.data?.recommendations || [];
      strategy = mlResponse.data?.strategy || (userRatings.length < 5 ? 'cold_start' : 'hybrid');
    } catch (mlError) {
      console.warn(`ML service unavailable (${mlError.message}); using TMDB fallback.`);
      fallback = true;
    }

    // Fallback when ML service is offline or returns no items
    if (!mlItems.length) {
      fallback = true;
      strategy = 'fallback';
      const excludeSet = new Set([...watchedIds, ...ratedIds]);

      // Infer top genres from user's >=4 star ratings or favoriteGenres
      const genreCounts = {};
      userRatings
        .filter((r) => r.rating >= 4)
        .forEach((r) => {
          (r.genreIds || []).forEach((gid) => {
            genreCounts[gid] = (genreCounts[gid] || 0) + 1;
          });
        });
      const topGenres = Object.entries(genreCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([gid]) => gid);

      const discoverParams = {
        sort_by: 'popularity.desc',
        'vote_count.gte': 200,
        page: 1,
      };
      if (topGenres.length > 0) {
        discoverParams.with_genres = topGenres.join(',');
      } else if (req.user.favoriteGenres?.length > 0) {
        discoverParams.with_genres = req.user.favoriteGenres.slice(0, 2).join(',');
      }

      const fallbackData = await fetchTmdb('/discover/movie', discoverParams);
      const filtered = (fallbackData.results || [])
        .filter((m) => !excludeSet.has(m.id))
        .slice(0, 12)
        .map((m) =>
          formatMovieSummary(m, {
            reason:
              topGenres.length > 0
                ? 'Popular in your top-rated genres'
                : 'Popular pick on MovieMind',
            score: null,
          })
        );

      return res.json({
        strategy,
        fallback,
        ratedCount: userRatings.length,
        recommendations: filtered,
      });
    }

    // Enrich ML-returned tmdbIds with live TMDB metadata in parallel
    const enrichedResults = await Promise.allSettled(
      mlItems.map(async (item) => {
        const movieData = await fetchTmdb(`/movie/${item.tmdb_id}`);
        return formatMovieSummary(movieData, {
          reason: item.reason || 'Recommended for your taste',
          score: item.score ?? null,
        });
      })
    );

    const recommendations = enrichedResults
      .filter((resItem) => resItem.status === 'fulfilled')
      .map((resItem) => resItem.value);

    res.json({
      strategy,
      fallback,
      ratedCount: userRatings.length,
      recommendations,
    });
  } catch (error) {
    handleTmdbError(res, error, 'recommendations');
  }
};

function handleTmdbError(res, error, contextLabel) {
  const status = error.statusCode || error.response?.status || 500;
  if (status === 429) {
    return res.status(429).json({
      message: 'TMDB rate limit reached. Please try again in a few seconds.',
    });
  }
  console.error(`Error fetching ${contextLabel}:`, error.message);
  return res.status(status >= 400 && status < 600 ? status : 500).json({
    message: error.message || `Failed to fetch ${contextLabel}`,
  });
}

module.exports = {
  getTrending,
  getGenres,
  discoverMovies,
  searchMovies,
  getMovieDetails,
  getRecommendations,
};
