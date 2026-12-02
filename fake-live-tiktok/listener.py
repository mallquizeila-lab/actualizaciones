#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Fake Live TikTok — ESCUCHA-REGALOS
----------------------------------
Se conecta al LIVE de TikTok (con la libreria TikTokLive, sin navegador) y reenvia
los eventos (regalos, comentarios, likes, entradas) por WebSocket a la pagina del
overlay (overlay/index.html), que es la que OBS filma y manda a TikTok.

Uso:
    python listener.py            # se conecta al LIVE real (usuario del config.json)
    python listener.py --demo     # modo DEMO: inventa regalos para probar el overlay sin TikTok

El overlay se conecta solo a  ws://localhost:<puerto_ws>  (ver config.json).
"""
import asyncio
import json
import os
import random
import sys

RAIZ = os.path.dirname(os.path.abspath(__file__))

def cargar_config():
    with open(os.path.join(RAIZ, "config.json"), "r", encoding="utf-8") as f:
        return json.load(f)

CFG = cargar_config()
PUERTO = int(CFG.get("puerto_ws", 8765))

# --- WebSocket: mantenemos la lista de pantallas (overlay) conectadas y les reenviamos todo ---
import websockets

CLIENTES = set()

async def registrar(ws):
    CLIENTES.add(ws)
    print(f"[ws] overlay conectado ({len(CLIENTES)} en total)")
    try:
        # al conectar, le mandamos la configuracion (regalos, meta, voz) para que no tenga que leer archivos
        await ws.send(json.dumps({"tipo": "config", "config": CFG}, ensure_ascii=False))
    except Exception:
        pass
    try:
        await ws.wait_closed()
    finally:
        CLIENTES.discard(ws)
        print(f"[ws] overlay desconectado ({len(CLIENTES)} en total)")

async def emitir(evento: dict):
    """Manda un evento (dict) a todas las pantallas conectadas."""
    if not CLIENTES:
        return
    msg = json.dumps(evento, ensure_ascii=False)
    muertos = []
    for ws in list(CLIENTES):
        try:
            await ws.send(msg)
        except Exception:
            muertos.append(ws)
    for ws in muertos:
        CLIENTES.discard(ws)

def ev_regalo(nombre_regalo, usuario, cantidad, valor):
    return {"tipo": "regalo", "regalo": nombre_regalo, "usuario": usuario,
            "cantidad": int(cantidad or 1), "valor": int(valor or 0)}

# --- MODO DEMO: inventa regalos y comentarios para probar el overlay sin TikTok ---
async def bucle_demo():
    print("[demo] Modo DEMO: inventando regalos cada pocos segundos…")
    nombres = ["toni_99", "nofi_baila", "maru_23", "lu_rez", "jose.ok", "sol_dev", "karo"]
    while True:
        await asyncio.sleep(random.uniform(2.5, 5))
        regalos = list(CFG.get("regalos", {}).items())  # re-lee por si cambió en el panel
        if not regalos:
            continue
        clave, meta = random.choice(regalos)
        await emitir(ev_regalo(clave, random.choice(nombres),
                               random.randint(1, 3), meta.get("valor", 1)))
        if random.random() < 0.4:
            await emitir({"tipo": "comentario", "usuario": random.choice(nombres),
                          "texto": random.choice(["jajaja", "otra rosa!", "sube la galaxia", "que baile bien"]) })

# --- MODO REAL: conecta a TikTok LIVE ---
async def correr_tiktok():
    from TikTokLive import TikTokLiveClient
    from TikTokLive.events import GiftEvent, CommentEvent, LikeEvent, JoinEvent, ConnectEvent

    usuario = CFG.get("usuario_tiktok", "").strip()
    if not usuario:
        print("Falta 'usuario_tiktok' en config.json"); return
    cliente = TikTokLiveClient(unique_id=usuario)
    valores = {k: v.get("valor", 0) for k, v in CFG.get("regalos", {}).items()}

    @cliente.on(ConnectEvent)
    async def al_conectar(e):
        print(f"[tiktok] Conectado al LIVE de {usuario}")
        await emitir({"tipo": "estado", "texto": "en vivo"})

    @cliente.on(GiftEvent)
    async def al_regalo(e):
        # Los regalos "en racha" (streakable) llegan varias veces; solo contamos cuando termina la racha.
        try:
            racha = getattr(getattr(e, "gift", None), "streakable", False)
            fin = getattr(e, "repeat_end", True) or not getattr(e, "streaking", False)
            if racha and not fin:
                return
        except Exception:
            pass
        g = getattr(e, "gift", None)
        nombre = getattr(g, "name", None) or getattr(g, "info", {}) and getattr(getattr(g, "info", None), "name", "Regalo") or "Regalo"
        cuantos = getattr(e, "repeat_count", None) or getattr(e, "count", None) or 1
        u = getattr(e, "user", None)
        quien = getattr(u, "nickname", None) or getattr(u, "unique_id", None) or "alguien"
        diamantes = getattr(g, "diamond_count", 0) or 0
        reg = CFG.get("regalos", {}).get(nombre) or {}
        base = reg.get("valor")
        valor = (base if base is not None else diamantes) * int(cuantos)
        print(f"[tiktok] 🎁 {quien} -> {nombre} x{cuantos} ({valor})")
        await emitir(ev_regalo(nombre, quien, cuantos, valor))

    @cliente.on(CommentEvent)
    async def al_comentario(e):
        u = getattr(e, "user", None)
        quien = getattr(u, "nickname", None) or getattr(u, "unique_id", None) or "alguien"
        await emitir({"tipo": "comentario", "usuario": quien, "texto": getattr(e, "comment", "")})

    while True:
        try:
            await cliente.start()
        except Exception as ex:
            print(f"[tiktok] Desconectado ({ex}). Reintento en 10 s…")
            await emitir({"tipo": "estado", "texto": "reconectando"})
            await asyncio.sleep(10)

async def vigilar_config():
    """Si editas config.json (p.ej. desde el panel de ShortForge), recarga y reenvía al overlay en vivo."""
    global CFG
    ruta = os.path.join(RAIZ, "config.json")
    ultimo = os.path.getmtime(ruta) if os.path.exists(ruta) else 0
    while True:
        await asyncio.sleep(2)
        try:
            m = os.path.getmtime(ruta)
            if m != ultimo:
                ultimo = m
                CFG = cargar_config()
                await emitir({"tipo": "config", "config": CFG})
                print("[config] Cambio detectado: recargada y enviada al overlay")
        except Exception:
            pass

async def main():
    demo = "--demo" in sys.argv
    async with websockets.serve(registrar, "localhost", PUERTO):
        print(f"[ws] Escuchando overlays en ws://localhost:{PUERTO}")
        asyncio.create_task(vigilar_config())
        if demo:
            await bucle_demo()
        else:
            await correr_tiktok()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nChau 👋")
