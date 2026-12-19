# Bölüm V: the page gets the scene's facts (targets, order); the videos are served beside the site as files
import json, os, shutil, glob
here = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(os.path.join(here, 'targets.json')))
t = open(os.path.join(here, 'template.html')).read().replace('__META__', json.dumps(meta, separators=(',', ':')))
open(os.path.join(here, 'oyuncakci.html'), 'w').write(t)
dst = os.path.join(here, '..', '..', 'public', 'oyuncakci'); os.makedirs(dst, exist_ok=True)
for f in glob.glob(os.path.join(here, 'video', '*.mp4')) + glob.glob(os.path.join(here, 'video', '*.webm')): shutil.copy(f, dst)
print(len(t) // 1024, 'KB,', len(glob.glob(os.path.join(dst, '*.mp4'))), 'videos')
