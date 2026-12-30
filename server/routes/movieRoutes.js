const express = require('express');
const {
  getTrending,
  getGenres,
  discoverMovies,
  searchMovies,
  getMovieDetails,
  getRecommendations,
} = require('../controllers/movieController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/trending', getTrending);
router.get('/genres', getGenres);
router.get('/discover', discoverMovies);
router.get('/search', searchMovies);
router.get('/recommendations', protect, getRecommendations);
router.get('/:tmdbId', optionalAuth, getMovieDetails);

module.exports = router;
