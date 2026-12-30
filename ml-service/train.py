"""
Offline training and evaluation pipeline for the MovieMind Hybrid Recommendation Engine.

Pipeline steps:
1. Load MovieLens Small CSVs (movies.csv, ratings.csv, links.csv) and map movieId -> tmdbId.
2. Perform an 80/20 chronological split per user history and evaluate TruncatedSVD(n_components=20)
   using RMSE, Precision@10, and Recall@10.
3. Train production Content-Based (TF-IDF) and Collaborative Filtering (TruncatedSVD) models
   on the full dataset.
4. Persist tfidf_matrix.pkl, svd_item_factors.pkl, and movie_index.pkl to ml-service/artifacts/.
"""

import os
import re
import math
import joblib
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from scipy.sparse import csr_matrix
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

load_dotenv()

DATA_DIR = os.getenv("DATA_DIR", "./data")
ARTIFACTS_DIR = os.getenv("ARTIFACTS_DIR", "./artifacts")
SVD_COMPONENTS = 20
RANDOM_STATE = 42


def clean_title(title: str) -> str:
    """Strip release year like '(1995)' and punctuation for cleaner TF-IDF tokens."""
    cleaned = re.sub(r"\(\d{4}\)", "", str(title))
    return re.sub(r"[^a-zA-Z0-9\s]", " ", cleaned).strip()


def load_and_map_data(data_dir: str):
    """Load movies, ratings, and links CSVs and join on movieId -> tmdbId."""
    movies_path = os.path.join(data_dir, "movies.csv")
    ratings_path = os.path.join(data_dir, "ratings.csv")
    links_path = os.path.join(data_dir, "links.csv")

    for path in (movies_path, ratings_path, links_path):
        if not os.path.exists(path):
            raise FileNotFoundError(
                f"Missing dataset file: {path}. Download ml-latest-small.zip and place CSVs in {data_dir}."
            )

    movies = pd.read_csv(movies_path)
    ratings = pd.read_csv(ratings_path)
    links = pd.read_csv(links_path)

    # Join movies.csv and links.csv on movieId so every movie maps cleanly to tmdbId
    merged = movies.merge(links[["movieId", "tmdbId"]], on="movieId", how="inner")
    merged = merged.dropna(subset=["tmdbId"]).copy()
    merged["tmdbId"] = merged["tmdbId"].astype(int)
    merged = merged.drop_duplicates(subset=["tmdbId"], keep="first").reset_index(drop=True)

    # Keep only ratings for mapped movies
    valid_movie_ids = set(merged["movieId"].tolist())
    ratings = ratings[ratings["movieId"].isin(valid_movie_ids)].copy()

    return merged, ratings


def split_train_test_by_user(ratings: pd.DataFrame, test_ratio: float = 0.2):
    """
    Split ratings 80/20 chronologically per user.
    Users with fewer than 5 ratings stay entirely in train to avoid empty histories.
    """
    train_parts = []
    test_parts = []

    sort_col = "timestamp" if "timestamp" in ratings.columns else "movieId"
    for _, group in ratings.groupby("userId"):
        group = group.sort_values(sort_col)
        n = len(group)
        if n < 5:
            train_parts.append(group)
        else:
            split_idx = max(1, int(math.floor(n * (1.0 - test_ratio))))
            train_parts.append(group.iloc[:split_idx])
            test_parts.append(group.iloc[split_idx:])

    train_df = pd.concat(train_parts, ignore_index=True)
    test_df = pd.concat(test_parts, ignore_index=True) if test_parts else pd.DataFrame(columns=ratings.columns)
    return train_df, test_df


