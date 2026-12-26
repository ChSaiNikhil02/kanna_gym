from datetime import date, datetime
from zoneinfo import ZoneInfo
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    PORT: int = 4000
    ENV: str = "development"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,https://localhost,http://localhost"

    DATABASE_URL: str = ""
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "Kanna Gym"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = "postgres"
    DB_SSL: bool = False
    DB_POOL_MIN: int = 2
    DB_POOL_MAX: int = 20

    JWT_SECRET: str = "kanna-gym-access-secret-change-in-production-2026"
    JWT_REFRESH_SECRET: str = "kanna-gym-refresh-secret-change-in-production-2026"
    JOB_SECRET: str = "kanna-gym-job-secret-change-in-production-2026"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 43200  # 30 days (live can_use_app check still revokes instantly!)
    REFRESH_TOKEN_EXPIRE_DAYS: int = 365      # 1 year (stay logged in until user taps Logout)

    APP_TODAY: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def get_today(self) -> date:
        if self.APP_TODAY and len(self.APP_TODAY.strip()) == 10:
            try:
                return date.fromisoformat(self.APP_TODAY.strip())
            except ValueError:
                pass
        return datetime.now(ZoneInfo("Asia/Kolkata")).date()

    def get_today_iso(self) -> str:
        return self.get_today().isoformat()


settings = Settings()
