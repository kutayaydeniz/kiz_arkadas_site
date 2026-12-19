import base64
s=open('shell.html').read()
for k,p in [('S1','../mentese/mentese.html'),('S2','../izmir/izmir.html'),('S3','../eskisehir/eskisehir.html'),('S4','../fethiye/fethiye.html'),('S5','../oyuncakci/oyuncakci.html')]:
    s=s.replace('__%s__'%k, base64.b64encode(open(p,'rb').read()).decode())
s=s.replace('__SONG__', base64.b64encode(open('../muzik/kaldigimiz-sayfa.mp3','rb').read()).decode())
open('kitap.html','w').write(s); print(len(s)//1024,'KB')
