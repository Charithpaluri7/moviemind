# MovieMind

A full-stack personalized movie discovery and hybrid ML recommendation platform built with **React (Vite + Tailwind CSS)**, **Node.js + Express + MongoDB**, **Python FastAPI + Scikit-learn**, and the **TMDB API**.

## Architecture

- **`client/`**: React 18 SPA with JWT authentication, live TMDB search, genre filtering, YouTube trailer embeds, 1–5 star ratings & reviews, and Watchlist/Watched management.
- **`server/`**: Express REST API with Mongoose models (`User`, `Rating`), bcrypt/JWT auth, TMDB API proxy with 5-minute TTL caching, and ML recommendation orchestration with graceful TMDB fallback.
- **`ml-service/`**: FastAPI microservice running a 60/40 Hybrid Recommendation Engine (`TruncatedSVD` collaborative filtering + `TF-IDF` content-based filtering) trained on MovieLens Small (`ml-latest-small`).
- **`scripts/generate_guide_pdf.py`**: Generates `PROJECT_GUIDE.pdf` with architecture diagrams, ML pipeline explanations, setup checklist, run commands, and interview Q&A.

## Quick Start

1. **Download MovieLens Small** (`ml-latest-small.zip`) from https://files.grouplens.org/datasets/movielens/ml-latest-small.zip and place `movies.csv`, `ratings.csv`, and `links.csv` into `ml-service/data/`.
2. **Copy `.env.example` to `.env`** in `ml-service/`, `server/`, and `client/`, and add your `MONGO_URI`, `JWT_SECRET`, and `TMDB_API_KEY`.
3. **Train & start ML Service (Port 8000)**:
   ```bash
   cd ml-service
   pip install -r requirements.txt
   python train.py
   uvicorn app:app --host 0.0.0.0 --port 8000 --reload
   ```
4. **Start Express Backend (Port 5000)**:
   ```bash
   cd server
   npm install
   npm run dev
   ```
5. **Start React Frontend (Port 5173)**:
   ```bash
   cd client
   npm install
   npm run dev
   ```

See `PROJECT_GUIDE.pdf` for the complete walkthrough and interview cheat sheet.
