import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Optional
import asyncpg
from dotenv import load_dotenv
from pydantic_settings import BaseSettings

from db import initialize_supabase, get_supabase_client

load_dotenv()

class Settings(BaseSettings):
    # 从环境变量中读取 PostgreSQL 连接串
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://user:password@host/dbname")
    
# 实例化配置
settings = Settings()

# 全局数据库连接池
pool: Optional[asyncpg.Pool] = None

app = FastAPI()

# 允许跨域请求 (CORS) - 必须配置，否则 Next.js (3000) 无法访问 FastAPI (8000)
origins = [
    "http://localhost:3000",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """在应用启动时创建数据库连接池"""
    global pool
    try:
        pool = await asyncpg.create_pool(settings.DATABASE_URL)
        print("Database connection pool established successfully.")
    except Exception as e:
        print(f"Failed to connect to database: {e}")
        # 在实际生产环境中，这里应该使用日志记录并可能停止启动
        pool = None

    

@app.on_event("shutdown")
async def shutdown_event():
    """在应用关闭时关闭数据库连接池"""
    global pool
    if pool:
        await pool.close()
        print("Database connection pool closed.")


# --- 模拟数据库/核心数据 ---

# 1. 模拟物料库 (Material Library) - 包含价格
MATERIAL_LIBRARY: Dict[str, dict] = {
    "FAB001": {"name": "Woven Cotton Denim", "unit": "meter", "price": 4.50, "type": "Fabric"},
    "ZIP001": {"name": "#5 YKK Zipper", "unit": "piece", "price": 1.20, "type": "Trim"},
    "THD001": {"name": "Polyester Thread", "unit": "roll", "price": 0.05, "type": "Trim"}, # 价格是每米的等效价格
}

# 2. 模拟款式属性 (Style Attributes) - 包含影响SAM的因子
STYLE_ATTRIBUTES: Dict[str, float] = {
    "Slim Fit": 15.0,        # 基础 SAM (分钟)
    "Oversize": 18.0,        # 略高 SAM
    "Intricate Construction": 25.0, # 高 SAM
}

# 3. 模拟工厂费率 (Factory Rate)
FACTORY_RATE = {
    "FACTORY_A": {"labor_rate_per_min": 0.08, "overhead_percentage": 0.40} # $0.08/分钟, 40% 间接费用
}

# --- Pydantic 模型定义 (请求和响应体结构) ---

class MaterialResponse(BaseModel):
    id: str
    name: str
    unit: str

class ComponentInput(BaseModel):
    material_id: str
    consumption: float

class CostCalculationRequest(BaseModel):
    style_fit: str
    components: List[ComponentInput]
    factory_id: str

class CostCalculationResponse(BaseModel):
    material_cost: float
    labor_cost: float
    total_fob_cost: float

# --- 接口实现 ---

@app.get("/styles/attributes")
async def get_style_attributes():
    """Step 1: 获取款式属性列表"""
    return {"fits": list(STYLE_ATTRIBUTES.keys())}

    # if not pool:
    #     raise HTTPException(status_code=503, detail="Database connection not available")

    # # 查询 style_attributes 表
    # query = "SELECT fit_name, base_sam FROM style_attributes;"
    
    # # 获取所有行
    # records = await pool.fetch(query)
    
    # # 构建前端需要的响应结构
    # fits_data = {r['fit_name']: r['base_sam'] for r in records}
    
    # return {"fits": list(fits_data.keys()), "data": fits_data}

@app.get("/materials", response_model=List[MaterialResponse])
async def get_material_library():
    """Step 2: 获取物料库列表"""
    response_list = []
    for id, data in MATERIAL_LIBRARY.items():
        response_list.append(MaterialResponse(id=id, name=data["name"], unit=data["unit"]))
    return response_list

@app.post("/cost/calculate", response_model=CostCalculationResponse)
async def calculate_cost(request: CostCalculationRequest):
    """Step 3: 计算最终成本"""
    
    # 1. 计算 Material Cost
    material_cost = 0.0
    for comp in request.components:
        material_data = MATERIAL_LIBRARY.get(comp.material_id)
        if material_data:
            # Component Cost = Consumption * Unit Price
            component_cost = comp.consumption * material_data["price"]
            material_cost += component_cost
    
    # 2. 计算 Labor & Overhead Cost
    
    # a. 获取 SAM (Standard Allowed Minutes)
    sam = STYLE_ATTRIBUTES.get(request.style_fit, 15.0) # 默认 15.0 分钟
    
    # b. 获取工厂费率
    factory_data = FACTORY_RATE.get(request.factory_id)
    if not factory_data:
        # 实际应用中应该抛出 HTTP 异常
        raise ValueError("Invalid Factory ID") 
        
    rate_per_min = factory_data["labor_rate_per_min"]
    overhead_rate = factory_data["overhead_percentage"]
    
    # c. Labor Cost = SAM * Rate/min
    labor_cost_base = sam * rate_per_min
    
    # d. Total Labor & Overhead = Base Labor * (1 + Overhead %)
    labor_and_overhead_cost = labor_cost_base * (1 + overhead_rate)
    
    # 3. 计算 Total FOB Cost
    total_fob_cost = material_cost + labor_and_overhead_cost
    
    # 4. 返回结果
    return CostCalculationResponse(
        material_cost=round(material_cost, 2),
        labor_cost=round(labor_and_overhead_cost, 2), # 这里直接返回包含间接费用的总劳动成本
        total_fob_cost=round(total_fob_cost, 2)
    )