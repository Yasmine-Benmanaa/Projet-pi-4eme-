import os

class Config:
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://postgres:1313@localhost:5432/SOUGUI-DW"
    )
    # Ollama local — chatbot SQL
    OLLAMA_URL          = os.getenv("OLLAMA_URL",          "http://localhost:11434")
    OLLAMA_MODEL        = os.getenv("OLLAMA_MODEL",        "llama3.2")
    # Ollama local — analyse d'image (vision)
    OLLAMA_VISION_MODEL = os.getenv("OLLAMA_VISION_MODEL", "llava")

    # Anthropic API — fonctionnalités IA créatives
    # Mets ta clé ici ou dans la variable d'environnement ANTHROPIC_API_KEY
    ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "sk-ant-REMPLACE_PAR_TA_CLE")

    DEBUG = True