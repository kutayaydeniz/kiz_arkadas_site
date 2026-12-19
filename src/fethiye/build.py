import base64
t=open('template.html').read()
for k in ['L_sky','L_sea','L_near','char','eyes','branch']:
    t=t.replace('"__%s__"'%k,'"data:image/webp;base64,'+base64.b64encode(open('out/%s.webp'%k,'rb').read()).decode()+'"')
open('fethiye.html','w').write(t); print(len(t)//1024,'KB')
