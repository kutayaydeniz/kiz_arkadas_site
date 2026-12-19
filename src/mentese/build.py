import base64
t=open('template.html').read()
for k in ['bg','her','herL','herR','him','up','fore','face2','ship','cheerB','cheerF','bear','bear2']:
    t=t.replace('"__%s__"'%k,'"data:image/webp;base64,'+base64.b64encode(open('out/%s.webp'%k,'rb').read()).decode()+'"')
open('mentese.html','w').write(t); print(len(t)//1024,'KB')
