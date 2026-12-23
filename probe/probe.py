import json, re, sys
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
W = {'이뮨온시아','지투지바이오','토모큐브','엠비디','에스오에스랩','로킷헬스케어','뉴로핏'}
def one(s):
    try:
        t = d.document(s['id'][1:])
    except Exception as e:
        return s['name'] + ' ERR ' + repr(e)[:100]
    out = set()
    for m in re.finditer(r'\|\s*([^|]{0,14}순\s*(?:이익|손실|손익)[^|]{0,14})\|((?:[^|]{0,40}\|){2,6})', t):
        hd = t[max(0, m.start() - 2500):m.start()]
        hd = (re.findall(r'(?:구\s*분|과\s*목|항\s*목|사업\s*연도)[^\n]{0,160}', hd) or ['?'])[-1][:120]
        rv = (re.findall(r'\|\s*(?:매출\s*액?|영업\s*수익)[^|]{0,8}\|[^가-힣]{0,120}', t[max(0, m.start() - 2500):m.start()]) or ['?'])[-1]
        lab = re.sub(r'\s', '', m[1])
        if s['name'] in W and re.search(r'당기순', lab) or ('손실' in lab and '이익' not in lab and '반기' not in lab and re.search(r'\|?\s*[1-9]', m[2])):
            out.add(lab + ' :: ' + m[2][:130] + (' HD ' + hd + ' REV ' + rv if s['name'] in W else ''))
    return '## ' + s['name'] + ' ' + json.dumps(s['demand']['margins']) + '\n' + '\n'.join(sorted(out)[:40 if s['name'] in W else 6]) if out else ''
if __name__ == '__main__':
    ss = [s for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks'] if s.get('demand', {}).get('margins')]
    with ProcessPoolExecutor(6) as p:
        for r in p.map(one, ss):
            if r: print(r, flush=True)
