const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tmdbId: {
      type: Number,
      required: true,
    },
    movieTitle: {
      type: String,
      required: true,
      trim: true,
    },
    posterPath: {
      type: String,
      default: '',
    },
    genreIds: {
      type: [Number],
      default: [],
    },
    rating: {
      type: Number,
      required: true,
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    review: {
      type: String,
      trim: true,
      maxlength: [1000, 'Review cannot exceed 1000 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

// Ensure a user can have only one active rating/review per movie (upserted on edit)
ratingSchema.index({ user: 1, tmdbId: 1 }, { unique: true });

module.exports = mongoose.model('Rating', ratingSchema);
