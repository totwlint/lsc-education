"""Extract three unabridged OpenStax Chapter Practice Tests. No code or assets fetched at run time."""
from pathlib import Path
import hashlib, json, re
from xml.etree import ElementTree as ET

base=Path(__file__).resolve().parents[1]/'local/release51/ost'
url='https://openstax.org/books/prealgebra-2e/pages/'
notice='Access for free at '+url+'1-introduction'
terms='CC BY-NC-SA 4.0'
license_url='https://creativecommons.org/licenses/by-nc-sa/4.0/'
entries=[(8,'一元一次方程与应用','m81323',20),
         (7,'实数运算、性质与单位换算','m81330',30),
         (10,'多项式与整式运算','m81347',30)]

def kind(n):
    return n.tag.split('}')[-1]

def visible(n):
    t=kind(n)
    if t=='solution':return ''
    if t=='mfrac':return r'\frac{'+visible(n[0])+'}{'+visible(n[1])+'}'
    if t=='msup':return '{'+visible(n[0])+'}^{'+visible(n[1])+'}'
    if t=='mover':
        assert n[1].text=='–'
        return r'\overline{'+visible(n[0])+'}'
    if t=='mspace':return r'\;'
    if t=='newline':return ' '
    if t not in ('problem','para','list','item','span','math','mrow','mtext','msqrt','mi','mn','mo','exercise'):
        raise ValueError(t)
    s=(n.text or '')+''.join(visible(child)+(child.tail or '') for child in n)
    if t in ('mn','mi','mo','mtext'):
        s=s.replace('−','-').replace('×',r'\times ').replace('÷',r'\div ').replace('·',r'\cdot ').replace('⋅',r'\cdot ').replace('…',r'\ldots ')
        if t=='mtext' and not s.startswith('0.'):
            s=r'\text{'+s.replace('$',r'\$')+'}'
    if t=='msqrt':return r'\sqrt{'+s+'}'
    if t=='math':
        s=re.sub(r'_{3,}',lambda _:r'\underline{\hspace{2em}}',s)
        return r'\('+s+r'\)'
    if t in ('para','item'):return ' '+s+' '
    return s

def xml(path, tree):
    b=(base/path).read_bytes()
    key='collections/prealgebra-2e.collection.xml' if path=='toc.xml' else 'modules/'+path[:-4]+'/index.cnxml'
    assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==tree[key]
    if b'<!DOCTYPE' in b:raise ValueError(path)
    return ET.fromstring(b)

def main():
    info=json.loads((base/'tree.json').read_bytes())
    assert info['sha']=='52bb56da630ec6397078aed1ae1cb4a8a35ee1ec'
    tree={r['path']:r['sha'] for r in info['tree']}
    toc=xml('toc.xml',tree)
    assert toc.find('.//{*}license').get('url').replace('http:','https:')==license_url
    assert (base/'LICENSE').read_text('utf8').startswith('Attribution-NonCommercial-ShareAlike 4.0 International')
    out=[]
    for i,(chapter,topic,module,count) in enumerate(entries,1):
        chapterNode=toc.findall('.//{*}subcollection')[chapter-1]
        assert chapterNode.findall('.//{*}module')[-1].get('document')==module
        block=xml(module+'.xml',tree).find('.//{*}section[@class="practice-test"]')
        assert block.find('{*}title').text=='Chapter Practice Test'
        title=f'Ch. {chapter} Practice Test - Prealgebra 2e | OpenStax'
        source=url+str(chapter)+'-practice-test'
        credit=('Lynn Marecek, MaryAnne Anthony-Smith, Andrea Honeycutt Mathis. Prealgebra 2e. © OpenStax. '
                +notice+' . '+terms+' '+license_url+' Noncommercial reuse, attribution and share-alike required. '
                'Original questions, reset numbering, MathML converted to LaTeX, spacing normalized, solutions omitted. '
                'This adaptation is distributed under the same license. Source: '+source)
        lines=[title,chapterNode.find('{*}title').text,credit]
        n=0
        for v in block:
            if kind(v)=='title':continue
            assert kind(v) in ('exercise','para')
            text=' '.join(visible(v).split())
            assert text and text.count(r'\(')==text.count(r'\)') and text.count('{')==text.count('}')
            if kind(v)=='exercise':
                n+=1
                text=str(n)+'. '+text
            lines.append(text)
        assert n==count==len(block.findall('.//{*}problem'))
        result=dict(id=f'ost-{i:02}',subject='数学',grade=7,topic=topic,title=title,source=source,
                    license=terms,credit=credit,text='\n\n'.join(lines))
        out.append(json.dumps(result,ensure_ascii=False))
        print(result['id'],n,len(result['text']))
    (base/'papers.jsonl').write_bytes(('\n'.join(out)+'\n').encode())

if __name__=='__main__':main()
