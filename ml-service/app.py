"""
FastAPI inference server for the MovieMind Hybrid Recommendation Engine.
Loads pre-trained TF-IDF and TruncatedSVD artifacts from ml-service/artifacts/.
"""

import os
from typing import List, Optional
import joblib
import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

load_dotenv()

ARTIFACTS_DIR = os.getenv("ARTIFACTS_DIR", "./artifacts")

# Mapping from TMDB genre IDs to MovieLens genre strings for cold-start matching
TMDB_TO_ML_GENRE = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Children",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Musical",
    9648: "Mystery",
    10749: "Romance",
    878: "Sci-Fi",
    53: "Thriller",
    10752: "War",
    37: "Western",
}

app = FastAPI(title="MovieMind ML Service", version="1.0.0")

# In-memory model store populated at startup
MODEL_STORE = {
    "loaded": False,
    "tfidf_matrix": None,
    "svd_item_factors": None,
    "movie_index": None,
}


class UserRatingInput(BaseModel):
    tmdb_id: int
    rating: float = Field(..., ge=0.5, le=5.0)
    title: Optional[str] = None


class RecommendRequest(BaseModel):
    ratings: List[UserRatingInput] = Field(default_factory=list)
    watchlist_tmdb_ids: List[int] = Field(default_factory=list)
    watched_tmdb_ids: List[int] = Field(default_factory=list)
    favorite_genres: List[int] = Field(default_factory=list)
    top_k: int = Field(default=12, ge=1, le=30)


class RecommendedItem(BaseModel):
    tmdb_id: int
    score: float
    reason: str


class RecommendResponse(BaseModel):
    strategy: str
    recommendations: List[RecommendedItem]


@app.on_event("startup")
def load_artifacts():
    tfidf_path = os.path.join(ARTIFACTS_DIR, "tfidf_matrix.pkl")
    svd_path = os.path.join(ARTIFACTS_DIR, "svd_item_factors.pkl")
    index_path = os.path.join(ARTIFACTS_DIR, "movie_index.pkl")

    if all(os.path.exists(p) for p in (tfidf_path, svd_path, index_path)):
        MODEL_STORE["tfidf_matrix"] = joblib.load(tfidf_path)
        MODEL_STORE["svd_item_factors"] = joblib.load(svd_path)
        MODEL_STORE["movie_index"] = joblib.load(index_path)
        MODEL_STORE["loaded"] = True
        n_movies = len(MODEL_STORE["movie_index"]["idx_to_tmdb"])
        print(f"ML artifacts loaded successfully ({n_movies} movies indexed).")
    else:
        print(
            f"Warning: ML artifacts not found in {ARTIFACTS_DIR}. "
            "Run `python train.py` first after placing MovieLens CSVs in data/."
        )


def min_max_norm(arr: np.ndarray) -> np.ndarray:
    """Safely normalize an array to [0, 1]."""
    min_v = float(np.min(arr))
    max_v = float(np.max(arr))
    if max_v - min_v < 1e-8:
        return np.zeros_like(arr, dtype=np.float32)
    return ((arr - min_v) / (max_v - min_v)).astype(np.float32)


def cold_start_recommend(req: RecommendRequest) -> RecommendResponse:
    """
    Cold-start rule (< 5 rated movies):
    1. If watchlist items exist in our index, rank by content similarity to watchlist.
    2. Otherwise, rank by Bayesian popularity filtered/boosted by favorite_genres.
    """
    idx_data = MODEL_STORE["movie_index"]
    tfidf_matrix = MODEL_STORE["tfidf_matrix"]
    tmdb_to_idx = idx_data["tmdb_to_idx"]
    idx_to_tmdb = idx_data["idx_to_tmdb"]
    genres_list = idx_data["genres"]
    titles_list = idx_data["titles"]
    pop_scores = idx_data["popularity_scores"]

    exclude_tmdbs = {r.tmdb_id for r in req.ratings} | set(req.watched_tmdb_ids) | set(req.watchlist_tmdb_ids)

    watchlist_indices = [tmdb_to_idx[tid] for tid in req.watchlist_tmdb_ids if tid in tmdb_to_idx]

    if watchlist_indices:
        # Content similarity to user's watchlist items
        wl_matrix = tfidf_matrix[watchlist_indices]
        sim_matrix = (tfidf_matrix @ wl_matrix.T).toarray()  # (n_movies, len(wl))
        mean_sim = np.mean(sim_matrix, axis=1)
        best_wl_pos = np.argmax(sim_matrix, axis=1)
        scores = 0.75 * min_max_norm(mean_sim) + 0.25 * min_max_norm(pop_scores)

        candidates = np.argsort(scores)[::-1]
        recs = []
        for idx in candidates:
            tid = idx_to_tmdb[idx]
            if tid in exclude_tmdbs:
                continue
            ref_title = titles_list[watchlist_indices[best_wl_pos[idx]]]
            recs.append(
                RecommendedItem(
                    tmdb_id=tid,
                    score=round(float(scores[idx]), 4),
                    reason=f"Similar to {ref_title} in your watchlist",
                )
            )
            if len(recs) >= req.top_k:
                break
        return RecommendResponse(strategy="cold_start", recommendations=recs)

    # Genre-matched popular fallback
    preferred_names = [TMDB_TO_ML_GENRE[gid] for gid in req.favorite_genres if gid in TMDB_TO_ML_GENRE]
    genre_boost = np.zeros(len(idx_to_tmdb), dtype=np.float32)
    if preferred_names:
        for i, g_str in enumerate(genres_list):
            if any(name in g_str for name in preferred_names):
                genre_boost[i] = 1.0

    scores = min_max_norm(pop_scores) + 0.5 * genre_boost
    candidates = np.argsort(scores)[::-1]
    recs = []
    for idx in candidates:
        tid = idx_to_tmdb[idx]
        if tid in exclude_tmdbs:
            continue
        reason = (
            f"Top pick in {', '.join(preferred_names[:2])}"
            if genre_boost[idx] > 0 and preferred_names
            else "Critically acclaimed MovieLens favorite"
        )
        recs.append(
            RecommendedItem(
                tmdb_id=tid,
                score=round(float(scores[idx]), 4),
                reason=reason,
            )
        )
        if len(recs) >= req.top_k:
            break

    return RecommendResponse(strategy="cold_start", recommendations=recs)


