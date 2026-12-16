#!/usr/bin/env bash
# ==============================================================================
# EMI - FALCK · Sistema Inteligente de Despacho de Ambulancias
# Script de Inicio Rápido Unificado
# ==============================================================================
set -e

PORT="${PORT:-8055}"
HOST="${HOST:-127.0.0.1}"

echo "================================================================="
echo "🚑 INICIANDO SISTEMA DE DESPACHO INTELIGENTE (GRUPO EMI - FALCK)"
echo "🌐 URL Principal:     http://${HOST}:${PORT}/"
echo "📚 Swagger API Docs:  http://${HOST}:${PORT}/docs"
echo "📡 Canal WebSocket:   ws://${HOST}:${PORT}/ws"
echo "💾 Base de Datos:     backend/data/dispatch.db"
echo "================================================================="

# Instalar dependencias si no existen
if ! python3 -c "import fastapi, uvicorn" &>/dev/null; then
    echo "📦 Instalando dependencias de Python..."
    pip3 install -r requirements.txt
fi

python3 run_server.py "${PORT}"
