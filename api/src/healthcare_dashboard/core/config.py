from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    environment: str = "local"
    database_url: str = (
        "postgresql+psycopg://healthcare:healthcare@localhost:5432/healthcare_dashboard"
    )
    auto_seed: bool = True
    seed_patient_count: int = 200
    cors_origins: list[str] = ["http://localhost:5173"]


settings = Settings()
