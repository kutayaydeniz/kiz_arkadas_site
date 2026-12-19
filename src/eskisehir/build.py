import base64
t=open('head.html').read()+open('script.js').read()
for k in ['readyarm','man1','man2','bg','hold','run','crouch','catch','ready','dip']:
    t=t.replace('"__%s__"'%k,'"data:image/webp;base64,'+base64.b64encode(open('out/%s.webp'%k,'rb').read()).decode()+'"')
open('eskisehir.html','w').write(t); print(len(t)//1024,'KB')
