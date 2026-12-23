# py mini.py 入力.html "機種名" 出力.html  （Pad 2011・R2・Mix・原神・SBE 2・GeasOS だけ。スマホには使わない）
import sys,re,json
src,model,dst=sys.argv[1:4]; assert model not in('PextePhone 2010','PextePhone 2011','PextePhone 14 Reloaded'),'スマホには使わない'
h=open(src,encoding='utf-8',newline='').read()
assert '/*keepkey' not in h,'もう当ててある'; assert 'PenguinMod-Packager' in h[:3000] and h.rstrip().endswith('</html>')
S=json.dumps(':'+re.sub(r'^GeasOS [\d.]+$','GeasOS',model))
P=re.compile(r'new Scaffolding\.Cloud\.LocalStorageProvider\(("cloudvariables:(?:[^"\\\n]|\\.)*")\)')
assert len(P.findall(h))==1,'保存の部品が1こでない'
m=P.search(h); i=h.rfind('\n',0,m.start())+1
assert h[i:m.start()].strip() in('providers.local =','scaffolding.addCloudProvider('),'まわりの形がちがう'
OWN=r'''/*keepkey: 鍵を分けた機種は、機種どうしで同じ名前の物（メモ・予測変換・天気の都市・推しキャラの画像）も分ける。分けないと、中身が機種どうしで上書きされ、片方の「データ削除」がもう片方の物まで消す。拡張機能が動く前に置く*/
((S)=>{try{
  const SP=window.Storage.prototype,LS=window.localStorage,N=new Set(['pexte-memo','pexte-ime','pexte-wx']),{getItem:g,setItem:s,removeItem:r,key:k}=SP;
  const to=(t,n)=>t===LS&&N.has(n=String(n))?n+S:n;
  SP.getItem=function(n){return g.call(this,to(this,n))};
  SP.setItem=function(n,v){return s.call(this,to(this,n),v)};
  SP.removeItem=function(n){return r.call(this,to(this,n))};
  /*「データ削除」は key(i) で名前を探して消す。自分の物を元の名前で見せる*/
  SP.key=function(i){const n=k.call(this,i);return this===LS&&n!==null&&n.endsWith(S)&&N.has(n.slice(0,-S.length))?n.slice(0,-S.length):n};
  const o=window.IDBFactory.prototype.open;window.IDBFactory.prototype.open=function(n,...a){return o.call(this,n==='pexteOshi'?n+S:n,...a)};
}catch(e){console.warn('[keepkey]',e)}})(/*S*/);'''
h=h[:i]+'/*keepkey:始*/\n'+OWN.replace('/*S*/',S).rstrip()+'\n/*keepkey:終*/\n'+h[i:]
h=P.sub(lambda x:'new Scaffolding.Cloud.LocalStorageProvider('+x[1]+'/*keepkey*/ + '+S+')',h)
open(dst,'w',encoding='utf-8',newline='').write(h); print('できました',S)
