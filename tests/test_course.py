import json,sys,unittest
from pathlib import Path
import os,tempfile,uuid
os.environ['STUDYLEAF_HOME']=str(Path(tempfile.gettempdir())/('studyleaf-'+uuid.uuid4().hex))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from course import prepare, read_input, check_ids, strict_json
def sources():return {k:Path(__file__).resolve().parents[1]/'examples'/'courses'/k for k in ('im','gyn')}

class Versions(unittest.TestCase):
 def test_renumber_reuse_and_duplicates(self):
  with self.assertRaises(ValueError):strict_json('{"q":{"Q001":1,"Q001":2}}')
  old=dict(questions={'Q001':'a','Q002':'b'},retired=['Q003'])
  self.assertEqual(check_ids({'Q002':'b','Q004':'z'},old),['Q001','Q003'])
  for bad in [{'Q001':'b','Q002':'a'},{'Q001':'a','Q003':'x'},{'Q004':'a'}]:
   with self.assertRaises(ValueError):check_ids(bad,old)
 def test_courses_and_integrity(self):
  for sub,(count,n) in {'gyn':(15,2),'im':(5,2)}.items():
   raw=read_input(sources()[sub]);files,m=prepare(sub,raw)
   self.assertEqual((len(files),len(m['questions'])),(count,n));self.assertNotIn('read.html',files)
   self.assertIn(b'rlProgress',files['index.html']);self.assertEqual(m,prepare(sub,files,m)[1])
   corrupted=raw.copy();del corrupted[next(k for k in raw if k.endswith('.webp'))]
   with self.assertRaises(ValueError):prepare(sub,corrupted,m)
   with self.assertRaises(ValueError):prepare(sub,{**raw,'index.html':raw['index.html'].replace(b'"a":"D"',b'"a":"B"',1)},m)
 def test_edit_in_memory_only(self):
  """Synthetic edit of a COPY: deletion + insertion, change key/answer and image, no remote use."""
  import re,io
  from PIL import Image
  from course import sha,encode,unit_args
  raw=read_input(sources()['gyn']);_,prior=prepare('gyn',raw)
  text=raw['index.html'].decode();tag=re.search(r'id="data"[^>]*>(.*?)</script>',text,re.S);d=json.loads(tag[1]);rev=d['rev']
  def amend(name,func):
   path='text/'+rev+'-'+name+'.js';a=unit_args(raw[path].decode(),'gyn',rev+'-'+name,rev);func(a[-1]);raw[path]=b'window.gynPart('+encode(a)[1:-1]+b');'
  d['q']['Q003']=d['q'].pop('Q002');d['q']['Q001']['a']='B';d['opt']['Q003']=d['opt'].pop('Q002')
  for group in d['s'].values():group['ids']=['Q003' if i=='Q002' else i for i in group['ids']]
  raw['index.html']=text.replace(tag[1],encode(d).decode()).encode()
  for key in ['c11','find','titles','s11']:
   path='text/'+rev+'-'+key+'.js';raw[path]=raw[path].replace(b'Q002',b'Q003')
  def edit(unit):unit['Q003']=re.sub(r'class="stem">.*?</div>','class="stem">仅在内存中进行的测试题</div>',unit['Q003'],count=1,flags=re.S)
  def answer(unit):unit['Q001']=re.sub(r'(class="answerline"><small>.*?</small><b>)D',r'\1B',unit['Q001'],count=1)
  amend('c11',edit);amend('a01',answer)
  img=next(k for k in raw if k.endswith('.webp'));b=io.BytesIO();Image.new('RGB',(16,16),'white').save(b,format='WEBP');raw[img]=b.getvalue()
  files,m=prepare('gyn',raw,prior);self.assertEqual(m['retired'],['Q002']);self.assertEqual(m['questions']['Q001'],prior['questions']['Q001'])
  self.assertIn('Q003',m['questions']);self.assertNotEqual(m['files'][img],prior['files'][img]);self.assertNotIn('read.html',files)