def hybrid_recommend(req: RecommendRequest) -> RecommendResponse:
    """
    Hybrid blend (>= 5 rated movies):
    0.6 * collaborative_score (TruncatedSVD latent cosine similarity)
    + 0.4 * content_score (TF-IDF cosine similarity)
    Excludes already-watched and already-rated movies.
    """
    idx_data = MODEL_STORE["movie_index"]
    tfidf_matrix = MODEL_STORE["tfidf_matrix"]
    svd_factors = MODEL_STORE["svd_item_factors"]
    tmdb_to_idx = idx_data["tmdb_to_idx"]
    idx_to_tmdb = idx_data["idx_to_tmdb"]
    titles_list = idx_data["titles"]

    exclude_tmdbs = {r.tmdb_id for r in req.ratings} | set(req.watched_tmdb_ids)

    matched = []
    for r in req.ratings:
        if r.tmdb_id in tmdb_to_idx:
            matched.append((tmdb_to_idx[r.tmdb_id], r.rating, r.title or titles_list[tmdb_to_idx[r.tmdb_id]]))

    # If fewer than 2 rated movies exist in MovieLens mapping, fall back to cold start
    if len(matched) < 2:
        return cold_start_recommend(req)

    rated_indices = [m[0] for m in matched]
    raw_ratings = np.array([m[1] for m in matched], dtype=np.float32)

    # Center weights around 2.5 so 4-5 star ratings pull positively and 1-2 star push away
    weights = raw_ratings - 2.5
    if np.all(weights <= 0):
        weights = raw_ratings / 5.0

    # Collaborative filtering score via SVD item factors
    rated_svd = svd_factors[rated_indices]          # (n_rated, 20)
    svd_sim = svd_factors @ rated_svd.T             # (n_movies, n_rated)
    collab_raw = svd_sim @ weights
    collab_score = min_max_norm(collab_raw)

    # Content-based filtering score via TF-IDF cosine similarity
    rated_tfidf = tfidf_matrix[rated_indices]       # (n_rated, vocab)
    tfidf_sim = (tfidf_matrix @ rated_tfidf.T).toarray()  # (n_movies, n_rated)
    content_raw = tfidf_sim @ weights
    content_score = min_max_norm(content_raw)

    # 60/40 Hybrid Blend
    hybrid_score = 0.6 * collab_score + 0.4 * content_score

    # Combined contribution per rated movie for human-readable explanations
    combined_contrib = (0.6 * svd_sim + 0.4 * tfidf_sim) * np.maximum(weights, 0.1)

    candidates = np.argsort(hybrid_score)[::-1]
    recs = []
    for idx in candidates:
        tid = idx_to_tmdb[idx]
        if tid in exclude_tmdbs:
            continue

        best_ref_pos = int(np.argmax(combined_contrib[idx]))
        _, ref_rating, ref_title = matched[best_ref_pos]
        star_label = int(round(ref_rating))
        clean_ref = ref_title.split(" (")[0]
        reason = f"Because you rated {clean_ref} {star_label}★"

        recs.append(
            RecommendedItem(
                tmdb_id=tid,
                score=round(float(hybrid_score[idx]), 4),
                reason=reason,
            )
        )
        if len(recs) >= req.top_k:
            break

    return RecommendResponse(strategy="hybrid", recommendations=recs)


@app.get("/health")
def health_check():
    return {
        "status": "ok" if MODEL_STORE["loaded"] else "artifacts_missing",
        "loaded": MODEL_STORE["loaded"],
    }


@app.post("/recommend", response_model=RecommendResponse)
def recommend(req: RecommendRequest):
    if not MODEL_STORE["loaded"]:
        raise HTTPException(
            status_code=503,
            detail="ML artifacts not loaded. Run train.py in ml-service/ first.",
        )

    if len(req.ratings) < 5:
        return cold_start_recommend(req)
    return hybrid_recommend(req)
