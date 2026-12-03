# 🛒 Sougui – Intelligent E-Commerce Platform

![Angular](https://img.shields.io/badge/Angular-17-DD0031?logo=angular&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-Backend-000000?logo=flask&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![MLflow](https://img.shields.io/badge/MLflow-Tracking-0194E2?logo=mlflow&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-LLM-black)

**Sougui** is an e-commerce platform developed as part of an Integrated Project (*Projet Intégré*) at **ESPRIT – School of Engineering**. It combines modern web technologies, Artificial Intelligence, Machine Learning and data-driven services to deliver an intelligent shopping experience.

---

## ✨ Features

- 🛍️ [Product catalog with search and filters]
- 🤖 AI shopping assistant powered by **Llama 3.2** (running locally with Ollama)
- 🖼️ Image understanding with **LLaVA** [e.g. product recognition from a photo]
- 🎯 [ML feature: recommendations / price prediction / classification] using **Scikit-learn**
- 📈 ML experiment tracking and model management with **MLflow**
- 📊 Real-time service monitoring with **Prometheus** and **Grafana**
- 🔐 [Authentication and user / admin roles]
- 🐳 Fully containerized backend infrastructure with **Docker Compose**

## 🖼️ Screenshots

| Home | AI Assistant |
|---|---|
| ![Home](docs/home.png) | ![AI Assistant](docs/assistant.png) |

| MLflow | Grafana |
|---|---|
| ![MLflow](docs/mlflow.png) | ![Grafana](docs/grafana.png) |

## 🏗️ Architecture

Sougui follows a modular architecture that separates the frontend, backend, database and AI/ML services.

```text
                 ┌──────────────────────┐
                 │   Angular Frontend   │
                 │      Port 4200       │
                 └──────────┬───────────┘
                            │
                            ▼
                 ┌──────────────────────┐
                 │     Flask Backend    │
                 │      Port 5000       │
                 └──────────┬───────────┘
                            │
             ┌──────────────┼──────────────┐
             ▼              ▼              ▼
       PostgreSQL       AI Services     ML Models
                        (Ollama)       (MLflow)

       Monitoring & Experiment Tracking
       ├── MLflow      : 5001
       ├── Prometheus  : 9090
       └── Grafana     : 3000
```

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Angular 17, TypeScript |
| Backend | Python, Flask |
| Database | PostgreSQL 15 |
| Artificial Intelligence | Ollama, Llama 3.2, LLaVA |
| Machine Learning | Python, Scikit-learn |
| Experiment Tracking | MLflow |
| Monitoring | Prometheus, Grafana |
| Containerization | Docker, Docker Compose |
| Version Control | Git, GitHub |

## 🧠 AI & Machine Learning

- **Machine Learning:** integration of trained ML models into the platform.
- **MLflow:** tracking, comparison and management of ML experiments.
- **Ollama:** local execution of AI models, with no external API required.
- **Llama 3.2:** language model used for [chat assistant / product descriptions / ...].
- **LLaVA:** vision-language model used for [image analysis / ...].

## 📂 Project Structure

```text
Projet-pi-4eme-/
│
├── sougui_frontend/
│   └── src/
│       └── app/
│           ├── components/
│           ├── services/
│           └── ...
│
├── sougui_backend/
│   ├── config/
│   ├── models/
│   ├── scripts/
│   ├── tests/
│   ├── mlruns/
│   ├── requirements.txt
│   ├── docker-compose.yml
│   └── ...
│
└── README.md
```

## ⚙️ Installation & Setup

### 1. Prerequisites

- [Python 3.x](https://www.python.org/)
- [Node.js 18+](https://nodejs.org/) and npm
- Angular CLI 17 (`npm install -g @angular/cli@17`)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Git](https://git-scm.com/)
- [Ollama](https://ollama.com/)

### 2. Clone the repository

```bash
git clone https://github.com/Yasmine-Benmanaa/Projet-pi-4eme-.git
cd Projet-pi-4eme-
```

### 3. Configure environment variables

Create a `.env` file in `sougui_backend/` (use `.env.example` as a template):

```env
POSTGRES_USER=your_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=sougui
OLLAMA_URL=http://host.docker.internal:11434
```

> ⚠️ Never commit your `.env` file. If Flask runs inside Docker while Ollama runs on your machine, use `host.docker.internal` instead of `localhost`.

### 4. Start the backend and infrastructure

```bash
docker compose -f sougui_backend/docker-compose.yml up --build
```

This starts PostgreSQL, Flask, MLflow, Prometheus and Grafana.

### 5. Configure Ollama

Make sure Ollama is running locally, then pull the required models:

```bash
ollama pull llama3.2
ollama pull llava
```

### 6. Start the frontend

```bash
cd sougui_frontend
npm install
npx ng serve
```

Open the application at **http://localhost:4200**.

## 📊 Services & Ports

| Service | URL |
|---|---|
| Angular Frontend | http://localhost:4200 |
| Flask API | http://localhost:5000 |
| MLflow | http://localhost:5001 |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3000 |
| Ollama | http://localhost:11434 |

## 🧪 Tests

```bash
# Backend
cd sougui_backend
pytest tests/

# Frontend
cd sougui_frontend
npx ng test
```

## 🔐 Security

Configure database settings and service credentials with environment variables. Do not commit:

- Database passwords
- API keys
- Authentication secrets
- Production credentials

## 🎯 Project Objectives

- Develop a modular e-commerce web application.
- Integrate Artificial Intelligence and Machine Learning services.
- Manage application data with PostgreSQL.
- Track Machine Learning experiments with MLflow.
- Deploy the backend infrastructure with Docker.
- Monitor application services with Prometheus and Grafana.

## 👩‍💻 Author

**Yasmine Benmanaa**
Engineering student at ESPRIT – School of Engineering

[LinkedIn]([ton-lien]) · [Email]([ton-email])

## 📄 License

This project is licensed under the MIT License.

---

⭐ *Sougui – Combining E-Commerce, Artificial Intelligence and Data Technologies.*
