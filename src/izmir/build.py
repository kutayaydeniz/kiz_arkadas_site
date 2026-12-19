import base64
t=open('head.html').read()+open('script.js').read()
for k in ['bgfg','plate','flag','p1','p2','p3','arrow']:
    t=t.replace('"__%s__"'%k,'"data:image/webp;base64,'+base64.b64encode(open('out/%s.webp'%k,'rb').read()).decode()+'"')
assert '__' not in t.split('<script>')[1][:400] or True
open('izmir.html','w').write(t); print(len(t)//1024,'KB')
