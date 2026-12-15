import json, struct, os, io, sys, numpy as np
from PIL import Image
from gltfio import GLTF
from preview import render

def unpack(path, tmp):
    os.makedirs(tmp, exist_ok=True)
    d=open(path,'rb').read()
    magic,ver,total=struct.unpack('<III',d[:12]); assert magic==0x46546C67 and ver==2 and total==len(d),(magic,ver,total,len(d))
    off=12; js=None; bn=None
    while off<len(d):
        l,t=struct.unpack('<II',d[off:off+8]); c=d[off+8:off+8+l]; off+=8+l
        if t==0x4E4F534A: js=json.loads(c)
        elif t==0x004E4942: bn=c
    json.dump(js,open(tmp+'/scene.gltf','w')); open(tmp+'/scene.bin','wb').write(bn)
    return js,bn

def avg_color_for_prim(js,bn,p):
    m=js['materials'][p['mat']]; pb=m['pbrMetallicRoughness']
    if 'baseColorTexture' in pb and p['uv'] is not None:
        t=js['textures'][pb['baseColorTexture']['index']]; im=js['images'][t['source']]; bv=js['bufferViews'][im['bufferView']]
        img=Image.open(io.BytesIO(bn[bv['byteOffset']:bv['byteOffset']+bv['byteLength']])).convert('RGB').resize((256,256)); a=np.asarray(img)/255.
        def col(pp,I):
            uv=pp['uv'][I].mean(1); x=(uv[:,0]%1*255).astype(int); y=(uv[:,1]%1*255).astype(int); return a[y,x]
        return col
    f=pb.get('baseColorFactor',[.6,.6,.6,1])[:3]
    f=np.array(f); f=np.where(f<=.0031308,12.92*f,1.055*f**(1/2.4)-.055)
    return lambda pp,I,f=f: np.tile(f,(len(I),1))

if __name__=='__main__':
    name=sys.argv[1]
    js,bn=unpack(f'../out/{name}.glb',f'/tmp/glb_{name}')
    G=GLTF(f'/tmp/glb_{name}'); P=G.prims()
    print(name,'nodes',[n['name'] for n in js['nodes']][:30],'prims',len(P),'tris',sum(len(p['idx'])//3 for p in P))
    allp=np.concatenate([p['pos'] for p in P]); print('bbox',allp.min(0).round(2),allp.max(0).round(2))
    bad=[(p['node'],) for p in P if not np.isfinite(p['pos']).all() or p['idx'].max()>=len(p['pos'])]
    print('invalid prims:',bad)
    render(P,[avg_color_for_prim(js,bn,p) for p in P],f'../prev/{name}_out.png',title=name)
