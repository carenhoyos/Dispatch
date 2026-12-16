import uvicorn, os, sys

if __name__ == "__main__":
    # Check custom port from environment or arguments, default to 8055 to prevent any collision
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8055))
    host = os.environ.get("HOST", "127.0.0.1")
    
    print("=" * 65)
    print(f"🚀 SISTEMA INTEGRAL DE DESPACHO DE AMBULANCIAS (GRUPO EMI - FALCK)")
    print(f"🌐 Servidor Web & API REST: http://{host}:{port}/")
    print(f"📚 Documentación Swagger:   http://{host}:{port}/docs")
    print(f"📡 WebSocket en vivo:       ws://{host}:{port}/ws")
    print(f"💾 Persistencia SQLite:     backend/data/dispatch.db")
    print("=" * 65)
    
    uvicorn.run("backend.main:app", host=host, port=port, log_level="info")