def evaluate_svd(train_df: pd.DataFrame, test_df: pd.DataFrame, movie_ids: list):
    """
    Fit TruncatedSVD(n_components=20) on the mean-centered train user-item matrix
    and compute RMSE, Precision@10, and Recall@10 on the held-out test set.
    """
    if test_df.empty:
        print("Warning: Test set is empty; skipping offline evaluation.")
        return

    user_ids = sorted(train_df["userId"].unique().tolist())
    user_to_idx = {uid: i for i, uid in enumerate(user_ids)}
    movie_to_idx = {mid: j for j, mid in enumerate(movie_ids)}

    n_users = len(user_ids)
    n_movies = len(movie_ids)

    # Compute per-user mean rating on train set for mean-centering
    user_means_series = train_df.groupby("userId")["rating"].mean()
    user_means = np.array([user_means_series.get(uid, 3.5) for uid in user_ids], dtype=np.float32)

    rows = train_df["userId"].map(user_to_idx).values
    cols = train_df["movieId"].map(movie_to_idx).values
    centered_vals = (train_df["rating"].values - user_means[rows]).astype(np.float32)

    train_matrix = csr_matrix((centered_vals, (rows, cols)), shape=(n_users, n_movies))

    n_comp = min(SVD_COMPONENTS, min(n_users, n_movies) - 1)
    svd = TruncatedSVD(n_components=n_comp, random_state=RANDOM_STATE)
    user_factors = svd.fit_transform(train_matrix)  # (n_users, n_comp)
    item_components = svd.components_               # (n_comp, n_movies)

    # 1. RMSE on test_df
    sq_errors = []
    for row in test_df.itertuples(index=False):
        u_idx = user_to_idx.get(row.userId)
        m_idx = movie_to_idx.get(row.movieId)
        if u_idx is None or m_idx is None:
            continue
        pred = user_means[u_idx] + float(np.dot(user_factors[u_idx], item_components[:, m_idx]))
        pred = min(5.0, max(0.5, pred))
        sq_errors.append((pred - row.rating) ** 2)

    rmse = float(np.sqrt(np.mean(sq_errors))) if sq_errors else float("nan")

    # 2. Precision@10 and Recall@10 (relevant items: test rating >= 4.0)
    train_seen = train_df.groupby("userId")["movieId"].apply(set).to_dict()
    test_relevant = (
        test_df[test_df["rating"] >= 4.0]
        .groupby("userId")["movieId"]
        .apply(set)
        .to_dict()
    )

    precisions = []
    recalls = []
    k = 10

    for uid, rel_movies in test_relevant.items():
        if not rel_movies or uid not in user_to_idx:
            continue
        u_idx = user_to_idx[uid]
        scores = user_means[u_idx] + np.dot(user_factors[u_idx], item_components)

        # Mask out movies already rated in train
        for seen_mid in train_seen.get(uid, set()):
            m_idx = movie_to_idx.get(seen_mid)
            if m_idx is not None:
                scores[m_idx] = -np.inf

        top_k_indices = np.argpartition(scores, -k)[-k:]
        top_k_indices = top_k_indices[np.argsort(scores[top_k_indices])[::-1]]
        recommended_mids = {movie_ids[idx] for idx in top_k_indices}

        hits = len(recommended_mids & rel_movies)
        precisions.append(hits / k)
        recalls.append(hits / len(rel_movies))

    precision_at_10 = float(np.mean(precisions)) if precisions else 0.0
    recall_at_10 = float(np.mean(recalls)) if recalls else 0.0

    print("\n=== Offline Evaluation Results (80/20 User History Split) ===")
    print(f"Test Ratings Evaluated : {len(sq_errors)}")
    print(f"RMSE                   : {rmse:.4f}")
    print(f"Precision@10           : {precision_at_10:.4f}")
    print(f"Recall@10              : {recall_at_10:.4f}")
    print("=============================================================\n")


