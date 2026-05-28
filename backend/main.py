from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import uvicorn

from backend.api.routes import router as api_router


app = FastAPI(
    title="Smart Mirror - Virtual Fitting Room API",
    description="服装店智能魔镜系统后端API - 提供身形姿态估计和服装形变计算服务",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

app.mount("/data", StaticFiles(directory="data"), name="data")


@app.get("/")
async def root():
    return {
        "name": "Smart Mirror Backend",
        "version": "1.0.0",
        "status": "running",
        "endpoints": {
            "health": "/api/health",
            "clothing_list": "/api/clothing",
            "calculate_deformation": "/api/calculate-deformation",
            "websocket": "/ws/pose-stream"
        }
    }


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        ws_ping_interval=30,
        ws_ping_timeout=120
    )
