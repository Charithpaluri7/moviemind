const Rating = require('../models/Rating');

/**
 * POST /api/users/ratings
 * Creates or updates a user's 1-5 star rating and optional review for a movie.
 */
const rateMovie = async (req, res) => {
  try {
    const { tmdbId, movieTitle, posterPath, genreIds, rating, review } = req.body;

    if (!tmdbId || !movieTitle || !rating) {
      return res.status(400).json({ message: 'tmdbId, movieTitle, and rating are required' });
    }
    const numericRating = Number(rating);
    if (numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }

    const updated = await Rating.findOneAndUpdate(
      { user: req.user._id, tmdbId: Number(tmdbId) },
      {
        user: req.user._id,
        tmdbId: Number(tmdbId),
        movieTitle,
        posterPath: posterPath || '',
        genreIds: Array.isArray(genreIds) ? genreIds : [],
        rating: numericRating,
        review: typeof review === 'string' ? review.trim() : '',
      },
      { upsert: true, new: true, runValidators: true }
    );

    res.status(200).json({ rating: updated });
  } catch (error) {
    console.error('Rate movie error:', error.message);
    res.status(500).json({ message: 'Failed to save rating' });
  }
};

/**
 * DELETE /api/users/ratings/:tmdbId
 */
const deleteRating = async (req, res) => {
  try {
    const tmdbId = Number(req.params.tmdbId);
    await Rating.findOneAndDelete({ user: req.user._id, tmdbId });
    res.json({ message: 'Rating removed' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete rating' });
  }
};

/**
 * GET /api/users/ratings
 */
const getUserRatings = async (req, res) => {
  try {
    const ratings = await Rating.find({ user: req.user._id }).sort({ updatedAt: -1 });
    res.json({ ratings });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch ratings' });
  }
};

/**
 * GET /api/users/watchlist
 * Returns both watchlist and watched arrays for the authenticated user.
 */
const getWatchlist = async (req, res) => {
  try {
    res.json({
      watchlist: req.user.watchlist,
      watched: req.user.watched,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch watchlist' });
  }
};

/**
 * POST /api/users/watchlist
 */
const addToWatchlist = async (req, res) => {
  try {
    const { tmdbId, title, posterPath, releaseDate, voteAverage, genreIds } = req.body;
    if (!tmdbId || !title) {
      return res.status(400).json({ message: 'tmdbId and title are required' });
    }

    const numericId = Number(tmdbId);
    const exists = req.user.watchlist.some((m) => m.tmdbId === numericId);
    if (!exists) {
      req.user.watchlist.unshift({
        tmdbId: numericId,
        title,
        posterPath: posterPath || '',
        releaseDate: releaseDate || '',
        voteAverage: Number(voteAverage) || 0,
        genreIds: Array.isArray(genreIds) ? genreIds : [],
      });
      await req.user.save();
    }

    res.status(200).json({ watchlist: req.user.watchlist });
  } catch (error) {
    res.status(500).json({ message: 'Failed to add to watchlist' });
  }
};

/**
 * DELETE /api/users/watchlist/:tmdbId
 */
const removeFromWatchlist = async (req, res) => {
  try {
    const numericId = Number(req.params.tmdbId);
    req.user.watchlist = req.user.watchlist.filter((m) => m.tmdbId !== numericId);
    await req.user.save();
    res.json({ watchlist: req.user.watchlist });
  } catch (error) {
    res.status(500).json({ message: 'Failed to remove from watchlist' });
  }
};

/**
 * POST /api/users/watched
 * Toggles a movie's watched status.
 */
const toggleWatched = async (req, res) => {
  try {
    const { tmdbId, title, posterPath, releaseDate, voteAverage, genreIds } = req.body;
    if (!tmdbId) {
      return res.status(400).json({ message: 'tmdbId is required' });
    }

    const numericId = Number(tmdbId);
    const alreadyWatched = req.user.watched.some((m) => m.tmdbId === numericId);

    if (alreadyWatched) {
      req.user.watched = req.user.watched.filter((m) => m.tmdbId !== numericId);
    } else {
      req.user.watched.unshift({
        tmdbId: numericId,
        title: title || 'Untitled',
        posterPath: posterPath || '',
        releaseDate: releaseDate || '',
        voteAverage: Number(voteAverage) || 0,
        genreIds: Array.isArray(genreIds) ? genreIds : [],
      });
    }

    await req.user.save();
    res.json({
      isWatched: !alreadyWatched,
      watched: req.user.watched,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update watched status' });
  }
};

module.exports = {
  rateMovie,
  deleteRating,
  getUserRatings,
  getWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  toggleWatched,
};