def train_and_save():
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    print(f"Loading MovieLens data from {DATA_DIR}...")
    movies_df, ratings_df = load_and_map_data(DATA_DIR)
    print(f"Loaded {len(movies_df)} mapped movies and {len(ratings_df)} ratings.")

    movie_ids = movies_df["movieId"].tolist()

    # Step 1: Offline 80/20 evaluation
    train_df, test_df = split_train_test_by_user(ratings_df, test_ratio=0.2)
    evaluate_svd(train_df, test_df, movie_ids)

    # Step 2: Content-Based Filtering (TF-IDF on title + genres)
    print("Fitting TF-IDF content matrix...")
    movies_df["genres_clean"] = movies_df["genres"].fillna("").str.replace("|", " ", regex=False)
    movies_df["genres_clean"] = movies_df["genres_clean"].replace("(no genres listed)", "")
    movies_df["title_clean"] = movies_df["title"].apply(clean_title)
    movies_df["text_features"] = (
        movies_df["title_clean"] + " " + movies_df["genres_clean"] + " " + movies_df["genres_clean"]
    ).str.strip()

    vectorizer = TfidfVectorizer(stop_words="english", max_features=10000, ngram_range=(1, 2))
    tfidf_matrix = vectorizer.fit_transform(movies_df["text_features"])
    tfidf_matrix = normalize(tfidf_matrix, norm="l2", axis=1)

    # Step 3: Collaborative Filtering (TruncatedSVD on full user-item rating matrix)
    print("Fitting TruncatedSVD(n_components=20) on full rating matrix...")
    user_ids = sorted(ratings_df["userId"].unique().tolist())
    user_to_idx = {uid: i for i, uid in enumerate(user_ids)}
    movie_to_idx = {mid: j for j, mid in enumerate(movie_ids)}

    user_means_series = ratings_df.groupby("userId")["rating"].mean()
    user_means = np.array([user_means_series.get(uid, 3.5) for uid in user_ids], dtype=np.float32)

    rows = ratings_df["userId"].map(user_to_idx).values
    cols = ratings_df["movieId"].map(movie_to_idx).values
    centered_vals = (ratings_df["rating"].values - user_means[rows]).astype(np.float32)

    full_matrix = csr_matrix((centered_vals, (rows, cols)), shape=(len(user_ids), len(movie_ids)))
    n_comp = min(SVD_COMPONENTS, min(len(user_ids), len(movie_ids)) - 1)
    svd = TruncatedSVD(n_components=n_comp, random_state=RANDOM_STATE)
    svd.fit(full_matrix)

    # Item latent factors: shape (n_movies, n_comp), L2-normalized for cosine similarity
    svd_item_factors = normalize(svd.components_.T, norm="l2", axis=1).astype(np.float32)

    # Step 4: Popularity & rating statistics for cold-start ranking
    stats = ratings_df.groupby("movieId")["rating"].agg(["mean", "count"]).reset_index()
    movies_df = movies_df.merge(stats, on="movieId", how="left")
    movies_df["mean"] = movies_df["mean"].fillna(3.0)
    movies_df["count"] = movies_df["count"].fillna(0).astype(int)

    # Weighted Bayesian popularity score (IMDb-style damped mean)
    global_mean = float(ratings_df["rating"].mean())
    m_threshold = 25.0
    v = movies_df["count"].astype(float)
    r = movies_df["mean"].astype(float)
    movies_df["popularity_score"] = (v / (v + m_threshold)) * r + (m_threshold / (v + m_threshold)) * global_mean

    movie_index = {
        "movies": movies_df[["movieId", "tmdbId", "title", "genres", "mean", "count", "popularity_score"]].to_dict(
            orient="records"
        ),
        "tmdb_to_idx": {int(row.tmdbId): idx for idx, row in movies_df.iterrows()},
        "idx_to_tmdb": movies_df["tmdbId"].astype(int).tolist(),
        "titles": movies_df["title"].tolist(),
        "genres": movies_df["genres"].fillna("").tolist(),
        "popularity_scores": movies_df["popularity_score"].to_numpy(dtype=np.float32),
    }

    # Step 5: Save artifacts
    joblib.dump(tfidf_matrix, os.path.join(ARTIFACTS_DIR, "tfidf_matrix.pkl"))
    joblib.dump(svd_item_factors, os.path.join(ARTIFACTS_DIR, "svd_item_factors.pkl"))
    joblib.dump(movie_index, os.path.join(ARTIFACTS_DIR, "movie_index.pkl"))

    print(f"Saved artifacts to {ARTIFACTS_DIR}:")
    print(" - tfidf_matrix.pkl")
    print(" - svd_item_factors.pkl")
    print(" - movie_index.pkl")


if __name__ == "__main__":
    train_and_save()
