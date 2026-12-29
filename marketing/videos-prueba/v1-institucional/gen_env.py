import subprocess, json, struct, math
DUR={"s1":6.888,"s2":9.0,"s3":7.392,"s4":7.152,"s5":9.288,"s6":5.808}
env={}
for s,d in DUR.items():
    raw=subprocess.run(["ffmpeg","-v","error","-i",f"audio/{s}.mp3","-ac","1","-ar","8000","-f","s16le","-"],capture_output=True).stdout
    n=len(raw)//2
    sm=struct.unpack("<%dh"%n, raw[:n*2])
    frames=int(round(d*30))
    hop=max(1,len(sm)//max(1,frames))
    amps=[]
    for i in range(frames):
        seg=sm[i*hop:(i+1)*hop] or [0]
        rms=math.sqrt(sum(x*x for x in seg)/len(seg))/32768.0
        amps.append(rms)
    mx=max(amps) or 1
    amps=[round(min(1.0,a/mx*1.3),3) for a in amps]
    env[s]=amps
json.dump(env,open("env.json","w"))
print({k:len(v) for k,v in env.items()})
