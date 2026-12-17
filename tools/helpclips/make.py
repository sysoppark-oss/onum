import json, os, sys, subprocess, wave, numpy as np, sherpa_onnx
st=json.load(open(sys.argv[1]))
if len(sys.argv)>2: st={k:v for k,v in st.items() if k in sys.argv[2:]}
d='/tmp/tts/vits-mimic3-ko_KO-kss_low'
tts=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=d+'/ko_KO-kss_low.onnx',tokens=d+'/tokens.txt',data_dir=d+'/espeak-ng-data'),num_threads=2)))
SR=22050; FPS=30
os.makedirs('/tmp/film/out',exist_ok=True); os.makedirs('/tmp/film/seg',exist_ok=True)
def run(a): subprocess.run(a,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
meta={}
for clip,steps in st.items():
    track=[]; files=[]; total=0
    for i,(name,text) in enumerate(steps):
        a=tts.generate(text,sid=0,speed=0.95); s=np.array(a.samples,dtype=np.float32); assert a.sample_rate==SR
        lead=0.35 if i==0 else 0.2; tail=0.9 if i==len(steps)-1 else 0.45
        dur=lead+len(s)/SR+tail; frames=round(dur*FPS); dur=frames/FPS
        seg=np.zeros(round(dur*SR),dtype=np.float32); o=round(lead*SR); seg[o:o+len(s)]=s[:len(seg)-o]; track.append(seg)
        tmp=f'/tmp/film/seg/{name}.part.mp4'; fin=f'/tmp/film/seg/{name}.mp4'
        run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i',f'/tmp/film/shots/{name}.jpg','-vf',f'scale=720:1520,format=yuv420p,loop=-1:1,trim=duration={dur:.5f}','-c:v','libx264','-crf','25','-preset','veryfast','-tune','stillimage','-pix_fmt','yuv420p','-r',str(FPS),tmp])
        os.replace(tmp,fin); files.append(fin); total+=dur
    lst=f'/tmp/film/seg/{clip}.txt'; open(lst,'w').write(''.join(f"file '{f}'\n" for f in files))
    run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',lst,'-c','copy',f'/tmp/film/seg/{clip}.v.mp4'])
    t=np.concatenate(track); t=t/max(1e-6,np.abs(t).max())*0.89
    w=wave.open(f'/tmp/film/seg/{clip}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((t*32767).astype('<i2').tobytes()); w.close()
    out=f'/tmp/film/out/{clip}.mp4'
    run(['ffmpeg','-y','-loglevel','error','-i',f'/tmp/film/seg/{clip}.v.mp4','-i',f'/tmp/film/seg/{clip}.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','56k','-ac','1','-ar','44100','-movflags','+faststart',out+'.part.mp4'])
    os.replace(out+'.part.mp4',out)
    meta[clip]={'sec':round(total),'steps':[t for _,t in steps]}
    print(clip, round(total,1),'s', os.path.getsize(out)//1024,'KB')
old=json.load(open('/tmp/film/out/meta.json')) if os.path.exists('/tmp/film/out/meta.json') else {}
old.update(meta); json.dump(old,open('/tmp/film/out/meta.json','w'),ensure_ascii=False,indent=1)
