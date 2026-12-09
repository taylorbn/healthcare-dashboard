from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    environment: str = "local"
    # Required: credentials only ever come from the environment.
    database_url: str
    # Off unless asked for, so a deployment never seeds fake patients by omission.
    auto_seed: bool = False
    seed_patient_count: int = 200
    cors_origins: list[str] = ["http://localhost:5173"]
    # The practice's local timezone: defines "today" for clinic-day rules and
    # the dates shown in generated text. Any IANA name.
    clinic_timezone: ZoneInfo = ZoneInfo("America/New_York")


settings = Settings()
