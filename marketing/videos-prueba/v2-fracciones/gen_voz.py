import asyncio, json, edge_tts
VOZ = "es-PE-CamilaNeural"
RATE = "+2%"; PITCH = "+6Hz"
ESCENAS = {
 "s1":"¡Hola, amiguitos! Soy Libretín, tu amigo de ProfeTok. Hoy vamos a aprender algo riquísimo… ¡las fracciones! ¿Me acompañan?",
 "s2":"Miren esta deliciosa pizza. Está completita, enterita. A una cosa completa como esta la llamamos: un todo.",
 "s3":"Ahora, con mucho cuidado, la cortamos por la mitad. ¡Así! En dos partes iguales. Fíjense: las dos tienen el mismo tamaño.",
 "s4":"Si tomamos solo una de esas dos partes iguales, tenemos un medio. Se escribe uno, sobre dos. ¡Un medio!",
 "s5":"Pero podemos cortar un poquito más. ¡Ahora tenemos cuatro partes iguales! Una sola de ellas es un cuarto: uno sobre cuatro.",
 "s6":"Entonces: la pizza entera es el todo, un medio es una de dos partes, y un cuarto es una de cuatro. ¡Lo lograron, campeones! Nos vemos en la próxima, con Libretín y ProfeTok.",
}
async def una(cid, txt):
    c = edge_tts.Communicate(txt, VOZ, rate=RATE, pitch=PITCH)
    words=[]
    with open(f"audio/{cid}.mp3","wb") as f:
        async for ch in c.stream():
            if ch["type"]=="audio": f.write(ch["data"])
            elif ch["type"]=="WordBoundary":
                words.append({"t":ch["offset"]/1e7,"d":ch["duration"]/1e7,"w":ch["text"]})
    json.dump({"text":txt,"words":words}, open(f"audio/{cid}.json","w"), ensure_ascii=False)
    return cid
async def main():
    for cid,txt in ESCENAS.items():
        await una(cid,txt); print("ok",cid)
asyncio.run(main())
