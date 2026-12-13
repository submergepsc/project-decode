"""独立参考样例；Python 标准库，无第三方依赖。"""
from itertools import product
from pathlib import Path
import json

ROOT = Path(__file__).parent

def vim_fixture():
    text = 'ggVG"+y'
    cols = [[int(x) for x in f'{ord(c):07b}'] for c in text]
    matrix = [[cols[c][r] for c in range(7)] for r in range(7)]
    for row in matrix:
        row.append(sum(row) % 2)
    matrix.append([sum(row[c] for row in matrix) % 2 for c in range(8)])
    mask = [(r, (r*3+1)%7) for r in range(7)]
    given = [[None if (r,c) in mask else v for c,v in enumerate(row)] for r,row in enumerate(matrix)]
    answers = []
    for bits in product((0,1),repeat=len(mask)):
        candidate = [row[:] for row in given]
        for (r,c),v in zip(mask,bits): candidate[r][c]=v
        if any(sum(row)%2 for row in candidate): continue
        if any(sum(row[c] for row in candidate)%2 for c in range(8)): continue
        answers.append(''.join(chr(int(''.join(str(candidate[r][c]) for r in range(7)),2)) for c in range(7)))
    assert answers == [text]
    return dict(id='P01',matrix=given,read='columns top to bottom, MSB first, omit last row and column',parity='even rows and columns',solutionMatrix=matrix,expected=text,solutionPolicy='unique',count=len(answers),virtualFile='NEXUS ACCESS: R01-ENTRY\n',clipboardExpected='NEXUS ACCESS: R01-ENTRY\n',rejected=['ggVGy','ggVG"+d'])

def path_fixture():
    target='F40D941E'; bits=f'{int(target,16):032b}'+'0000'; rows=[bits[i:i+6] for i in range(0,36,6)]
    rs=[r.count('1') for r in rows]; cs=[sum(r[j]=='1' for r in rows) for j in range(6)]
    opts=[[x for x in product('01',repeat=6) if x.count('1')==n] for n in rs]
    dirs=[(-1,0),(-1,1),(0,1),(1,1),(1,0),(1,-1),(0,-1),(-1,-1)]
    def decode(h):
        if h[0]!='F': return None
        m=[int(i,16) for i in h[1:6]]
        if sum(m)!=int(h[6:],16):return None
        path=[(1,1)]
        for n in m:
            d=dirs[n//2]; p=tuple(path[-1][i]+d[i]*(n%2+1) for i in range(2))
            if not all(0<=v<3 for v in p):return None
            path.append(p)
        return path if path[-1]==(2,1) else None
    valid=[]
    for rr in product(*opts):
        if any(sum(row[j]=='1' for row in rr)!=cs[j] for j in range(6)):continue
        b=''.join(''.join(r) for r in rr)
        if b[-4:]!='0000':continue
        h=f'{int(b[:32],2):08X}'
        if decode(h):valid.append(h)
    assert valid==[target] and decode('F40D941F') is None
    return dict(id='P02',rowCounts=rs,columnCounts=cs,padding='4 trailing zero bits',frame='F sentinel + 5 move nibbles + 2 hex checksum digits (sum of move nibble values)',start=[1,1],end=[2,1],directionOrder=['N','NE','E','SE','S','SW','W','NW'],moveCode='2*direction+(distance-1)',matrix=rows,expected=target,path=decode(target),solutionPolicy='unique',count=len(valid),rejected=['F40D941F'])

def basic_fixture():
    good=[''.join(map(str,v)) for v in product((0,1),repeat=3) if (v[0]^v[1]) and v[2]]
    assert good==['011','101']
    return dict(id='P04',rule='(A XOR B) AND C = 1',expected=good,rejected=['111','000'],solutionPolicy='multiple',count=len(good))

if __name__=='__main__':
    for fn in (vim_fixture,path_fixture,basic_fixture):
        v=fn(); (ROOT/(v['id']+'.json')).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8'); print(f"{v['id']}: {v['solutionPolicy']}, {v['count']} solution(s) — PASS")
