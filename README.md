# CHURNÉ — Customer Churn Prediction & Retention

A full-stack customer intelligence app that predicts churn, explains predictions with SHAP, simulates retention scenarios, and helps prioritise outreach.

> 🔗 **Live Demo:** https://churne.onrender.com
> 📂 **Source Code:** [github.com/vivekj2411/churne](https://github.com/vivekj2411/churne)

## ✨ Features

| Feature | Description |
|---|---|
| 🔮 Churn prediction | Scores customers with a saved scikit-learn pipeline |
| 🧠 SHAP explanations | Shows the factors behind each prediction |
| 🎛️ What-if simulator | Change customer attributes and compare risk |
| 💡 Retention recommendations | Generates rule-based next-best actions |
| 💰 ROI calculator | Estimates campaign value from user assumptions |
| 🌌 Customer universe | Interactive 3D view of customer segments |
| 📂 Bulk CSV scoring | Scores up to 2,000 customer records |
| 📊 Model health | Shows metrics, calibration, fairness and drift |
| 📝 Feedback ledger | Records outcomes without retraining automatically |
| 🐳 One-command deployment | Multi-stage Docker build + Render blueprint |

## 🛠️ Tech Stack

**Backend**

- Python 3.13
- FastAPI + Uvicorn
- SQLite
- Pandas + NumPy

**Machine Learning**

- scikit-learn
- Gradient Boosting
- SHAP
- Joblib
- Matplotlib / Seaborn evaluation plots

**Frontend**

- React 18
- TypeScript
- Vite
- Tailwind CSS
- Three.js / React Three Fiber
- Recharts

## 📁 Project Structure

```text
churne/
├── backend/          # FastAPI app, routers, database and inference
├── ml/               # Training, features, SHAP, segmentation, retention
├── frontend/         # React + TypeScript + Vite application
├── models/           # Saved model artifacts and evaluation plots
├── data/             # Raw dataset and processed predictions
├── tests/            # API and ML tests
├── docs/             # Architecture, API, dataset and model card
├── Dockerfile
├── render.yaml
└── requirements.txt
```

## 🤖 Model

The saved model is a **Gradient Boosting** pipeline selected by out-of-fold PR-AUC. It uses 17 customer attributes, excludes `gender` and `SeniorCitizen` from model inputs, and uses a tuned decision threshold of `0.19`.

Full metrics, calibration, fairness checks, confusion matrix and model version are available on the **Model Health** page.

## 🚀 Quick Start

### Prerequisites

- Python 3.13+
- Node.js 20+
- npm

### Backend setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### Build the frontend

```powershell
cd frontend
npm ci
npm run build
cd ..
```

### Run the full app

```powershell
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open:

- App: `http://127.0.0.1:8000`
- API docs: `http://127.0.0.1:8000/docs`
- Health: `http://127.0.0.1:8000/health`

### Frontend development

Run the API and Vite separately:

```powershell
# Terminal 1
python -m uvicorn backend.main:app --reload --port 8000
```

```powershell
# Terminal 2
cd frontend
npm run dev
```

Vite runs at `http://localhost:5173`.

## ⚙️ Environment Variables

Copy `.env.example` to `.env` only if you need overrides.

| Variable | Default | Purpose |
|---|---|---|
| `CHURNE_DB_PATH` | `data/churne.db` | SQLite feedback database |
| `CORS_ORIGINS` | Local Vite URLs | Allowed frontend origins |
| `VITE_API_URL` | `/api` | Frontend API base URL |

## 🔗 API Routes

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Readiness and model check |
| `POST` | `/api/predict` | Score one customer |
| `POST` | `/api/predict/explain` | Explain a customer profile |
| `POST` | `/api/predict/bulk` | Score a CSV file |
| `GET` | `/api/customers` | List and filter customers |
| `GET` | `/api/customers/{id}` | Customer details |
| `POST` | `/api/simulate` | Run a what-if scenario |
| `POST` | `/api/recommendations` | Get retention actions |
| `POST` | `/api/roi` | Calculate campaign ROI |
| `GET` | `/api/dashboard/summary` | Dashboard metrics |
| `GET` | `/api/universe` | Data for the 3D customer view |
| `GET` | `/api/model/health` | Metrics, fairness and calibration |
| `GET` | `/api/model/explainability` | Global SHAP data |
| `POST` | `/api/feedback` | Save an observed outcome |

Full interactive documentation is available at `/docs`.

## 🐳 Deployment

The project is deployed as a single Docker service on Render.

```text
GitHub → Render Blueprint → render.yaml → Docker build → Live URL
```

### Render setup

1. Push the project to GitHub.
2. Open Render and choose **New → Blueprint**.
3. Select the repository.
4. Render reads `render.yaml` and creates the `churne` web service.
5. Wait for the Docker build and health check.

If configuring manually:

```text
Runtime: Docker
Dockerfile: ./Dockerfile
Health Check: /health
Environment: CHURNE_DB_PATH=/tmp/churne.db
```

### 🔗 Live Link

**Live:** https://churne.onrender.com

Replace the placeholder in **three places** after Render gives you the URL:

1. The **Live Demo badge** at the top of this file.
2. The **Live Demo line** under the badges.
3. The link in this Deployment section.

Example:

```markdown
[Live Demo](https://churne.onrender.com)
```

Get the exact URL from the Render service page. If `churne` is already taken, Render may give a URL like:

```text
https://churne-a1b2.onrender.com
```

**Note:** Render's free service sleeps after inactivity, so the first request may take up to a minute. Feedback stored in `/tmp/churne.db` resets when the service restarts.

## 🧪 Tests

```powershell
python -m pytest tests -q
```

```powershell
cd frontend
npm run typecheck
npm run build
```

## 📚 Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Dataset details](docs/DATASET.md)
- [Model card](docs/MODEL_CARD.md)

## 📊 Dataset

IBM Telco Customer Churn dataset: 7,043 customers and 26.54% observed churn. The model is a portfolio demonstration trained on a public dataset, not a validated production decision system.

## 👤 Author

**Vivek**  
GitHub: [vivekj2411](https://github.com/vivekj2411)
