from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    # Supabase URL 和 Key
    SUPABASE_URL: str = "https://pcrwhgjrfnftcojdngog.supabase.co"
    SUPABASE_KEY: str = "sb_publishable_0Lw2PAH3mcp8fhkXngIokA_oN8RCaad"

    class Config:
        # Pydantic v1 的旧用法:
        # env_file = ".env"
        # env_file_encoding = 'utf-8'
        # Pydantic v2 (或更高版本) 的用法:
        # model_config = SettingsConfigDict(env_file='.env', env_file_encoding='utf-8')
        pass

settings = Settings()

from supabase import create_client, Client

supabase: Client = None

# 在应用启动时调用的函数
def initialize_supabase():
    global supabase
    if supabase is None:
        supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
        print("Supabase 客户端已初始化")

# FastAPI 依赖项函数
def get_supabase_client() -> Client:
    # 确保在路由被调用时，客户端已经被初始化
    if supabase is None:
        # 如果应用是同步启动的，需要再次初始化 (不推荐，最好在应用启动事件中初始化)
        # 或者直接抛出错误
        raise RuntimeError("Supabase 客户端未初始化。")
    return supabase

initialize_supabase()
client = get_supabase_client()
print(client)
resp = client.table("factory_rates").select("*").execute()
print(resp)