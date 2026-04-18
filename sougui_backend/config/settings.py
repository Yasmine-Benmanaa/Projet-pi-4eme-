import os

class Config:
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://postgres:123456789@localhost:5432/SOUGUI-DW"
    )
    # Ollama local — chatbot SQL
    OLLAMA_URL          = os.getenv("OLLAMA_URL",          "http://localhost:11434")
    OLLAMA_MODEL        = os.getenv("OLLAMA_MODEL",        "llama3.2")
    # Ollama local — analyse d'image (vision)
    OLLAMA_VISION_MODEL = os.getenv("OLLAMA_VISION_MODEL", "llava")

    DEBUG = True