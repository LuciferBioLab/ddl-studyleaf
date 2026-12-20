from tools.shared.cloud import ROOT,tcb,verify,ENV
import json,sys,re,datetime

def sql(q):
    d=tcb('db','execute','--sql',q)
    return [dict(zip(d['Columns'],json.loads(row))) for row in d.get('Rows') or []]

def check():
    s=verify()
    if (s['summary']['totalCredits']!=3000 or s['summary']['totalCreditsValue']>2400 or s['summary']['totalReportValue']!=0):
        raise RuntimeError('余量不足或计费记录需要检查，已停止。')
    return s

def sync():
    s=check()
    info=dict(used=s['summary']['totalCreditsValue'],cap=s['summary']['totalCredits'],start=s['cycle']['startDate'],end=s['cycle']['endDate'],expires=s['expires'])
    value=json.dumps(info).replace("'","''")
    sql(f"insert into rev_lab.usage(id,data) values(1,'{value}'::jsonb) on conflict(id) do update set sampled=now(),data=excluded.data")
    print('用量已更新：',info['used'],'/',info['cap'],'点，账单可能延迟。')
    return s

def apply(name):
    if name not in ['01-init','01b-swaps','02-api','03-slots']:raise ValueError()
    check()
    if name=='01-init':
        row=sql("select count(*) as n from pg_namespace where nspname='rev_lab'")[0]
        if row['n']!='0':raise RuntimeError('目标已存在，禁止二次初始化')
    query=(ROOT/'backend/database'/(name+'.sql')).read_text(encoding='utf-8')
    print('SQL length',len(query))
    sql(query);print(name,'OK')
if __name__=='__main__':
    if len(sys.argv)==1:sync()
    else:apply(sys.argv[1])
