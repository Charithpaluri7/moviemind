const express = require('express');
const {
  rateMovie,
  deleteRating,
  getUserRatings,
  getWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  toggleWatched,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// All user interaction routes require authentication
router.use(protect);

router.get('/ratings', getUserRatings);
router.post('/ratings', rateMovie);
router.delete('/ratings/:tmdbId', deleteRating);

router.get('/watchlist', getWatchlist);
router.post('/watchlist', addToWatchlist);
router.delete('/watchlist/:tmdbId', removeFromWatchlist);

router.post('/watched', toggleWatched);

module.exports = router;
