from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    redis_url: str
    redis_stream: str = "nexa:events"
    chroma_host: str = "chroma"
    chroma_port: int = 8000
    chroma_collection: str = "nexa_knowledge"

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 480

    llm_base_url: str | None = None
    llm_api_key: str | None = None
    llm_model: str | None = None

    cors_origins: str = "http://localhost:3000"
    environment: str = "development"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    @property
    def cors_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]


settings = Settings()
